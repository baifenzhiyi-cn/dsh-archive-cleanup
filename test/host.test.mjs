import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CLEAR_STALE_PATH,
  DELETE_PATH,
  FORGET_PATH,
  LIST_PATH,
  MAX_DELETE_IDS,
  buildListModel,
  clearStaleSessionSummaries,
  deleteEligibleSessions,
  deleteProjectionCacheEntries,
  descendantCounts,
  forgetMissingArchivedSessions,
  normalizeDeleteIds,
} from '../lib/host.js'
import { apply } from '../index.js'

function collectDeletionSet(rootId, headers) {
  const children = new Map()
  for (const header of headers) {
    if (header.parentSession === undefined) continue
    if (header.origin !== 'subagent' && header.origin !== 'side') continue
    if (!children.has(header.parentSession)) children.set(header.parentSession, [])
    children.get(header.parentSession).push(header.id)
  }
  const result = [rootId]
  const seen = new Set(result)
  for (let index = 0; index < result.length; index += 1) {
    for (const child of children.get(result[index]) ?? []) {
      if (seen.has(child)) continue
      seen.add(child)
      result.push(child)
    }
  }
  return result
}

function createRegistry({ archivedIds = [], sessions = [], workspaces = [] } = {}) {
  const archived = new Set(archivedIds)
  const sessionMap = new Map(sessions.map(session => [session.header.id, session]))
  const deletedCalls = []
  const environments = new Map(workspaces.map(workspace => [workspace.defaultEnvironmentId, workspace.path]))
  return {
    deletedCalls,
    sessionMap,
    archived,
    get archivedSessionIds() {
      return [...archived]
    },
    list() {
      return workspaces.map(workspace => ({
        id: workspace.id,
        title: workspace.title,
        defaultEnvironmentId: workspace.defaultEnvironmentId,
        sessionIds: [...workspace.sessionIds],
      }))
    },
    environments: {
      mainDirectory(environmentId) {
        const path = environments.get(environmentId)
        if (path === undefined) throw new Error('environment missing')
        return path
      },
    },
    async deleteSession(id) {
      deletedCalls.push(id)
      const session = sessionMap.get(id)
      if (session === undefined) {
        const error = new Error(`unknown session ${id}`)
        error.name = 'WorkspaceUnknownSessionError'
        throw error
      }
      const header = session.header
      if (header.origin === 'subagent'
        && header.parentSession !== undefined && sessionMap.has(header.parentSession)) {
        const error = new Error('a subagent is deleted only with its creator')
        error.name = 'WorkspaceSessionDeleteOriginError'
        throw error
      }
      const deletionSet = collectDeletionSet(id, [...sessionMap.values()].map(entry => entry.header))
      for (const member of deletionSet) {
        sessionMap.delete(member)
        archived.delete(member)
      }
      return deletionSet
    },
    async unarchiveSession(id) {
      archived.delete(id)
    },
  }
}

function createPersistence(sessions, { canDelete = true } = {}) {
  return {
    capabilities() {
      return { delete: canDelete }
    },
    async list() {
      return sessions
    },
    async stat(id) {
      return sessions.find(session => session.header.id === id)
    },
  }
}

function createQuery(titles = {}) {
  return {
    async readTitleSnapshots(ids) {
      return ids.map(id => ({
        sessionId: id,
        status: 'fulfilled',
        value: { session: { id }, ...(titles[id] === undefined ? {} : { title: { title: titles[id] } }) },
      }))
    },
  }
}

function createProjectionCache(ids = []) {
  const table = new Map(ids.map(id => [id, { identity: { createdAt: 1 }, rows: {} }]))
  return {
    table,
    requireTable() {
      return {
        keys: () => table.keys(),
        get: id => table.get(id),
        async deleteMany(keys) {
          let removed = 0
          for (const key of keys) {
            if (table.delete(key)) removed += 1
          }
          return removed
        },
      }
    },
  }
}

