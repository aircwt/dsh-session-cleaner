// Read-only session inventory for the Session Cleaner panel.
//
// Combines DSH's live-preferred session catalog with workspace accounting
// (archived / pinned sets, workspace titles), persistence snapshots (size and
// event count), and the subagent parent/child graph — without opening or
// replaying any session log.
import { bareSessionId } from './engine.js'

async function listRecords(ctx, signal) {
  const query = ctx.get('sessionQuery')
  if (query && typeof query.listSessions === 'function') {
    try {
      const records = await query.listSessions(signal)
      if (Array.isArray(records) && records.length > 0) return records
    } catch {
      // fall through to persistence
    }
  }
  const persistence = ctx.get('sessionPersistence')
  if (persistence && typeof persistence.list === 'function') {
    const snapshots = await persistence.list({ signal })
    return (snapshots ?? []).map((snapshot) => ({
      header: snapshot.header,
      live: false,
      persisted: true,
      formatStatus: snapshot.formatStatus,
    }))
  }
  return []
}

async function listSummaries(ctx, signal) {
  const controller = ctx.get('sessionController')
  if (!controller || typeof controller.list !== 'function') return new Map()
  try {
    const result = await controller.list({}, signal)
    const map = new Map()
    for (const item of result?.items ?? []) {
      if (item && typeof item.sessionId === 'string') map.set(item.sessionId, item)
    }
    return map
  } catch {
    return new Map()
  }
}

async function listPersistenceSnapshots(ctx, signal) {
  const persistence = ctx.get('sessionPersistence')
  if (!persistence || typeof persistence.list !== 'function') return new Map()
  try {
    const snapshots = await persistence.list({ signal })
    const map = new Map()
    for (const snapshot of snapshots ?? []) {
      if (snapshot?.header?.id) map.set(bareSessionId(snapshot.header.id), snapshot)
    }
    return map
  } catch {
    return new Map()
  }
}

function catalogFromProjections(projections) {
  const catalog = projections?.values?.subagentCatalog
  return Array.isArray(catalog) ? catalog : []
}

/**
 * Build the complete session inventory.
 * @param ctx - Host Cordis context.
 * @param options - `{ signal?: AbortSignal, headers?: SessionHeader[] }`.
 */
