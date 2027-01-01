/**
 * 「会话清理」的 Host 端操作，供列表路由和删除路由共用。
 * 清理范围是已归档根会话，以及未分组根会话（没有被任何工作区登记的根会话）。
 * 已分组且未归档的会话，以及所有子会话，都不在清理范围内。
 *
 * 这里唯一的破坏性操作是官方接口 `workspaceRegistry.deleteSession()`。
 * 它会停止仍在运行的持有者，删除已存储的历史（包括子智能体和侧边对话后代），
 * 并清理所有注册表引用。本模块从不直接操作会话文件。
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
 * 严格读取实时会话存储。存储缺失或返回值不是数组时，应视为“占用状态未知”，
 * 绝不能当作“没有正在运行的会话”：本函数抛出异常时，调用方不得声称没有
 * 会话正在运行。
 * @param {any} sessions
 * @returns {{ ids: Set<string>, headers: any[] }}
 */
function readLiveSessions(sessions) {
  if (typeof sessions?.list !== 'function') throw new Error('实时会话存储不可用。')
  const listed = sessions.list()
  if (!Array.isArray(listed)) throw new Error('实时会话存储没有返回会话列表。')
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
  if (!Array.isArray(listed)) throw new Error('工作区注册表没有返回工作区列表。')
  return listed
}

function workspaceSessionIds(workspace) {
  if (!Array.isArray(workspace?.sessionIds)) {
    throw new Error('某个工作区记录缺少会话列表。')
  }
  return workspace.sessionIds
}

async function readSessionSnapshot(persistence, id) {
  if (typeof persistence?.stat !== 'function') {
    throw new Error('会话存储无法确认会话是否存在。')
  }
  return persistence.stat(id)
}

