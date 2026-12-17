// Deletion engine adapter for dsh-session-cleaner.
//
// Primary engine: the profile-installed `dsh-delete-session` package, whose
// `internals` export carries the exact guarded deletion pipeline (agent
// quiescence, live detach, write-lease probe, system-trash staging, workspace
// accounting detach, and optional artifact quarantine).
//
// Fallback engine: when `dsh-delete-session` is not installed, a compact
// built-in implementation keeps the same safety invariants so the panel never
// deletes a live, actively-written session out from under its writer.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export function bareSessionId(sessionId) {
  return typeof sessionId === 'string' && sessionId.startsWith('session-')
    ? sessionId.slice('session-'.length)
    : sessionId
}

export function isValidSessionId(sessionId) {
  return typeof sessionId === 'string' && SESSION_ID_RE.test(sessionId)
}

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function idVariants(sessionId) {
  const out = new Set([sessionId])
  if (sessionId.startsWith('session-')) out.add(sessionId.slice('session-'.length))
  else out.add(`session-${sessionId}`)
  return [...out]
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  })
  res.end(payload)
}

function isLoopbackAddress(address) {
  if (typeof address !== 'string' || address.length === 0) return false
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1' || address.startsWith('127.')
}

function hostNameOf(host) {
  if (typeof host !== 'string' || host.length === 0) return ''
  const trimmed = host.trim()
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']')
    if (end > 0) return trimmed.slice(1, end).toLowerCase()
  }
  return trimmed.split(':')[0].toLowerCase()
}

function resolveTrustedHosts(ctx) {
  try {
    const connection = typeof ctx.get === 'function' ? ctx.get('connection') : null
    const list = connection == null ? null : connection.trustedHosts
    if (!Array.isArray(list)) return []
    return list.filter((entry) => typeof entry === 'string' && entry.length > 0)
  } catch {
    return []
  }
}

/** Same three-fence HTTP guard as dsh-delete-session: Host, same-origin, loopback. */
export function guard(req, res, trustedHosts) {
  const socket = req.socket || {}
  const host = req.headers.host
  const origin = req.headers.origin
  const name = hostNameOf(host)
  const local = typeof socket.localAddress === 'string' ? socket.localAddress.toLowerCase() : ''
  const hostOk = name === 'localhost' || name === '127.0.0.1' || name === '::1'
    || (local !== '' && (local === name || local === `::ffff:${name}`))
    || (Array.isArray(trustedHosts) && trustedHosts.some((entry) => {
      const wanted = String(entry).toLowerCase()
      return wanted.includes(':') ? wanted === String(host).toLowerCase() : wanted === name
    }))
  if (!hostOk || name === '') {
    sendJson(res, 403, { ok: false, code: 'forbidden', error: 'unexpected host' })
    return false
  }
  if (typeof origin === 'string' && origin.length > 0) {
    let originHost = null
    try { originHost = new URL(origin).host } catch { originHost = null }
    if (originHost === null || originHost.toLowerCase() !== String(host).toLowerCase()) {
      sendJson(res, 403, { ok: false, code: 'forbidden', error: 'cross-origin request' })
      return false
    }
    return true
  }
  if (!isLoopbackAddress(socket.remoteAddress)) {
    sendJson(res, 403, { ok: false, code: 'forbidden', error: 'local origin required' })
    return false
  }
  return true
}

export function collectDescendants(headers, sessionId) {
  const byParent = new Map()
  for (const header of headers) {
    if (typeof header.parentSession !== 'string' || header.origin !== 'subagent') continue
    const key = bareSessionId(header.parentSession)
    const list = byParent.get(key)
    if (list === undefined) byParent.set(key, [header])
    else list.push(header)
  }
  const found = []
  const seen = new Set([bareSessionId(sessionId)])
  const queue = [bareSessionId(sessionId)]
  while (queue.length > 0) {
    const current = queue.shift()
    for (const child of byParent.get(current) ?? []) {
      const key = bareSessionId(child.id)
      if (seen.has(key)) continue
      seen.add(key)
      found.push(child)
      queue.push(key)
    }
  }
  return found
}

function runCommand(program, args) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(program, args, { stdio: 'ignore' })
    } catch {
      resolve(false)
      return
    }
    child.on('error', () => resolve(false))
    child.on('exit', (code) => resolve(code === 0))
  })
}

async function moveToTrash(targets) {
  const existing = targets.filter((target) => fs.existsSync(target))
  if (existing.length === 0) return 0
  if (process.platform === 'linux' && await runCommand('gio', ['trash', ...existing])) return existing.length
  if (process.platform === 'darwin' && await runCommand('osascript', [
    '-e', 'tell application "Finder" to delete POSIX file ' + JSON.stringify(existing[0]),
  ])) return existing.length
  // Recoverable fallback: stage inside a timestamped folder under $DSH_HOME.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = path.join(dshHome(), `session-trash-${stamp}-${process.pid}`)
  await fs.promises.mkdir(dir, { recursive: true })
  let moved = 0
  for (const target of existing) {
    try {
      await fs.promises.rename(target, path.join(dir, path.basename(target)))
      moved += 1
    } catch {
      // cross-device or busy: leave in place so the verify step reports it
    }
  }
  return moved
}

