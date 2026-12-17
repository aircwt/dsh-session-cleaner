// dsh-session-cleaner - Host half.
//
// Routes (same-origin + loopback/trusted-host guarded):
//   POST /dsh-session-cleaner/list       {} -> full inventory (active, archived, subagents, orphans)
//   POST /dsh-session-cleaner/delete     { sessionIds, includeDescendants?, recycle?, quarantine? }
//   POST /dsh-session-cleaner/archive    { sessionIds, stopActivity? }
//   POST /dsh-session-cleaner/unarchive  { sessionIds }
//   POST /dsh-session-cleaner/artifacts  { sessionId, skipGit? }
//
// Also exposes the `session_cleaner` agent tool backed by the exact same
// operation functions as the Web panel.
import { bareSessionId, collectDescendants, isValidSessionId, loadEngine } from './lib/engine.js'
import { buildInventory } from './lib/inventory.js'

export const name = 'dsh-session-cleaner'

const ROUTE_PREFIX = '/dsh-session-cleaner'
const ENGINE_CHUNK = 100

class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  })
  res.end(payload)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > 2e6) {
        reject(new HttpError(413, 'too-large', 'request body too large'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (data.trim() === '') {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(data))
      } catch {
        reject(new HttpError(400, 'invalid', 'malformed JSON body'))
      }
    })
    req.on('error', reject)
    req.on('aborted', () => reject(new Error('aborted')))
  })
}

function normalizeIds(value, maxBatch) {
  if (!Array.isArray(value)) throw new HttpError(400, 'invalid', 'sessionIds must be an array')
  const ids = [...new Set(value.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()))]
  if (ids.length === 0) throw new HttpError(400, 'invalid', 'sessionIds required')
  for (const id of ids) {
    if (!isValidSessionId(id)) throw new HttpError(400, 'invalid', `invalid session id: ${id}`)
  }
  if (ids.length > maxBatch) throw new HttpError(400, 'invalid', `too many sessions (max ${maxBatch})`)
  return ids
}

async function listHeaders(ctx) {
  const query = ctx.get('sessionQuery')
  if (query && typeof query.listSessions === 'function') {
    try {
      const records = await query.listSessions()
      const headers = (records ?? []).map((record) => record?.header).filter((header) => header && typeof header.id === 'string')
      if (headers.length > 0) return headers
    } catch { /* fall through */ }
  }
  const persistence = ctx.get('sessionPersistence')
  if (persistence && typeof persistence.list === 'function') {
    const snapshots = await persistence.list({})
    return (snapshots ?? []).map((snapshot) => snapshot?.header).filter((header) => header && typeof header.id === 'string')
  }
  return []
}