const rootOne = {
  header: { id: 'session-root-1', createdAt: 1000, cwd: 'C:/work/a', origin: undefined },
  eventCount: 5,
  sizeBytes: 1000,
}
const subOne = {
  header: { id: 'session-sub-1', createdAt: 1100, parentSession: 'session-root-1', origin: 'subagent' },
  eventCount: 2,
  sizeBytes: 200,
}
const sideOne = {
  header: { id: 'session-side-1', createdAt: 1200, parentSession: 'session-root-1', origin: 'side' },
  eventCount: 1,
  sizeBytes: 100,
}
const forkOne = {
  header: { id: 'session-fork-1', createdAt: 1300, parentSession: 'session-root-1', origin: undefined },
  eventCount: 3,
  sizeBytes: 300,
}
const rootTwo = {
  header: { id: 'session-root-2', createdAt: 2000, cwd: 'C:/work/b', origin: undefined },
  eventCount: 7,
  sizeBytes: 500,
}
const ungroupedRoot = {
  header: { id: 'session-ungrouped-1', createdAt: 1500, cwd: 'C:/work/c', origin: undefined },
  eventCount: 4,
  sizeBytes: 400,
}

test('normalizeDeleteIds checks shape, bounds, and duplicates', () => {
  assert.deepEqual(normalizeDeleteIds([' a ', 'a', 'b']), { ok: true, ids: ['a', 'b'] })
  assert.equal(normalizeDeleteIds([]).ok, false)
  assert.equal(normalizeDeleteIds(['']).ok, false)
  assert.equal(normalizeDeleteIds([42]).ok, false)
  assert.equal(normalizeDeleteIds('a').ok, false)
  const tooMany = normalizeDeleteIds(Array.from({ length: MAX_DELETE_IDS + 1 }, (_, index) => `id-${index}`))
  assert.equal(tooMany.ok, false)
  assert.deepEqual(
    normalizeDeleteIds(Array.from({ length: MAX_DELETE_IDS + 50 }, () => 'same-id')),
    { ok: true, ids: ['same-id'] },
  )
})

test('descendantCounts follows only subagent and side descendants', () => {
  const counts = descendantCounts(
    ['session-root-1'],
    [rootOne, subOne, sideOne, forkOne, rootTwo].map(session => session.header),
  )
  assert.equal(counts.get('session-root-1'), 2)
})

test('buildListModel lists archived and ungrouped roots with titles, workspaces, and descendants', async () => {
  const sessions = [rootOne, subOne, sideOne, forkOne, rootTwo, ungroupedRoot]
  const registry = createRegistry({
    archivedIds: ['session-root-1', 'session-root-2', 'session-missing'],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-root-1', 'session-root-2', 'session-fork-1'],
    }],
  })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessionQuery: createQuery({ 'session-root-1': 'Alpha' }),
    sessions: {
      list: () => [{ id: 'session-root-2' }, { header: { id: 'session-sub-1' } }],
    },
  })
  assert.equal(model.ok, true)
  assert.equal(model.canDelete, true)
  assert.equal(model.totalArchived, 3)
  assert.equal(model.eligibleCount, 3)
  assert.equal(model.listedCount, 3)
  assert.equal(model.archivedCount, 2)
  assert.equal(model.ungroupedCount, 1)
  assert.equal(model.missingCount, 1)
  assert.equal(model.liveCount, 2)
  assert.equal(model.liveStatusKnown, true)
  assert.equal(model.totalBytes, 2200)
  assert.equal(model.sizeKnownForAll, true)
  assert.deepEqual(model.items.map(item => item.id), ['session-root-2', 'session-ungrouped-1', 'session-root-1'])
  assert.equal(model.items.some(item => item.id === 'session-sub-1'), false)
  assert.equal(model.items.some(item => item.id === 'session-side-1'), false)
  assert.equal(model.items.some(item => item.id === 'session-fork-1'), false)
  const first = model.items.find(item => item.id === 'session-root-1')
  assert.equal(first.title, 'Alpha')
  assert.equal(first.workspaceTitle, 'Work A')
  assert.equal(first.workspacePath, 'C:/work/a')
  assert.equal(first.descendantCount, 2)
  assert.equal(first.sizeBytes, 1300)
  assert.equal(first.sizeComplete, true)
  assert.equal(first.eventCount, 8)
  assert.equal(first.eventCountComplete, true)
  assert.equal(first.live, true)
  assert.equal(first.liveMemberCount, 1)
  assert.equal(first.archived, true)
  assert.equal(first.ungrouped, false)
  const ungrouped = model.items.find(item => item.id === 'session-ungrouped-1')
  assert.equal(ungrouped.archived, false)
  assert.equal(ungrouped.ungrouped, true)
  assert.equal(ungrouped.workspaceId, null)
  assert.equal(ungrouped.descendantCount, 0)
  assert.equal(ungrouped.sizeBytes, 400)
  assert.equal(model.items.find(item => item.id === 'session-root-2').live, true)
  assert.equal(model.items.find(item => item.id === 'session-root-2').liveMemberCount, 1)
  assert.equal(model.items.find(item => item.id === 'session-root-2').archived, true)
  assert.equal(model.items.find(item => item.id === 'session-root-2').ungrouped, false)
  assert.equal(model.items.find(item => item.id === 'session-root-2').title, null)
})

