/**
 * Host-side session cleanup operations shared by the list and delete routes.
 * The cleanup scope is archived root sessions plus ungrouped root sessions
 * (roots that no workspace accounts for). Grouped, unarchived sessions and all
 * child sessions stay out of scope.
 *
 * The only destructive primitive used here is the official
 * `workspaceRegistry.deleteSession()`. It stops live holders, removes stored
 * history (including subagent and side-chat descendants), and cleans up every
 * registry reference. This module never touches session files directly.
 */

export const LIST_PATH = '/api/archive-cleanup.list'
export const DELETE_PATH = '/api/archive-cleanup.delete'
export const FORGET_PATH = '/api/archive-cleanup.forget'
export const CLEAR_STALE_PATH = '/api/archive-cleanup.clear-stale'
export const MAX_DELETE_IDS = 200
const TITLE_BATCH_SIZE = 100

function text(value) {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value)
}

function errorMessage(error) {
  if (error instanceof Error) return error.message
  return text(error)
}

function isChildHeader(header) {
  return header?.origin === 'subagent' || header?.origin === 'side'
}

/**
 * Read the live session store strictly. A missing store or a non-array answer
 * is an unknown live state, never an empty one: callers must not claim that no
 * session is live when this throws.
 * @param {any} sessions
 * @returns {{ ids: Set<string>, headers: any[] }}
 */
function readLiveSessions(sessions) {
  if (typeof sessions?.list !== 'function') throw new Error('The live session store is unavailable.')
  const listed = sessions.list()
  if (!Array.isArray(listed)) throw new Error('The live session store did not return a session list.')
  const ids = new Set()
  const headers = []
  for (const session of listed) {
    const header = session?.header
    const id = text(session?.id ?? header?.id)
    if (id.length === 0) continue
    ids.add(id)
    if (header && header.id !== undefined) headers.push(header)
  }
  return { ids, headers }
}

function readWorkspaces(registry) {
  const listed = registry.list()
  if (!Array.isArray(listed)) throw new Error('The workspace registry did not return a workspace list.')
  return listed
}

function workspaceSessionIds(workspace) {
  if (!Array.isArray(workspace?.sessionIds)) {
    throw new Error('A workspace record did not include its session list.')
  }
  return workspace.sessionIds
}

async function readSessionSnapshot(persistence, id) {
  if (typeof persistence?.stat !== 'function') {
    throw new Error('The session store cannot verify whether a session exists.')
  }
  return persistence.stat(id)
}

function projectionCacheTable(cache) {
  try {
    const table = cache?.requireTable?.()
    if (table && typeof table.keys === 'function' && typeof table.get === 'function') return table
  } catch {
    // A missing cache API only disables stale-summary cleanup.
  }
  return undefined
}

function projectionCacheKeys(cache) {
  const table = projectionCacheTable(cache)
  if (table === undefined) return undefined
  try {
    return [...table.keys()].map(text).filter(id => id.length > 0)
  } catch {
    return undefined
  }
}

/**
 * Remove only derived projection-cache entries for session ids that no longer
 * exist. This never deletes history or session data.
 * @param {any} cache
 * @param {readonly string[]} ids
 */
