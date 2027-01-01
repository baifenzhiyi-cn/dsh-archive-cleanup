import {
  CLEAR_STALE_PATH,
  DELETE_PATH,
  FORGET_PATH,
  LIST_PATH,
  buildListModel,
  clearStaleSessionSummaries,
  deleteEligibleSessions,
  deleteProjectionCacheEntries,
  forgetMissingArchivedSessions,
  normalizeDeleteIds,
} from './lib/host.js'

export const inject = ['workspaceRegistry', 'sessionPersistence', 'sessionQuery', 'sessions', 'sessionProjectionCache', 'connection']

const NO_STORE = { 'cache-control': 'no-store' }

function respond(value, status = 200) {
  return Response.json(value, { status, headers: NO_STORE })
}

function failureMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function announceRemoval(ctx, ids) {
  for (const id of ids ?? []) {
    try {
      ctx.emit('api-session/removed', id)
    } catch {
      // 客户端通知只是尽力而为；投影缓存行在这里已经删除。
    }
  }
}

/**
 * 「会话清理」的 Host 半边。在 Connection 已鉴权的 `/api` 通道下注册仅限
 * 所有者调用的 Fetch 路由：只读列表、仅允许删除已归档会话和未分组根会话的
 * 删除操作，以及清理失效归档记录和失效客户端会话摘要的接口。
 */
export function apply(ctx) {
  const services = {
    registry: ctx.workspaceRegistry,
    persistence: ctx.sessionPersistence,
    sessionQuery: ctx.sessionQuery,
    sessions: ctx.sessions,
    cache: ctx.sessionProjectionCache,
  }

  ctx.effect(() => ctx.connection.fetch.register({
    path: LIST_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      try {
        return respond(await buildListModel({ ...services, signal: request.signal }))
      } catch (error) {
        return respond({ ok: false, code: 'LIST_FAILED', message: failureMessage(error) }, 500)
      }
    },
  }), 'archive-cleanup: 列表路由')

  ctx.effect(() => ctx.connection.fetch.register({
    path: DELETE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let payload
      try {
        payload = await request.json()
      } catch {
        return respond({ ok: false, code: 'INVALID_BODY', message: '请求体必须是有效的 JSON。' }, 400)
      }
      const normalized = normalizeDeleteIds(payload?.ids)
      if (!normalized.ok) {
        return respond({ ok: false, code: 'INVALID_IDS', message: normalized.error }, 400)
      }
      try {
        const result = await deleteEligibleSessions(services, normalized.ids)
        if (Array.isArray(result.deletedIds) && result.deletedIds.length > 0) {
          const pruned = await deleteProjectionCacheEntries(services.cache, result.deletedIds)
          announceRemoval(ctx, result.deletedIds)
          if (!pruned.ok) result.cacheCleanup = { ok: false, code: pruned.code }
        }
        return respond(result, result.code === 'UNSUPPORTED' ? 409 : 200)
      } catch (error) {
        return respond({ ok: false, code: 'DELETE_FAILED', message: failureMessage(error) }, 500)
      }
    },
  }), 'archive-cleanup: 删除路由')

  ctx.effect(() => ctx.connection.fetch.register({
    path: FORGET_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async () => {
      try {
        const result = await forgetMissingArchivedSessions(services)
        if (Array.isArray(result.removedIds) && result.removedIds.length > 0) {
          const pruned = await deleteProjectionCacheEntries(services.cache, result.removedIds)
          announceRemoval(ctx, result.removedIds)
          if (!pruned.ok) result.cacheCleanup = { ok: false, code: pruned.code }
        }
        return respond(result)
      } catch (error) {
        return respond({ ok: false, code: 'FORGET_FAILED', message: failureMessage(error) }, 500)
      }
    },
  }), 'archive-cleanup: 清理失效归档记录路由')

  ctx.effect(() => ctx.connection.fetch.register({
    path: CLEAR_STALE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async () => {
      try {
        const result = await clearStaleSessionSummaries(services)
        if (result.ok && Array.isArray(result.removedIds) && result.removedIds.length > 0) {
          announceRemoval(ctx, result.removedIds)
        }
        return respond(result)
      } catch (error) {
        return respond({ ok: false, code: 'CLEAR_STALE_FAILED', message: failureMessage(error) }, 500)
      }
    },
  }), 'archive-cleanup: 清理失效会话缓存路由')
}