test('buildListModel keeps an archived session with no workspace in the archived scope', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: ['session-root-1'], sessions, workspaces: [] })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessions: { list: () => [] },
  })
  assert.equal(model.items.length, 1)
  assert.equal(model.items[0].archived, true)
  assert.equal(model.items[0].ungrouped, true)
  assert.equal(model.archivedCount, 1)
  assert.equal(model.ungroupedCount, 1)
})

test('buildListModel never lists archived subagent or side children as roots', async () => {
  const sessions = [rootOne, subOne, sideOne]
  const registry = createRegistry({
    archivedIds: ['session-sub-1', 'session-side-1'],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-root-1'],
    }],
  })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessions: { list: () => [] },
  })
  assert.equal(model.totalArchived, 2)
  assert.equal(model.items.length, 0)
  assert.equal(model.archivedCount, 0)
  assert.equal(model.ungroupedCount, 0)
  assert.equal(model.missingCount, 0)
})

test('buildListModel totals descendant sizes and marks incomplete sets', async () => {
  const archivedRoot = {
    header: { id: 'session-size-root', createdAt: 100, cwd: 'C:/work/size' },
    eventCount: 2,
    sizeBytes: 100,
  }
  const sizedChild = {
    header: { id: 'session-size-child-a', createdAt: 101, parentSession: 'session-size-root', origin: 'subagent' },
    eventCount: 1,
    sizeBytes: 20,
  }
  const unsizedChild = {
    header: { id: 'session-size-child-b', createdAt: 102, parentSession: 'session-size-root', origin: 'subagent' },
    eventCount: 1,
  }
  const sessions = [archivedRoot, sizedChild, unsizedChild]
  const registry = createRegistry({
    archivedIds: ['session-size-root'],
    sessions,
  })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessions: { list: () => [] },
  })
  assert.equal(model.items.length, 1)
  const rootItem = model.items.find(item => item.id === 'session-size-root')
  assert.equal(rootItem.sizeBytes, 120)
  assert.equal(rootItem.sizeComplete, false)
  assert.equal(rootItem.eventCount, 4)
  assert.equal(rootItem.eventCountComplete, true)
  assert.equal(rootItem.descendantCount, 2)
  assert.equal(model.sizeKnownForAll, false)
  assert.equal(model.totalBytes, 120)
  assert.equal(model.archivedCount, 1)
  assert.equal(model.ungroupedCount, 1)
})

test('buildListModel includes live-only descendants and marks their metrics incomplete', async () => {
  const root = {
    header: { id: 'session-live-root', createdAt: 100, cwd: 'C:/work/live' },
    eventCount: 2,
    sizeBytes: 100,
  }
  const liveChild = {
    id: 'session-live-child',
    header: {
      id: 'session-live-child',
      createdAt: 101,
      parentSession: 'session-live-root',
      origin: 'subagent',
      cwd: 'C:/work/live',
    },
  }
  const registry = createRegistry({ archivedIds: ['session-live-root'], sessions: [root] })
  const model = await buildListModel({
    registry,
    persistence: createPersistence([root]),
    sessions: { list: () => [liveChild] },
  })
  assert.equal(model.items.length, 1)
  const item = model.items[0]
  assert.equal(item.descendantCount, 1)
  assert.equal(item.live, true)
  assert.equal(item.liveMemberCount, 1)
  assert.equal(item.sizeBytes, 100)
  assert.equal(item.sizeComplete, false)
  assert.equal(item.eventCount, 2)
  assert.equal(item.eventCountComplete, false)
  assert.equal(model.totalBytes, 100)
  assert.equal(model.sizeKnownForAll, false)
  assert.equal(model.liveCount, 1)
})

