import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bareSessionId, collectDescendants, guard } from '../lib/engine.js'
import { buildInventory } from '../lib/inventory.js'

function mockCtx({ records = [], summaries = [], snapshots = [], archived = [], pinned = [], workspaces = [], caches = {} } = {}) {
  const services = {
    sessionQuery: { listSessions: async () => records },
    sessionController: { list: async () => ({ items: summaries }) },
    sessionPersistence: { list: async () => snapshots },
    workspaceRegistry: {
      archivedSessionIds: archived,
      pinnedSessionIds: pinned,
      list: () => workspaces,
    },
    sessionProjections: {
      getProjectionsFromCache: (header, keys) => caches[header.id]?.[keys[0]]
        ? { values: { [keys[0]]: caches[header.id][keys[0]] } }
        : undefined,
    },
  }
  return { get: (name) => services[name] }
}

function header(id, extra = {}) {
  return { version: 4, id, createdAt: 1000, isSeeded: false, cwd: '/work/demo', ...extra }
}

test('bareSessionId normalizes the session- prefix', () => {
  assert.equal(bareSessionId('session-abc'), 'abc')
  assert.equal(bareSessionId('abc'), 'abc')
  assert.equal(bareSessionId('bili-whale'), 'bili-whale')
})

test('collectDescendants walks subagent edges breadth-first and ignores forks', () => {
  const headers = [
    header('root'),
    header('child-1', { origin: 'subagent', parentSession: 'root' }),
    header('grandchild', { origin: 'subagent', parentSession: 'session-child-1' }),
    header('fork-1', { origin: 'side', parentSession: 'root' }),
    header('legacy-fork', { parentSession: 'root' }),
  ]
  const found = collectDescendants(headers, 'session-root').map((entry) => entry.id)
  assert.deepEqual(found, ['child-1', 'grandchild'])
})

test('buildInventory marks archived descendants, orphans, workspace inheritance, and stats', async () => {
  const records = [
    { header: header('root'), live: true, persisted: true },
    { header: header('child', { origin: 'subagent', parentSession: 'root', cwd: undefined }), live: false, persisted: true },
    { header: header('grandchild', { origin: 'subagent', parentSession: 'session-child' }), live: false, persisted: true },
    { header: header('orphan', { origin: 'subagent', parentSession: 'gone' }), live: false, persisted: true },
    { header: header('orphan-kid', { origin: 'subagent', parentSession: 'orphan' }), live: false, persisted: true },
    { header: header('archived-parent'), live: false, persisted: true },
    { header: header('archived-kid', { origin: 'subagent', parentSession: 'archived-parent' }), live: false, persisted: true },
    { header: header('blank-session'), live: true, persisted: false },
  ]
  const summaries = [
    { sessionId: 'root', updatedAt: 5000, running: true, blank: false, projections: { values: { title: 'Main task', subagentCatalog: [{ id: 'child', mode: 'continuable', label: 'Reviewer', name: 'reviewer' }] } } },
    { sessionId: 'blank-session', updatedAt: 6000, running: false, blank: true, projections: { values: { title: null } } },
  ]
  const snapshots = [
    { header: header('root'), sizeBytes: 2048, eventCount: 42 },
    { header: header('child'), sizeBytes: 512, eventCount: 8 },
  ]
  const workspaces = [{ id: 'ws-1', title: 'Demo', path: '/work/demo', sessionIds: ['root'] }]

  const inventory = await buildInventory(mockCtx({
    records, summaries, snapshots, workspaces,
    archived: ['archived-parent'],
    pinned: ['root'],
  }))
  const byId = new Map(inventory.sessions.map((row) => [row.id, row]))

  assert.equal(byId.get('root').title, 'Main task')
  assert.equal(byId.get('root').childCount, 1)
  assert.equal(byId.get('root').descendantCount, 2)
  assert.equal(byId.get('root').pinned, true)
  assert.equal(byId.get('root').running, true)
  assert.equal(byId.get('root').sizeBytes, 2048)

  assert.equal(byId.get('child').subagentLabel, 'Reviewer')
  assert.equal(byId.get('child').subagentMode, 'continuable')
  assert.equal(byId.get('child').workspaceId, 'ws-1', 'subagent without cwd inherits parent workspace')
  assert.equal(byId.get('grandchild').depth, 2)
  assert.equal(byId.get('grandchild').workspaceTitle, 'Demo')

  assert.equal(byId.get('orphan').orphan, true)
  assert.equal(byId.get('orphan-kid').orphan, false)

  assert.equal(byId.get('archived-parent').selfArchived, true)
  assert.equal(byId.get('archived-kid').selfArchived, false)
  assert.equal(byId.get('archived-kid').archived, true)
  assert.equal(byId.get('archived-kid').archivedByAncestor, true)

  assert.deepEqual(inventory.stats, {
    total: 8,
    active: 2, // root, blank-session (non-subagent, non-archived)
    archived: 2,
    subagents: 5,
    orphans: 2,
    blank: 1,
    running: 1,
  })
})

test('buildInventory falls back to cached title and metadata for cwd-less cold sessions', async () => {
  const records = [{ header: header('cold-no-cwd', { cwd: undefined, createdAt: 1000 }), live: false, persisted: true }]
  const caches = {
    'cold-no-cwd': {
      title: 'Cached cold title',
      sessionListMetadata: { blank: true, lastPromptAt: 2500 },
    },
  }
  const inventory = await buildInventory(mockCtx({ records, caches }))
  const row = inventory.sessions[0]
  assert.equal(row.title, 'Cached cold title')
  assert.equal(row.blank, true)
  assert.equal(row.updatedAt, 2500)
})

test('guard enforces host, same-origin, and loopback rules', () => {
  const res = () => {
    const out = { status: 0, body: '' }
    return {
      out,
      writeHead(status) { out.status = status },
      end(payload) { out.body = payload },
    }
  }
  const ok = res()
  assert.equal(guard({ headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080' }, socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' } }, ok, []), true)

  const crossOrigin = res()
  assert.equal(guard({ headers: { host: '127.0.0.1:3080', origin: 'http://evil.example' }, socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' } }, crossOrigin, []), false)
  assert.equal(crossOrigin.out.status, 403)

  const remoteScript = res()
  assert.equal(guard({ headers: { host: '192.168.1.5:3080' }, socket: { remoteAddress: '192.168.1.20', localAddress: '192.168.1.5' } }, remoteScript, []), false)
  assert.equal(remoteScript.out.status, 403)

  const trusted = res()
  assert.equal(guard({ headers: { host: 'dsh.example.com', origin: 'https://dsh.example.com' }, socket: { remoteAddress: '10.0.0.2', localAddress: '10.0.0.1' } }, trusted, ['dsh.example.com']), true)
})