export async function deleteProjectionCacheEntries(cache, ids) {
  const table = projectionCacheTable(cache)
  if (table === undefined) {
    return { ok: false, code: 'CACHE_UNAVAILABLE', removedIds: [], removedCount: 0 }
  }
  const requested = [...new Set(ids.map(text).filter(id => id.length > 0))]
  let existing
  try {
    existing = requested.filter(id => table.get(id) !== undefined)
  } catch (error) {
    return { ok: false, code: 'CACHE_READ_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  if (existing.length === 0) return { ok: true, removedIds: [], removedCount: 0 }
  try {
    if (typeof table.deleteMany === 'function') {
      await table.deleteMany(existing)
    } else if (typeof table.delete === 'function') {
      for (const id of existing) await table.delete(id)
    } else {
      return { ok: false, code: 'CACHE_DELETE_UNSUPPORTED', removedIds: [], removedCount: 0 }
    }
  } catch (error) {
    return { ok: false, code: 'CACHE_DELETE_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  return { ok: true, removedIds: existing, removedCount: existing.length }
}

/**
 * Stale session summaries are projection-cache entries for ids that are not
 * stored, live, archived, or accounted by any workspace. They can remain in a
 * client's already-loaded sidebar after a cold deletion; clearing the derived
 * cache and announcing their removal drops those ghost rows without touching
 * real session data.
 * @param {{ cache: any, registry: any, persistence: any, sessions: any }} services
 */
export async function clearStaleSessionSummaries({ cache, registry, persistence, sessions }) {
  const table = projectionCacheTable(cache)
  if (table === undefined) {
    return { ok: false, code: 'CACHE_UNAVAILABLE', message: 'The session projection cache is unavailable.', removedIds: [], removedCount: 0 }
  }
  let liveIds
  try {
    liveIds = readLiveSessions(sessions).ids
  } catch (error) {
    return { ok: false, code: 'LIVE_LIST_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  const groupedIds = new Set()
  try {
    for (const workspace of readWorkspaces(registry)) {
      for (const sessionId of workspaceSessionIds(workspace)) groupedIds.add(text(sessionId))
    }
  } catch (error) {
    return { ok: false, code: 'WORKSPACE_LIST_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  let snapshots
  try {
    snapshots = await persistence.list()
  } catch (error) {
    return { ok: false, code: 'PERSISTENCE_LIST_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  let archived
  try {
    archived = new Set(Array.from(registry.archivedSessionIds ?? [], text))
  } catch (error) {
    return { ok: false, code: 'ARCHIVE_READ_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  const storedIds = new Set()
  for (const snapshot of snapshots ?? []) {
    const id = text(snapshot?.header?.id)
    if (id.length > 0) storedIds.add(id)
  }
  let keys
  try {
    keys = [...table.keys()].map(text).filter(id => id.length > 0)
  } catch (error) {
    return { ok: false, code: 'CACHE_READ_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  const stale = [...new Set(keys)].filter(id => !archived.has(id)
    && !groupedIds.has(id)
    && !storedIds.has(id)
    && !liveIds.has(id))
  if (stale.length === 0) return { ok: true, removedIds: [], removedCount: 0 }
  // Re-read the live store immediately before the derived-cache removal so a
  // session that became live during this check is never treated as a ghost.
  let liveNow
  try {
    liveNow = readLiveSessions(sessions).ids
  } catch (error) {
    return { ok: false, code: 'LIVE_LIST_FAILED', message: errorMessage(error), removedIds: [], removedCount: 0 }
  }
  const target = stale.filter(id => !liveNow.has(id))
  const result = await deleteProjectionCacheEntries(cache, target)
  if (!result.ok) return { ...result, removedIds: [], removedCount: 0 }
  return { ...result, skippedLiveIds: stale.filter(id => liveNow.has(id)) }
}

/**
 * Validate the client-supplied deletion list. Deletion of archived sessions is
 * destructive, so the shape is checked at the boundary before any registry
 * lookup happens.
 * @param {unknown} input
 * @returns {{ ok: true, ids: string[] } | { ok: false, error: string }}
 */
export function normalizeDeleteIds(input) {
  if (!Array.isArray(input)) return { ok: false, error: 'ids must be an array' }
  if (input.length === 0) return { ok: false, error: 'ids must not be empty' }
  const ids = []
  const seen = new Set()
  for (const raw of input) {
    if (typeof raw !== 'string') return { ok: false, error: 'every id must be a string' }
    const id = raw.trim()
    if (id.length === 0 || id.length > 200) return { ok: false, error: 'every id must be 1 to 200 characters' }
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length > MAX_DELETE_IDS) {
      return { ok: false, error: `at most ${MAX_DELETE_IDS} unique sessions can be deleted at once` }
    }
  }
  return { ok: true, ids }
}

/**
 * Build the child index of the sessions the official deletion set follows.
 * Forks and rewind children are intentionally excluded: only
 * `origin: subagent | side` children are removed with their creator.
 * @param {readonly { id: unknown, parentSession?: unknown, origin?: unknown }[]} headers
 * @returns {Map<string, string[]>}
 */
function buildDeletionChildren(headers) {
  const children = new Map()
  for (const header of headers) {
    if (header.parentSession === undefined || header.parentSession === null) continue
    if (header.origin !== 'subagent' && header.origin !== 'side') continue
    const parent = text(header.parentSession)
    const child = text(header.id)
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(child)
  }
  return children
}

function deletionSetFor(rootId, children) {
  const seen = new Set([rootId])
  const queue = [rootId]
  for (let index = 0; index < queue.length; index += 1) {
    for (const child of children.get(queue[index]) ?? []) {
      if (seen.has(child)) continue
      seen.add(child)
      queue.push(child)
    }
  }
  return seen
}

/**
 * Count the subagent and side-chat descendants that deleting a root would also
 * remove. Forks and rewind children are intentionally excluded: the official
 * deletion set only follows `origin: subagent | side` children.
 * @param {readonly string[]} rootIds
 * @param {readonly { id: unknown, parentSession?: unknown, origin?: unknown }[]} headers
 * @returns {Map<string, number>}
 */
export function descendantCounts(rootIds, headers) {
  const children = buildDeletionChildren(headers)
  const result = new Map()
  for (const rootId of rootIds) {
    const root = text(rootId)
    result.set(root, deletionSetFor(root, children).size - 1)
  }
  return result
}

function titleFor(result) {
  if (result?.status !== 'fulfilled') return undefined
  const title = result.value?.title?.title
  return typeof title === 'string' && title.trim().length > 0 ? title : undefined
}

function capabilityDelete(persistence) {
  try {
    return persistence.capabilities?.()?.delete === true
  } catch {
    return false
  }
}

/**
 * Build the read model for the Settings page. Archived root sessions and
 * ungrouped root sessions are listed. Grouped, unarchived sessions and every
 * subagent/side child (archived or not) are excluded: children are removed
 * through their parent. Each item aggregates the deletion set the official
 * API would remove, including live-only descendants, and flags whether its
 * size/event/descendant metrics are complete. A row is marked live when the
 * root or any descendant is held by the running DSH process; an unreadable
 * live store sets liveStatusKnown=false and makes the deletion controls
 * unavailable.
 * @param {{ registry: any, persistence: any, sessionQuery?: any, sessions?: any, cache?: any, signal?: AbortSignal }} services
 */
export async function buildListModel({ registry, persistence, sessionQuery, sessions, cache, signal }) {
  const archivedIds = [...new Set(Array.from(registry.archivedSessionIds ?? [], id => text(id)))]
  const archivedSet = new Set(archivedIds)
  let liveIds = new Set()
  let liveHeaders = []
  let liveStatusKnown = true
  try {
    const live = readLiveSessions(sessions)
    liveIds = live.ids
    liveHeaders = live.headers
  } catch {
    // The archive listing stays useful even if the live-session registry
    // cannot be read; do not claim that no session is live in that case.
    liveStatusKnown = false
  }
  const listOptions = signal === undefined ? undefined : { signal }
  const snapshots = await persistence.list(listOptions)
  const snapshotById = new Map()
  for (const snapshot of snapshots ?? []) {
    const id = text(snapshot?.header?.id)
    if (id.length > 0) snapshotById.set(id, snapshot)
  }

  const workspaceBySession = new Map()
  const groupedIds = new Set()
  const environments = registry.environments
  for (const workspace of readWorkspaces(registry)) {
    let path
    try {
      path = environments?.mainDirectory?.(workspace.defaultEnvironmentId)
    } catch {
      path = undefined
    }
    const info = {
      workspaceId: text(workspace.id),
      title: text(workspace.title) || undefined,
      path: typeof path === 'string' && path.length > 0 ? path : undefined,
    }
    for (const sessionId of workspaceSessionIds(workspace)) {
      const key = text(sessionId)
      groupedIds.add(key)
      if (!workspaceBySession.has(key)) workspaceBySession.set(key, info)
    }
  }

  const headerById = new Map()
  for (const snapshot of snapshots ?? []) {
    const header = snapshot?.header
    const id = text(header?.id)
    if (id.length > 0) headerById.set(id, header)
  }
  for (const header of liveHeaders) {
    const id = text(header?.id)
    if (id.length > 0 && !headerById.has(id)) headerById.set(id, header)
  }
  const headers = [...headerById.values()]
  const candidateIds = []
  const candidateSet = new Set()
  for (const snapshot of snapshots ?? []) {
    const header = snapshot?.header
    const id = text(header?.id)
    if (id.length === 0 || candidateSet.has(id)) continue
    // Child sessions are never cleanup roots, even when archived. They are
    // removed through their parent, which keeps archived subagent rows from
    // becoming undeletable rows of their own.
    if (isChildHeader(header)) continue
    if (!archivedSet.has(id) && groupedIds.has(id)) continue
    candidateSet.add(id)
    candidateIds.push(id)
  }
  const missingCount = archivedIds.reduce((count, id) => count + (snapshotById.has(id) ? 0 : 1), 0)
  const deletionChildren = buildDeletionChildren(headers)
  const deletionSets = new Map()
  for (const id of candidateIds) deletionSets.set(id, deletionSetFor(id, deletionChildren))

  const titleById = new Map()
  if (sessionQuery && typeof sessionQuery.readTitleSnapshots === 'function') {
    for (let index = 0; index < candidateIds.length; index += TITLE_BATCH_SIZE) {
      if (signal?.aborted) break
      const batch = candidateIds.slice(index, index + TITLE_BATCH_SIZE)
      try {
        const observations = await sessionQuery.readTitleSnapshots(batch, signal)
        for (const observation of observations ?? []) {
          const title = titleFor(observation)
          const sessionId = text(observation?.sessionId ?? observation?.value?.session?.id)
          if (title !== undefined && sessionId.length > 0) titleById.set(sessionId, title)
        }
      } catch (error) {
        if (signal?.aborted) throw error
        // Titles are optional decoration: a failed observation must not hide
        // cleanup candidates or block the page.
      }
    }
  }

  const items = []
  for (const id of candidateIds) {
    const snapshot = snapshotById.get(id)
    if (snapshot === undefined) continue
    const header = snapshot.header
    const workspace = workspaceBySession.get(id)
    const archived = archivedSet.has(id)
    const ungrouped = !groupedIds.has(id)
    const deletionSet = deletionSets.get(id) ?? new Set([id])
    let sizeBytes = 0
    let sizeKnown = false
    let sizeComplete = true
    let eventCount = 0
    let eventKnown = false
    let eventComplete = true
    let liveMemberCount = 0
    for (const memberId of deletionSet) {
      const memberSnapshot = snapshotById.get(memberId)
      if (Number.isFinite(memberSnapshot?.sizeBytes)) {
        sizeBytes += memberSnapshot.sizeBytes
        sizeKnown = true
      } else {
        sizeComplete = false
      }
      if (Number.isFinite(memberSnapshot?.eventCount)) {
        eventCount += memberSnapshot.eventCount
        eventKnown = true
      } else {
        eventComplete = false
      }
      if (liveIds.has(memberId)) liveMemberCount += 1
    }
    items.push({
      id,
      archived,
      ungrouped,
      title: titleById.get(id) ?? null,
      workspaceId: workspace?.workspaceId ?? null,
      workspaceTitle: workspace?.title ?? null,
      workspacePath: workspace?.path ?? null,
      cwd: typeof header.cwd === 'string' && header.cwd.length > 0 ? header.cwd : null,
      createdAt: Number.isFinite(header.createdAt) ? header.createdAt : null,
      sizeBytes: sizeKnown ? sizeBytes : null,
      sizeComplete: liveStatusKnown && sizeKnown && sizeComplete,
      eventCount: eventKnown ? eventCount : null,
      eventCountComplete: liveStatusKnown && eventKnown && eventComplete,
      descendantCount: deletionSet.size - 1,
      descendantCountComplete: liveStatusKnown,
      live: liveStatusKnown && liveMemberCount > 0,
      liveMemberCount,
    })
  }
  items.sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0))
  const archivedCount = items.reduce((count, item) => count + (item.archived ? 1 : 0), 0)
  const ungroupedCount = items.reduce((count, item) => count + (item.ungrouped ? 1 : 0), 0)
  const liveCount = items.reduce((count, item) => count + (item.live ? 1 : 0), 0)
  const cacheIds = projectionCacheKeys(cache)
  let staleCacheCount = 0
  if (cacheIds !== undefined && liveStatusKnown) {
    const seen = new Set()
    for (const id of cacheIds) {
      if (seen.has(id)) continue
      seen.add(id)
      if (!archivedSet.has(id) && !groupedIds.has(id) && !snapshotById.has(id) && !liveIds.has(id)) {
        staleCacheCount += 1
      }
    }
  }

  const countedIds = new Set()
  let totalBytes = 0
  let sizeKnownForAll = true
  for (const item of items) {
    if (!item.sizeComplete) sizeKnownForAll = false
    for (const memberId of deletionSets.get(item.id) ?? [item.id]) {
      if (countedIds.has(memberId)) continue
      countedIds.add(memberId)
      const memberSnapshot = snapshotById.get(memberId)
      if (Number.isFinite(memberSnapshot?.sizeBytes)) totalBytes += memberSnapshot.sizeBytes
    }
  }

  return {
    ok: true,
    canDelete: capabilityDelete(persistence),
    generatedAt: Date.now(),
    totalArchived: archivedIds.length,
    eligibleCount: items.length,
    listedCount: items.length,
    archivedCount,
    ungroupedCount,
    missingCount,
    liveCount,
    liveStatusKnown,
    staleCacheCount,
    staleCacheKnown: cacheIds !== undefined && liveStatusKnown,
    totalBytes,
    sizeKnownForAll,
    items,
  }
}

/**
 * Permanently delete archived sessions and ungrouped root sessions through the
 * official registry. Grouped, unarchived sessions, subagent/side children,
 * and ids that no longer exist are refused even when a caller sends them
 * directly.
 * @param {{ registry: any, persistence: any, sessions?: any }} services
 * @param {readonly string[]} requestedIds
 */
export async function deleteEligibleSessions({ registry, persistence, sessions }, requestedIds) {
  if (!capabilityDelete(persistence)) {
    return {
      ok: false,
      code: 'UNSUPPORTED',
      message: 'The current session store does not support permanent deletion.',
      deletedRootIds: [],
      deletedIds: [],
      failures: [],
    }
  }
  const currentArchived = new Set(Array.from(registry.archivedSessionIds ?? [], id => text(id)))
  const liveHeadersById = new Map()
  try {
    for (const header of readLiveSessions(sessions).headers) {
      const id = text(header?.id)
      if (id.length > 0) liveHeadersById.set(id, header)
    }
  } catch {
    // Persisted headers below are still enough to validate most requests.
  }
  let groupedIds
  let groupedLookupError
  try {
    groupedIds = new Set()
    for (const workspace of readWorkspaces(registry)) {
      for (const sessionId of workspaceSessionIds(workspace)) groupedIds.add(text(sessionId))
    }
  } catch (error) {
    groupedIds = undefined
    groupedLookupError = error
  }
  const uniqueRequested = [...new Set(requestedIds)]
  const covered = new Set()
  const failures = []
  for (const id of uniqueRequested) {
    if (covered.has(id)) continue
    let snapshot
    try {
      snapshot = await readSessionSnapshot(persistence, id)
    } catch (error) {
      failures.push({
        id,
        code: typeof error?.code === 'string' && error.code.length > 0 ? error.code : error?.name ?? 'STAT_FAILED',
        message: errorMessage(error),
      })
      continue
    }
    const header = snapshot?.header ?? liveHeadersById.get(id)
    if (header === undefined) {
      failures.push({
        id,
        code: 'NOT_ELIGIBLE',
        message: 'The session does not exist or its header is unavailable.',
      })
      continue
    }
    if (isChildHeader(header)) {
      failures.push({
        id,
        code: 'NOT_ELIGIBLE',
        message: 'A subagent or side-chat session can only be deleted with its creator.',
      })
      continue
    }
    if (!currentArchived.has(id)) {
      if (groupedIds === undefined) {
        failures.push({
          id,
          code: 'ELIGIBILITY_FAILED',
          message: `Could not verify whether the session is grouped: ${errorMessage(groupedLookupError)}`,
        })
        continue
      }
      if (groupedIds.has(id)) {
        failures.push({ id, code: 'NOT_ELIGIBLE', message: 'The session is grouped and not archived.' })
        continue
      }
    }
    try {
      const deleted = await registry.deleteSession(id)
      for (const gone of deleted ?? []) covered.add(text(gone))
      covered.add(id)
    } catch (error) {
      failures.push({
        id,
        code: typeof error?.code === 'string' && error.code.length > 0 ? error.code : error?.name ?? 'DELETE_FAILED',
        message: errorMessage(error),
      })
    }
  }
  const deletedRootIds = uniqueRequested.filter(id => covered.has(id))
  const finalFailures = failures.filter(failure => !covered.has(failure.id))
  let remainingArchivedCount = 0
  for (const id of currentArchived) {
    if (!covered.has(id)) remainingArchivedCount += 1
  }
  return {
    ok: finalFailures.length === 0,
    requestedCount: uniqueRequested.length,
    deletedRootIds,
    deletedIds: [...covered],
    deletedCount: deletedRootIds.length,
    affectedCount: covered.size,
    remainingArchivedCount,
    failures: finalFailures,
  }
}

/**
 * Remove archive records that no longer have a stored session. Such records
 * cannot go through `deleteSession()` because there is no session to delete,
 * but `unarchiveSession()` accepts them and drops the stale archive id. Only
 * ids that are currently archived and absent from session persistence and the
 * live session store are touched; real sessions are never unarchived here.
 * @param {{ registry: any, persistence: any, sessions?: any }} services
 */
export async function forgetMissingArchivedSessions({ registry, persistence, sessions }) {
  const archivedIds = [...new Set(Array.from(registry.archivedSessionIds ?? [], text))]
  let liveIds
  try {
    liveIds = readLiveSessions(sessions).ids
  } catch {
    // A live-session listing failure must not make us unarchive a live session.
    return {
      ok: false,
      code: 'LIVE_LIST_FAILED',
      removedIds: [],
      removedCount: 0,
      failures: [],
    }
  }
  const removedIds = []
  const failures = []
  for (const id of archivedIds) {
    if (liveIds.has(id)) continue
    let exists
    try {
      exists = (await persistence.stat(id)) !== undefined
    } catch (error) {
      failures.push({
        id,
        code: typeof error?.code === 'string' && error.code.length > 0 ? error.code : error?.name ?? 'STAT_FAILED',
        message: errorMessage(error),
      })
      continue
    }
    if (exists) continue
    try {
      await registry.unarchiveSession(id)
      removedIds.push(id)
    } catch (error) {
      failures.push({
        id,
        code: typeof error?.code === 'string' && error.code.length > 0 ? error.code : error?.name ?? 'UNARCHIVE_FAILED',
        message: errorMessage(error),
      })
    }
  }
  return {
    ok: failures.length === 0,
    removedIds,
    removedCount: removedIds.length,
    failures,
  }
}