test('buildListModel reports live status as unknown when the live session store cannot be read', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: ['session-root-1'], sessions })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessions: { list() { throw new Error('live store unavailable') } },
  })
  assert.equal(model.ok, true)
  assert.equal(model.liveCount, 0)
  assert.equal(model.liveStatusKnown, false)
  assert.equal(model.items[0].live, false)
  assert.equal(model.items[0].sizeComplete, false)
  assert.equal(model.items[0].eventCountComplete, false)
  assert.equal(model.items[0].descendantCountComplete, false)
})

test('buildListModel reports unknown sizes and unsupported deletion', async () => {
  const sessions = [{ header: { id: 'session-root-3', createdAt: 3000 }, eventCount: 1 }]
  const registry = createRegistry({
    archivedIds: ['session-root-3'],
    sessions,
    workspaces: [],
  })
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions, { canDelete: false }),
    sessionQuery: createQuery(),
    sessions: { list: () => [] },
  })
  assert.equal(model.canDelete, false)
  assert.equal(model.sizeKnownForAll, false)
  assert.equal(model.totalBytes, 0)
  assert.equal(model.items[0].sizeBytes, null)
  assert.equal(model.items[0].sizeComplete, false)
  assert.equal(model.items[0].workspaceId, null)
})

test('buildListModel counts only stale ungrouped projection-cache summaries', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({
    archivedIds: ['session-root-1', 'session-cache-archived'],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-cache-grouped'],
    }],
  })
  const cache = createProjectionCache([
    'session-root-1',
    'session-cache-ghost-a',
    'session-cache-ghost-b',
    'session-cache-grouped',
    'session-cache-archived',
    'session-cache-live',
  ])
  const model = await buildListModel({
    registry,
    persistence: createPersistence(sessions),
    sessions: {
      list: () => [{ id: 'session-cache-live', header: { id: 'session-cache-live' } }],
    },
    cache,
  })
  assert.equal(model.staleCacheCount, 2)
  assert.equal(model.staleCacheKnown, true)
  assert.equal(model.missingCount, 1)
})

test('clearStaleSessionSummaries removes only cache-only ungrouped summaries', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({
    archivedIds: ['session-root-1', 'session-cache-archived'],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-cache-grouped'],
    }],
  })
  const cache = createProjectionCache([
    'session-root-1',
    'session-cache-ghost-a',
    'session-cache-ghost-b',
    'session-cache-grouped',
    'session-cache-archived',
    'session-cache-live',
  ])
  const result = await clearStaleSessionSummaries({
    cache,
    registry,
    persistence: createPersistence(sessions),
    sessions: {
      list: () => [{ id: 'session-cache-live', header: { id: 'session-cache-live' } }],
    },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.removedIds, ['session-cache-ghost-a', 'session-cache-ghost-b'])
  assert.equal(result.removedCount, 2)
  assert.equal(cache.table.has('session-cache-ghost-a'), false)
  assert.equal(cache.table.has('session-cache-ghost-b'), false)
  for (const kept of ['session-root-1', 'session-cache-grouped', 'session-cache-archived', 'session-cache-live']) {
    assert.equal(cache.table.has(kept), true, `${kept} must stay cached`)
  }
})

test('clearStaleSessionSummaries fails closed when the live store cannot be read', async () => {
  const cache = createProjectionCache(['session-cache-ghost-a'])
  const result = await clearStaleSessionSummaries({
    cache,
    registry: createRegistry({ sessions: [] }),
    persistence: createPersistence([]),
    sessions: { list() { throw new Error('live store unavailable') } },
  })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'LIVE_LIST_FAILED')
  assert.equal(result.removedCount, 0)
  assert.equal(cache.table.has('session-cache-ghost-a'), true)
})

test('deleteProjectionCacheEntries reports an unavailable cache without throwing', async () => {
  const unavailable = await deleteProjectionCacheEntries(undefined, ['session-a'])
  assert.equal(unavailable.ok, false)
  assert.equal(unavailable.code, 'CACHE_UNAVAILABLE')
  const cache = createProjectionCache(['session-a', 'session-b'])
  const removed = await deleteProjectionCacheEntries(cache, ['session-a', 'session-missing'])
  assert.equal(removed.ok, true)
  assert.deepEqual(removed.removedIds, ['session-a'])
  assert.equal(cache.table.has('session-a'), false)
  assert.equal(cache.table.has('session-b'), true)
})