function projectionCacheTable(cache) {
  try {
    const table = cache?.requireTable?.()
    if (table && typeof table.keys === 'function' && typeof table.get === 'function') return table
  } catch {
    // 缺少投影缓存接口只会禁用失效摘要清理。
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
 * 只删除那些会话 ID 已不存在所对应的派生投影缓存条目。
 * 这里永远不会删除历史记录或会话数据。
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
 * 失效会话摘要是指：某个会话 ID 既不在会话存储中，也不在实时会话、归档记录
 * 或任何工作区中，但它的投影缓存条目仍然存在。冷删除之后，这类条目可能继续
 * 留在客户端已加载的侧栏里；清理派生缓存并发出移除通知，就能去掉这些幽灵行，
 * 而不会触碰真实会话数据。
 * @param {{ cache: any, registry: any, persistence: any, sessions: any }} services
 */
export async function clearStaleSessionSummaries({ cache, registry, persistence, sessions }) {
  const table = projectionCacheTable(cache)
  if (table === undefined) {
    return { ok: false, code: 'CACHE_UNAVAILABLE', message: '会话投影缓存不可用。', removedIds: [], removedCount: 0 }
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
  // 在删除派生缓存之前再次读取实时会话存储，避免把检查期间重新变为运行中的
  // 会话误判为幽灵记录。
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
 * 校验客户端提交的待删除 ID 列表。删除已归档会话是破坏性操作，因此在查询
 * 注册表之前，先在边界处检查参数结构。
 * @param {unknown} input
 * @returns {{ ok: true, ids: string[] } | { ok: false, error: string }}
 */
export function normalizeDeleteIds(input) {
  if (!Array.isArray(input)) return { ok: false, error: 'ids 必须是数组。' }
  if (input.length === 0) return { ok: false, error: 'ids 不能为空。' }
  const ids = []
  const seen = new Set()
  for (const raw of input) {
    if (typeof raw !== 'string') return { ok: false, error: '每个 id 都必须是字符串。' }
    const id = raw.trim()
    if (id.length === 0 || id.length > 200) return { ok: false, error: '每个 id 的长度必须在 1 到 200 个字符之间。' }
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length > MAX_DELETE_IDS) {
      return { ok: false, error: `一次最多只能删除 ${MAX_DELETE_IDS} 个不同会话。` }
    }
  }
  return { ok: true, ids }
}

/**
 * 构建官方删除集合所遵循的子会话索引。
 * 故意排除 fork 和 rewind 产生的子会话：只有 `origin: subagent | side`
 * 的子会话会随其创建者一起删除。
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
 * 统计删除某个根会话时，会一并删除的子智能体和侧边对话后代数量。
 * 故意排除 fork 和 rewind 产生的子会话：官方删除集合只跟随
 * `origin: subagent | side` 的子会话。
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
 * 构建设置页所需的读取模型。列出已归档根会话和未分组根会话；排除已分组且
 * 未归档的会话，以及所有子智能体/侧边对话子会话（无论是否归档），因为它们
 * 只能通过父会话删除。每一项都会汇总官方 API 将删除的整个删除集合（包括
 * 只存在于实时会话中的后代），并标记其大小、事件数和后代数量是否完整。
 * 只要根会话或任意后代仍被当前 DSH 进程持有，该行就标记为占用中；实时会话
 * 存储不可读时，将 liveStatusKnown 设为 false，并禁用删除控件。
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
    // 即使无法读取实时会话注册表，归档列表仍然有用；这种情况下不能
    // 声称没有会话正在运行。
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
    // 子会话永远不会成为清理根项，即使它们已归档也一样。它们只能随父会话
    // 删除，这样可避免已归档的子智能体变成无法删除的独立行。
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
        // 标题只是可选装饰：读取失败不应隐藏待清理项，也不应阻塞页面。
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
 * 通过官方注册表永久删除已归档会话和未分组根会话。已分组且未归档的会话、
 * 子智能体/侧边对话子会话，以及已经不存在会话 ID，即使调用方直接传入也会被拒绝。
 * @param {{ registry: any, persistence: any, sessions?: any }} services
 * @param {readonly string[]} requestedIds
 */
export async function deleteEligibleSessions({ registry, persistence, sessions }, requestedIds) {
  if (!capabilityDelete(persistence)) {
    return {
      ok: false,
      code: 'UNSUPPORTED',
      message: '当前会话存储不支持永久删除。',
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
    // 下方仍会使用持久化的头部信息来校验大多数请求。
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
        message: '会话不存在，或无法读取其头部信息。',
      })
      continue
    }
    if (isChildHeader(header)) {
      failures.push({
        id,
        code: 'NOT_ELIGIBLE',
        message: '子智能体或侧边对话会话只能随其创建者一起删除。',
      })
      continue
    }
    if (!currentArchived.has(id)) {
      if (groupedIds === undefined) {
        failures.push({
          id,
          code: 'ELIGIBILITY_FAILED',
          message: `无法确认该会话是否已分组：${errorMessage(groupedLookupError)}`,
        })
        continue
      }
      if (groupedIds.has(id)) {
        failures.push({ id, code: 'NOT_ELIGIBLE', message: '该会话已分组且未归档。' })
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
 * 清理已经没有对应会话存储的归档记录。这类记录无法走 `deleteSession()`，
 * 因为没有会话可删；但 `unarchiveSession()` 可以接受它们并丢弃失效的归档 ID。
 * 这里只处理当前处于归档状态、且在会话持久化存储和实时会话存储中都不存在的
 * ID；真实会话永远不会被这里取消归档。
 * @param {{ registry: any, persistence: any, sessions?: any }} services
 */
export async function forgetMissingArchivedSessions({ registry, persistence, sessions }) {
  const archivedIds = [...new Set(Array.from(registry.archivedSessionIds ?? [], text))]
  let liveIds
  try {
    liveIds = readLiveSessions(sessions).ids
  } catch {
    // 实时会话列表读取失败时，绝不能因此把仍在运行的会话取消归档。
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