function createFallbackEngine() {
  const findSessionDirs = (sessionId) => {
    const root = path.join(dshHome(), 'sessions')
    let entries = []
    try { entries = fs.readdirSync(root, { withFileTypes: true }) } catch { return [] }
    const variants = idVariants(sessionId)
    const found = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      for (const variant of variants) {
        const candidate = path.join(root, entry.name, variant)
        try {
          if (fs.statSync(candidate).isDirectory()) found.push(candidate)
        } catch { /* keep scanning */ }
      }
    }
    return found
  }

  const deleteSessions = async (ctx, sessionIds, options = {}) => {
    const recycle = options.recycle !== false
    const results = []
    for (const sessionId of sessionIds) {
      if (!isValidSessionId(sessionId)) {
        results.push({ sessionId, ok: false, code: 'invalid', error: 'invalid session id' })
        continue
      }
      try {
        const agent = ctx.get('agents')?.get?.(sessionId)
        if (agent) {
          try { agent.cancel?.('session-cleaner delete') } catch { /* best effort */ }
          if (typeof agent.whenIdle === 'function') {
            await Promise.race([
              agent.whenIdle(),
              new Promise((resolve) => setTimeout(resolve, 5000)),
            ])
          }
        }
        const sp = ctx.get('sessionPersistence')
        if (sp && typeof sp.open === 'function') {
          try {
            const handle = await sp.open(sessionId, 'write')
            await handle.close()
          } catch (error) {
            results.push({ sessionId, ok: false, code: 'busy', error: String(error?.message || error) })
            continue
          }
        }
        const dirs = findSessionDirs(sessionId)
        if (recycle) await moveToTrash(dirs)
        else for (const dir of dirs) await fs.promises.rm(dir, { recursive: true, force: true })
        const ws = ctx.get('workspaceRegistry')
        if (ws && typeof ws.list === 'function') {
          for (const workspace of ws.list()) {
            if (workspace.sessionIds?.includes?.(sessionId)) {
              await workspace.detachSession(sessionId).catch(() => {})
            }
          }
        }
        results.push({ sessionId, ok: true, removed: dirs.length })
      } catch (error) {
        results.push({ sessionId, ok: false, code: 'internal', error: String(error?.message || error) })
      }
    }
    return results
  }

  return {
    kind: 'builtin',
    version: null,
    internals: {
      bareSessionId,
      collectDescendants,
      guard,
      resolveTrustedHosts,
      deleteSessions,
      planArtifacts: async () => { throw new Error('Artifact quarantine requires dsh-delete-session') },
      runQuarantine: async () => null,
      warmCompiledHelpers: () => {},
    },
  }
}

let cached = null

/**
 * Candidate profile directories that may hold `dsh-delete-session`.
 * A workspace-linked bundle resolves bare imports from its real checkout path,
 * not the profile's `node_modules`, so also resolve through the profile anchor.
 */
function candidateProfileDirs() {
  const dirs = []
  if (process.env.DSH_PROFILE_DIR) dirs.push(process.env.DSH_PROFILE_DIR)
  const profilesRoot = path.join(dshHome(), 'profiles')
  if (process.env.DSH_PROFILE) dirs.push(path.join(profilesRoot, process.env.DSH_PROFILE))
  try {
    for (const entry of fs.readdirSync(profilesRoot, { withFileTypes: true })) {
      if (entry.isDirectory() || entry.isSymbolicLink()) dirs.push(path.join(profilesRoot, entry.name))
    }
  } catch { /* no profiles directory */ }
  return [...new Set(dirs)]
}

async function importReferenceEngine() {
  try {
    const mod = await import('dsh-delete-session')
    if (mod?.internals && typeof mod.internals.deleteSessions === 'function') {
      return { mod, version: null }
    }
  } catch { /* fall through to profile-anchored resolution */ }
  for (const dir of candidateProfileDirs()) {
    try {
      const requireFromProfile = createRequire(path.join(dir, 'package.json'))
      const entry = requireFromProfile.resolve('dsh-delete-session')
      const mod = await import(pathToFileURL(entry).href)
      if (mod?.internals && typeof mod.internals.deleteSessions === 'function') {
        let version = null
        try { version = requireFromProfile('dsh-delete-session/package.json')?.version ?? null } catch { /* optional */ }
        return { mod, version }
      }
    } catch { /* try the next profile */ }
  }
  return null
}

/** Load the deletion engine once per plugin activation. */
export async function loadEngine() {
  if (cached !== null) return cached
  try {
    const found = await importReferenceEngine()
    if (found) {
      cached = { kind: 'dsh-delete-session', version: found.version, internals: found.mod.internals }
      return cached
    }
  } catch {
    // dsh-delete-session not installed in this profile: use the built-in engine.
  }
  cached = createFallbackEngine()
  return cached
}