test('deleteEligibleSessions deletes archived and ungrouped roots and refuses grouped unarchived sessions', async () => {
  const sessions = [rootOne, subOne, sideOne, forkOne, rootTwo, ungroupedRoot]
  const registry = createRegistry({
    archivedIds: ['session-root-1', 'session-root-2'],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-root-2', 'session-fork-1'],
    }],
  })
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions) },
    ['session-root-1', 'session-ungrouped-1', 'session-fork-1', 'session-unknown'],
  )
  assert.equal(result.ok, false)
  assert.deepEqual(result.deletedRootIds, ['session-root-1', 'session-ungrouped-1'])
  assert.deepEqual(result.failures.map(failure => [failure.id, failure.code]), [
    ['session-fork-1', 'NOT_ELIGIBLE'],
    ['session-unknown', 'NOT_ELIGIBLE'],
  ])
  assert.equal(result.deletedCount, 2)
  assert.equal(result.affectedCount, 4)
  assert.equal(registry.deletedCalls.includes('session-fork-1'), false)
  assert.equal(registry.deletedCalls.includes('session-unknown'), false)
  assert.equal(registry.sessionMap.has('session-root-1'), false)
  assert.equal(registry.sessionMap.has('session-sub-1'), false)
  assert.equal(registry.sessionMap.has('session-side-1'), false)
  assert.equal(registry.sessionMap.has('session-ungrouped-1'), false)
  assert.equal(registry.sessionMap.has('session-fork-1'), true)
  assert.equal(registry.sessionMap.has('session-root-2'), true)
  assert.equal(registry.archived.size, 1)
})

test('deleteEligibleSessions refuses grouped unarchived roots and ungrouped child sessions', async () => {
  const sessions = [rootOne, subOne, sideOne, rootTwo]
  const registry = createRegistry({
    archivedIds: [],
    sessions,
    workspaces: [{
      id: 'workspace-a',
      title: 'Work A',
      defaultEnvironmentId: 'environment-a',
      path: 'C:/work/a',
      sessionIds: ['session-root-1', 'session-root-2'],
    }],
  })
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions) },
    ['session-root-1', 'session-sub-1', 'session-side-1'],
  )
  assert.equal(result.ok, false)
  assert.deepEqual(result.failures.map(failure => [failure.id, failure.code]), [
    ['session-root-1', 'NOT_ELIGIBLE'],
    ['session-sub-1', 'NOT_ELIGIBLE'],
    ['session-side-1', 'NOT_ELIGIBLE'],
  ])
  assert.equal(registry.deletedCalls.length, 0)
  assert.equal(registry.sessionMap.size, 4)
})

test('deleteEligibleSessions refuses archived child sessions even when they are archived', async () => {
  const sessions = [rootOne, subOne, sideOne]
  const registry = createRegistry({
    archivedIds: ['session-sub-1', 'session-side-1'],
    sessions,
  })
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions), sessions: { list: () => [] } },
    ['session-sub-1', 'session-side-1'],
  )
  assert.equal(result.ok, false)
  assert.deepEqual(result.failures.map(failure => [failure.id, failure.code]), [
    ['session-sub-1', 'NOT_ELIGIBLE'],
    ['session-side-1', 'NOT_ELIGIBLE'],
  ])
  assert.equal(registry.deletedCalls.length, 0)
  assert.equal(registry.sessionMap.size, 3)
})

test('deleteEligibleSessions fails closed when workspace membership cannot be read', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: [], sessions })
  registry.list = () => { throw new Error('workspace storage offline') }
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions) },
    ['session-root-1'],
  )
  assert.equal(result.ok, false)
  assert.equal(result.failures.length, 1)
  assert.equal(result.failures[0].code, 'ELIGIBILITY_FAILED')
  assert.match(result.failures[0].message, /workspace storage offline/)
  assert.equal(registry.deletedCalls.length, 0)
  assert.equal(registry.sessionMap.has('session-root-1'), true)
})