export function apply(ctx, config = {}) {
  const defaultRecycle = config?.defaultRecycle !== false
  const maxBatch = Number.isInteger(config?.maxBatch) && config.maxBatch > 0
    ? Math.min(config.maxBatch, 1000)
    : 500

  let enginePromise = null
  const getEngine = () => {
    if (enginePromise === null) {
      enginePromise = loadEngine().then((engine) => {
        try { engine.internals.warmCompiledHelpers?.() } catch { /* optional */ }
        return engine
      })
    }
    return enginePromise
  }
  const trustedHosts = (() => {
    try {
      const connection = ctx.get('connection')
      const list = connection?.trustedHosts
      return Array.isArray(list) ? list.filter((entry) => typeof entry === 'string' && entry.length > 0) : []
    } catch {
      return []
    }
  })()

  // --- shared operations (UI routes + agent tool) ----------------------------

  const listManagedSessions = async (filter = {}, signal) => {
    const inventory = await buildInventory(ctx, { signal })
    const query = typeof filter.query === 'string' ? filter.query.trim().toLowerCase() : ''
    const archived = filter.archived === true
    const subagentsOnly = filter.subagentsOnly === true
    const limit = Number.isInteger(filter.limit) && filter.limit > 0 ? Math.min(filter.limit, 200) : 50
    let rows = inventory.sessions
    if (archived) rows = rows.filter((row) => row.archived)
    if (subagentsOnly) rows = rows.filter((row) => row.isSubagent)
    if (query) {
      rows = rows.filter((row) => [row.title, row.id, row.cwd, row.workspaceTitle, row.subagentLabel, row.subagentName]
        .some((field) => typeof field === 'string' && field.toLowerCase().includes(query)))
    }
    return {
      total: rows.length,
      stats: inventory.stats,
      sessions: rows.slice(0, limit).map((row) => ({
        id: row.id,
        title: row.title || row.subagentLabel || row.subagentName || '',
        archived: row.archived,
        origin: row.origin,
        parentSessionId: row.parentSessionId,
        workspaceTitle: row.workspaceTitle,
        cwd: row.cwd,
        running: row.running,
        blank: row.blank,
        childCount: row.childCount,
        descendantCount: row.descendantCount,
        updatedAt: row.updatedAt,
        sizeBytes: row.sizeBytes,
      })),
    }
  }

  const deleteManagedSessions = async (request, callerId) => {
    const engine = await getEngine()
    const ids = normalizeIds(request.sessionIds, maxBatch)
    const includeDescendants = request.includeDescendants !== false
    const recycle = request.recycle !== undefined ? request.recycle !== false : defaultRecycle
    const headers = await listHeaders(ctx)
    const targetIds = [...ids]
    const seen = new Set(ids.map(bareSessionId))
    if (includeDescendants) {
      for (const id of ids) {
        for (const child of collectDescendants(headers, id)) {
          const key = bareSessionId(child.id)
          if (!seen.has(key)) {
            seen.add(key)
            targetIds.push(child.id)
          }
        }
      }
    }
    if (callerId && !request.allowSelf) {
      const selfKey = bareSessionId(callerId)
      if (seen.has(selfKey)) {
        throw new HttpError(400, 'self-delete', 'refusing to delete the calling session without allowSelf')
      }
    }

    // Optional artifact quarantine before the session log disappears. A partial
    // move leaves the conversation intact so the caller can retry.
    let quarantine = null
    if (request.quarantine && typeof request.quarantine === 'object' && targetIds.length >= 1) {
      const firstId = typeof request.quarantine.sessionId === 'string' ? request.quarantine.sessionId : targetIds[0]
      if (!seen.has(bareSessionId(firstId))) throw new HttpError(400, 'invalid', 'quarantine sessionId is not in the delete set')
      if (typeof engine.internals.runQuarantine !== 'function') {
        throw new HttpError(400, 'unsupported', 'artifact quarantine is unavailable')
      }
      const plan = await engine.internals.planArtifacts(ctx, firstId, undefined, {
        skipGit: request.quarantine.skipGit === true,
      })
      quarantine = await engine.internals.runQuarantine(ctx, firstId, request.quarantine, plan)
    }

    const results = []
    for (let offset = 0; offset < targetIds.length; offset += ENGINE_CHUNK) {
      const chunk = targetIds.slice(offset, offset + ENGINE_CHUNK)
      const batch = await engine.internals.deleteSessions(ctx, chunk, { recycle })
      results.push(...batch)
    }
    const deleted = results.filter((item) => item.ok).length
    return {
      ok: true,
      engine: engine.kind,
      recycle,
      requested: ids.length,
      total: results.length,
      deleted,
      failed: results.length - deleted,
      results,
      ...(quarantine === null ? {} : { quarantine }),
    }
  }

  const archiveManagedSessions = async (request) => {
    const registry = ctx.get('workspaceRegistry')
    if (!registry || typeof registry.archiveSession !== 'function') {
      throw new HttpError(503, 'unavailable', 'workspaceRegistry is unavailable')
    }
    const ids = normalizeIds(request.sessionIds, maxBatch)
    const stopActivity = request.stopActivity === true
    const results = []
    for (const sessionId of ids) {
      try {
        await registry.archiveSession(sessionId, { stopActivity })
        results.push({ sessionId, ok: true })
      } catch (error) {
        results.push({
          sessionId,
          ok: false,
          code: error?.name === 'WorkspaceActiveSessionError' ? 'active' : 'error',
          error: String(error?.message || error),
        })
      }
    }
    return {
      ok: true,
      archived: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    }
  }

  const unarchiveManagedSessions = async (request) => {
    const registry = ctx.get('workspaceRegistry')
    if (!registry || typeof registry.unarchiveSession !== 'function') {
      throw new HttpError(503, 'unavailable', 'workspaceRegistry is unavailable')
    }
    const ids = normalizeIds(request.sessionIds, maxBatch)
    const results = []
    for (const sessionId of ids) {
      try {
        await registry.unarchiveSession(sessionId)
        results.push({ sessionId, ok: true })
      } catch (error) {
        results.push({ sessionId, ok: false, code: 'error', error: String(error?.message || error) })
      }
    }
    return {
      ok: true,
      unarchived: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    }
  }

  // --- HTTP surface -----------------------------------------------------------

  const registerRoutes = (webServer, fiber) => {
    const route = (path, handler) => {
      fiber.effect(() => webServer.register({
        kind: 'exact',
        path: `${ROUTE_PREFIX}${path}`,
        handler: async (req, res) => {
          const engine = await getEngine()
          const guard = engine.internals.guard
          if (typeof guard === 'function' && !guard(req, res, trustedHosts)) return
          if (req.method !== 'POST') {
            sendJson(res, 405, { ok: false, code: 'method', error: 'POST only' })
            return
          }
          try {
            const body = await readJsonBody(req)
            const value = await handler(body, req)
            sendJson(res, 200, value)
          } catch (error) {
            const status = error instanceof HttpError ? error.status : 500
            const code = error instanceof HttpError ? error.code : 'internal'
            sendJson(res, status, { ok: false, code, error: String(error?.message || error) })
          }
        },
      }))
    }

    route('/list', async (_body, req) => {
      const engine = await getEngine()
      const inventory = await buildInventory(ctx, {})
      return {
        ok: true,
        ...inventory,
        engine: {
          kind: engine.kind,
          version: engine.version,
          quarantine: engine.kind === 'dsh-delete-session',
        },
        defaults: { recycle: defaultRecycle, maxBatch },
      }
    })

    route('/delete', async (body) => deleteManagedSessions(body))

    route('/archive', async (body) => archiveManagedSessions(body))

    route('/unarchive', async (body) => unarchiveManagedSessions(body))

    route('/artifacts', async (body) => {
      const engine = await getEngine()
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
      if (!isValidSessionId(sessionId)) throw new HttpError(400, 'invalid', 'invalid session id')
      if (engine.kind !== 'dsh-delete-session') {
        throw new HttpError(400, 'unsupported', 'artifact scan requires dsh-delete-session')
      }
      const plan = await engine.internals.planArtifacts(ctx, sessionId, undefined, { skipGit: body.skipGit === true })
      return { ok: true, sessionId, ...plan }
    })
  }

  const webServer = ctx.get('webServer')
  if (webServer) {
    registerRoutes(webServer, ctx)
  } else {
    ctx.inject(['webServer'], (sub) => registerRoutes(sub.webServer, sub))
  }

  // --- Agent tool: one operation, two callers ---------------------------------

  ctx.inject(['tools'], (sub) => {
    sub.tools.register({
      name: 'session_cleaner',
      host: 'independent',
      description: 'Manage DSH sessions from the Session Cleaner inventory: list sessions (including archived and subagent sessions), archive or unarchive them, or delete them (recoverably via the system trash by default). Only delete sessions when the user explicitly asks to clean up or delete sessions.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['action'],
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'archive', 'unarchive', 'delete'],
            description: 'Operation to perform.',
          },
          query: {
            type: 'string',
            description: 'For action=list: case-insensitive match on title, session id, working directory, workspace, or subagent label.',
          },
          archived: {
            type: 'boolean',
            description: 'For action=list: only return archived sessions.',
          },
          subagentsOnly: {
            type: 'boolean',
            description: 'For action=list: only return subagent child sessions.',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 200,
            description: 'For action=list: maximum rows to return (default 50).',
          },
          sessionIds: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            maxItems: 500,
            description: 'Target session ids for archive, unarchive, or delete.',
          },
          stopActivity: {
            type: 'boolean',
            description: 'For action=archive: stop running work before archiving instead of refusing active sessions.',
          },
          includeDescendants: {
            type: 'boolean',
            description: 'For action=delete: also delete subagent descendant sessions (default true).',
          },
          recycle: {
            type: 'boolean',
            description: 'For action=delete: move logs to the system trash instead of permanent removal (default true).',
          },
          allowSelf: {
            type: 'boolean',
            description: 'For action=delete: allow deleting the currently calling session (default false).',
          },
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: true },
        render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
      },
      presentCall: (args) => ({
        card: 'generic',
        kind: 'other',
        title: `Session cleaner: ${args?.action ?? 'manage'}`,
        rawInput: Array.isArray(args?.sessionIds) ? args.sessionIds.join(', ') : (args?.query ?? ''),
      }),
      async execute(args, exec) {
        const action = args?.action
        if (action === 'list') return listManagedSessions(args, exec?.signal)
        if (action === 'archive') return archiveManagedSessions(args)
        if (action === 'unarchive') return unarchiveManagedSessions(args)
        if (action === 'delete') {
          if (!Array.isArray(args?.sessionIds) || args.sessionIds.length === 0) {
            throw new Error('session_cleaner delete requires explicit sessionIds')
          }
          return deleteManagedSessions(args, exec?.agent?.id)
        }
        throw new Error(`unsupported session_cleaner action: ${String(action)}`)
      },
    })
  })
}