export async function buildInventory(ctx, options = {}) {
  const { signal } = options
  const [records, summaries, persisted] = await Promise.all([
    listRecords(ctx, signal),
    listSummaries(ctx, signal),
    listPersistenceSnapshots(ctx, signal),
  ])

  const registry = ctx.get('workspaceRegistry')
  let archivedIds = []
  let pinnedIds = []
  let workspaces = []
  if (registry) {
    try { archivedIds = [...(registry.archivedSessionIds ?? [])] } catch { archivedIds = [] }
    try { pinnedIds = [...(registry.pinnedSessionIds ?? [])] } catch { pinnedIds = [] }
    try { workspaces = registry.list() ?? [] } catch { workspaces = [] }
  }
  const archivedSet = new Set(archivedIds.map(bareSessionId))
  const pinnedSet = new Set(pinnedIds.map(bareSessionId))

  const workspaceRows = []
  const workspaceBySession = new Map()
  const workspaceByPath = new Map()
  for (const ws of workspaces) {
    workspaceRows.push({ id: ws.id, title: ws.title, path: ws.path })
    if (typeof ws.path === 'string') workspaceByPath.set(ws.path, ws)
    for (const sessionId of ws.sessionIds ?? []) {
      workspaceBySession.set(bareSessionId(sessionId), ws)
    }
  }

  const headers = options.headers ?? records
    .map((record) => record?.header)
    .filter((header) => header && typeof header.id === 'string')
  const recordById = new Map(records
    .filter((record) => record?.header && typeof record.header.id === 'string')
    .map((record) => [record.header.id, record]))
  const headerByBare = new Map()
  for (const header of headers) headerByBare.set(bareSessionId(header.id), header)

  // Direct subagent edges (forks and side conversations stay independent).
  const childrenByParent = new Map()
  for (const header of headers) {
    if (header.origin !== 'subagent' || typeof header.parentSession !== 'string') continue
    const parentKey = bareSessionId(header.parentSession)
    const list = childrenByParent.get(parentKey)
    if (list === undefined) childrenByParent.set(parentKey, [header])
    else list.push(header)
  }

  // Subagent display labels from each parent's catalog projection.
  const subagentInfoByBare = new Map()
  const projectionsService = ctx.get('sessionProjections')
  for (const [parentBare, children] of childrenByParent) {
    const parentHeader = headerByBare.get(parentBare)
    if (!parentHeader) continue
    const parentSummary = summaries.get(parentHeader.id)
    let catalog = catalogFromProjections(parentSummary?.projections)
    if (catalog.length === 0 && projectionsService && typeof projectionsService.getProjectionsFromCache === 'function') {
      try {
        catalog = catalogFromProjections(projectionsService.getProjectionsFromCache(parentHeader, ['subagentCatalog']))
      } catch { /* cache miss */ }
    }
    for (const entry of catalog) {
      if (entry && typeof entry.id === 'string') {
        subagentInfoByBare.set(bareSessionId(entry.id), entry)
      }
    }
    for (const child of children) {
      if (!subagentInfoByBare.has(bareSessionId(child.id))) {
        subagentInfoByBare.set(bareSessionId(child.id), {})
      }
    }
  }

  const ancestorsOf = (header) => {
    const chain = []
    const seen = new Set([bareSessionId(header.id)])
    let cursor = header
    while (cursor?.origin === 'subagent' && typeof cursor.parentSession === 'string') {
      const parent = headerByBare.get(bareSessionId(cursor.parentSession))
      if (!parent || seen.has(bareSessionId(parent.id))) break
      seen.add(bareSessionId(parent.id))
      chain.push(parent)
      cursor = parent
    }
    return chain
  }

  // Memoized breadth-first descendants over the already-built edge map, so
  // listing N sessions stays O(N + edges) instead of rebuilding the map per row.
  const descendantsCache = new Map()
  const descendantsOf = (bareId) => {
    const cached = descendantsCache.get(bareId)
    if (cached !== undefined) return cached
    const found = []
    const seen = new Set([bareId])
    const queue = [bareId]
    while (queue.length > 0) {
      const current = queue.shift()
      for (const child of childrenByParent.get(current) ?? []) {
        const key = bareSessionId(child.id)
        if (seen.has(key)) continue
        seen.add(key)
        found.push(child)
        queue.push(key)
      }
    }
    descendantsCache.set(bareId, found)
    return found
  }

  const cachedSummaryFor = (header) => {
    if (!projectionsService || typeof projectionsService.getProjectionsFromCache !== 'function') return undefined
    try {
      const title = projectionsService.getProjectionsFromCache(header, ['title'])?.values?.title
      const metadata = projectionsService.getProjectionsFromCache(header, ['sessionListMetadata'])?.values?.sessionListMetadata
      return { title, blank: metadata?.blank, lastPromptAt: metadata?.lastPromptAt }
    } catch {
      return undefined
    }
  }

  const sessions = headers.map((header) => {
    const id = header.id
    const bareId = bareSessionId(id)
    const summary = summaries.get(id)
    const coldSummary = summary === undefined ? cachedSummaryFor(header) : undefined
    const record = recordById.get(id)
    const snap = persisted.get(bareId)
    const isSubagent = header.origin === 'subagent'
    const parentBare = typeof header.parentSession === 'string' ? bareSessionId(header.parentSession) : null
    const orphan = isSubagent && parentBare !== null && !headerByBare.has(parentBare)
    const ancestors = ancestorsOf(header)
    const depth = isSubagent ? ancestors.length + (orphan ? 0 : 0) : 0
    const selfArchived = archivedSet.has(bareId)
    const archivedByAncestor = ancestors.some((ancestor) => archivedSet.has(bareSessionId(ancestor.id)))
    const directChildren = childrenByParent.get(bareId) ?? []
    const descendants = isSubagent || directChildren.length > 0
      ? descendantsOf(bareId)
      : []
    const subInfo = subagentInfoByBare.get(bareId)
    const ownSubProjection = isSubagent && projectionsService && typeof projectionsService.getProjectionsFromCache === 'function'
      ? (() => {
          try { return projectionsService.getProjectionsFromCache(header, ['subagent'])?.values?.subagent } catch { return undefined }
        })()
      : undefined
    const ws = workspaceBySession.get(bareId)
      ?? (typeof header.cwd === 'string' ? workspaceByPath.get(header.cwd) : undefined)
      ?? ancestors.map((ancestor) => workspaceBySession.get(bareSessionId(ancestor.id))
        ?? (typeof ancestor.cwd === 'string' ? workspaceByPath.get(ancestor.cwd) : undefined)).find(Boolean)
    const rootAncestor = ancestors.length > 0 ? ancestors[ancestors.length - 1] : header
    const live = record?.live === true || summary?.agentAvailable === true
    const running = summary?.running === true
    const sizeBytes = typeof snap?.sizeBytes === 'number' ? snap.sizeBytes : null
    const eventCount = typeof snap?.eventCount === 'number' ? snap.eventCount : null
    const summaryTitle = typeof summary?.projections?.values?.title === 'string' ? summary.projections.values.title : ''
    const title = summaryTitle || (typeof coldSummary?.title === 'string' ? coldSummary.title : '')
    const lastPromptAt = typeof coldSummary?.lastPromptAt === 'number' ? coldSummary.lastPromptAt : 0

    return {
      id,
      bareId,
      title,
      cwd: typeof header.cwd === 'string' ? header.cwd : '',
      workspaceId: ws?.id ?? null,
      workspaceTitle: ws?.title ?? '',
      origin: header.origin ?? 'ordinary',
      parentSessionId: typeof header.parentSession === 'string' ? header.parentSession : null,
      rootSessionId: rootAncestor.id,
      isSubagent,
      depth,
      orphan,
      selfArchived,
      archived: selfArchived || archivedByAncestor,
      archivedByAncestor,
      pinned: pinnedSet.has(bareId),
      live,
      persisted: record?.persisted ?? snap !== undefined,
      running,
      // Subagent logs never contain human turns; `blank` is reserved for
      // unstarted draft conversations so the Blank filter stays meaningful.
      blank: !isSubagent && (summary?.blank === true || coldSummary?.blank === true),
      createdAt: typeof header.createdAt === 'number' ? header.createdAt : 0,
      updatedAt: typeof summary?.updatedAt === 'number' ? summary.updatedAt : Math.max(header.createdAt ?? 0, lastPromptAt),
      eventCount,
      sizeBytes,
      formatStatus: record?.formatStatus ?? snap?.formatStatus ?? null,
      agentPreset: typeof header.agentPreset === 'string' ? header.agentPreset : '',
      childCount: directChildren.length,
      descendantCount: descendants.length,
      descendantIds: descendants.map((child) => child.id),
      subagentMode: subInfo?.mode ?? ownSubProjection?.mode ?? null,
      subagentLabel: subInfo?.label ?? ownSubProjection?.label ?? '',
      subagentName: subInfo?.name ?? '',
    }
  })

  // Orphaned descendants cannot reach an existing root through a missing parent;
  // count the whole connected subtree so batch cleanup reports honest totals.
  const orphanRoots = sessions.filter((row) => row.orphan)
  const orphanIds = new Set()
  for (const root of orphanRoots) {
    orphanIds.add(root.id)
    for (const childId of root.descendantIds) orphanIds.add(childId)
  }

  const stats = {
    total: sessions.length,
    active: sessions.filter((row) => !row.archived && !row.isSubagent).length,
    archived: sessions.filter((row) => row.archived).length,
    subagents: sessions.filter((row) => row.isSubagent).length,
    orphans: orphanIds.size,
    blank: sessions.filter((row) => row.blank).length,
    running: sessions.filter((row) => row.running).length,
  }

  return {
    sessions,
    workspaces: workspaceRows,
    stats,
    generatedAt: Date.now(),
  }
}