test('deleteEligibleSessions fails closed when the workspace list is not an array', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: [], sessions })
  registry.list = () => null
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions), sessions: { list: () => [] } },
    ['session-root-1'],
  )
  assert.equal(result.ok, false)
  assert.equal(result.failures.length, 1)
  assert.equal(result.failures[0].code, 'ELIGIBILITY_FAILED')
  assert.match(result.failures[0].message, /workspace list/)
  assert.equal(registry.deletedCalls.length, 0)
})

test('deleteEligibleSessions still allows an archived root when workspace membership is unavailable', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: ['session-root-1'], sessions })
  registry.list = () => { throw new Error('workspace storage offline') }
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions), sessions: { list: () => [] } },
    ['session-root-1'],
  )
  assert.equal(result.ok, true)
  assert.deepEqual(result.deletedRootIds, ['session-root-1'])
  assert.equal(registry.sessionMap.has('session-root-1'), false)
})

test('buildListModel fails closed when the workspace list is not an array', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: [], sessions })
  registry.list = () => null
  await assert.rejects(
    buildListModel({
      registry,
      persistence: createPersistence(sessions),
      sessions: { list: () => [] },
    }),
    /workspace list/,
  )
})

test('deleteEligibleSessions treats a refused child request as covered when its parent is also deleted', async () => {
  const sessions = [rootOne, subOne, sideOne]
  const registry = createRegistry({
    archivedIds: ['session-sub-1', 'session-root-1'],
    sessions,
  })
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions) },
    ['session-sub-1', 'session-root-1'],
  )
  assert.equal(result.ok, true)
  assert.deepEqual(result.deletedRootIds, ['session-sub-1', 'session-root-1'])
  assert.equal(result.failures.length, 0)
  assert.equal(registry.sessionMap.size, 0)
})

test('deleteEligibleSessions refuses a store without deletion support', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: ['session-root-1'], sessions })
  const result = await deleteEligibleSessions(
    { registry, persistence: createPersistence(sessions, { canDelete: false }) },
    ['session-root-1'],
  )
  assert.equal(result.ok, false)
  assert.equal(result.code, 'UNSUPPORTED')
  assert.equal(registry.deletedCalls.length, 0)
  assert.equal(registry.sessionMap.has('session-root-1'), true)
})

test('forgetMissingArchivedSessions removes only stale archive records', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({
    archivedIds: ['session-root-1', 'session-missing', 'session-live-missing'],
    sessions,
  })
  const result = await forgetMissingArchivedSessions({
    registry,
    persistence: createPersistence(sessions),
    sessions: { list: () => [{ id: 'session-live-missing', header: { id: 'session-live-missing' } }] },
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.removedIds, ['session-missing'])
  assert.equal(result.removedCount, 1)
  assert.equal(registry.archived.has('session-root-1'), true)
  assert.equal(registry.archived.has('session-missing'), false)
  assert.equal(registry.archived.has('session-live-missing'), true)
  assert.equal(registry.sessionMap.has('session-root-1'), true)
  assert.equal(registry.deletedCalls.length, 0)
})

test('forgetMissingArchivedSessions refuses to guess when a stat check fails', async () => {
  const sessions = [rootOne]
  const registry = createRegistry({ archivedIds: ['session-root-1'], sessions })
  const persistence = createPersistence(sessions)
  persistence.stat = async () => { throw new Error('storage offline') }
  const result = await forgetMissingArchivedSessions({
    registry,
    persistence,
    sessions: { list: () => [] },
  })
  assert.equal(result.ok, false)
  assert.equal(result.removedCount, 0)
  assert.equal(result.failures[0].code, 'Error')
  assert.equal(registry.archived.has('session-root-1'), true)
})

test('apply registers owner-only list and delete routes and validates requests', async () => {
  const sessions = [rootOne, subOne, ungroupedRoot]
  const registry = createRegistry({ archivedIds: ['session-root-1', 'session-missing'], sessions })
  const persistence = createPersistence(sessions)
  const cache = createProjectionCache([
    'session-root-1',
    'session-sub-1',
    'session-ungrouped-1',
    'session-ghost-a',
    'session-ghost-b',
  ])
  const events = []
  const routes = new Map()
  const cleanups = []
  const ctx = {
    workspaceRegistry: registry,
    sessionPersistence: persistence,
    sessionQuery: createQuery({ 'session-root-1': 'Alpha' }),
    sessions: { list: () => [] },
    sessionProjectionCache: cache,
    emit(name, ...args) {
      events.push([name, ...args])
    },
    connection: {
      fetch: {
        register(route) {
          routes.set(route.path, route)
          return async () => {}
        },
      },
    },
    effect(factory, label) {
      const dispose = factory()
      cleanups.push({ label, dispose })
      return dispose
    },
  }
  apply(ctx)
  assert.equal(routes.get(LIST_PATH).methods[0], 'GET')
  assert.equal(routes.get(DELETE_PATH).methods[0], 'POST')
  assert.equal(routes.get(FORGET_PATH).methods[0], 'POST')
  assert.equal(routes.get(CLEAR_STALE_PATH).methods[0], 'POST')

  const listResponse = await routes.get(LIST_PATH).fetch(new Request(`http://localhost${LIST_PATH}`))
  assert.equal(listResponse.status, 200)
  const listBody = await listResponse.json()
  assert.equal(listBody.totalArchived, 2)
  assert.equal(listBody.eligibleCount, 2)
  assert.equal(listBody.archivedCount, 1)
  assert.equal(listBody.ungroupedCount, 2)
  assert.equal(listBody.missingCount, 1)
  assert.equal(listBody.staleCacheCount, 2)
  assert.equal(listBody.staleCacheKnown, true)
  assert.equal(listBody.items.find(item => item.id === 'session-root-1').title, 'Alpha')

  const clearResponse = await routes.get(CLEAR_STALE_PATH).fetch(new Request(`http://localhost${CLEAR_STALE_PATH}`, {
    method: 'POST',
    body: '{}',
  }))
  assert.equal(clearResponse.status, 200)
  const clearBody = await clearResponse.json()
  assert.equal(clearBody.ok, true)
  assert.deepEqual(clearBody.removedIds, ['session-ghost-a', 'session-ghost-b'])
  assert.equal(cache.table.has('session-ghost-a'), false)
  assert.equal(cache.table.has('session-ghost-b'), false)

  const forgetResponse = await routes.get(FORGET_PATH).fetch(new Request(`http://localhost${FORGET_PATH}`, {
    method: 'POST',
    body: '{}',
  }))
  assert.equal(forgetResponse.status, 200)
  const forgetBody = await forgetResponse.json()
  assert.equal(forgetBody.ok, true)
  assert.deepEqual(forgetBody.removedIds, ['session-missing'])

  const invalidResponse = await routes.get(DELETE_PATH).fetch(new Request(`http://localhost${DELETE_PATH}`, {
    method: 'POST',
    body: JSON.stringify({ ids: [] }),
  }))
  assert.equal(invalidResponse.status, 400)
  assert.equal((await invalidResponse.json()).code, 'INVALID_IDS')

  const deleteResponse = await routes.get(DELETE_PATH).fetch(new Request(`http://localhost${DELETE_PATH}`, {
    method: 'POST',
    body: JSON.stringify({ ids: ['session-root-1', 'session-ungrouped-1'] }),
  }))
  assert.equal(deleteResponse.status, 200)
  const deleteBody = await deleteResponse.json()
  assert.equal(deleteBody.ok, true)
  assert.deepEqual(deleteBody.deletedRootIds, ['session-root-1', 'session-ungrouped-1'])
  assert.equal(cache.table.has('session-root-1'), false)
  assert.equal(cache.table.has('session-sub-1'), false)
  assert.equal(cache.table.has('session-ungrouped-1'), false)
  assert.ok(events.some(([name, id]) => name === 'api-session/removed' && id === 'session-ghost-a'))
  assert.ok(events.some(([name, id]) => name === 'api-session/removed' && id === 'session-missing'))
  assert.ok(events.some(([name, id]) => name === 'api-session/removed' && id === 'session-root-1'))
  assert.ok(events.some(([name, id]) => name === 'api-session/removed' && id === 'session-sub-1'))
  assert.ok(events.some(([name, id]) => name === 'api-session/removed' && id === 'session-ungrouped-1'))
  assert.equal(registry.sessionMap.has('session-sub-1'), false)
  assert.equal(registry.sessionMap.has('session-root-1'), false)
  assert.equal(registry.sessionMap.has('session-ungrouped-1'), false)
  for (const entry of cleanups) assert.equal(typeof entry.dispose, 'function')
})
