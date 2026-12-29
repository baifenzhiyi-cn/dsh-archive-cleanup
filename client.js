window.__ModuleLoader__.load({
  id: 'dsh-archive-cleanup',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    const NS = 'dsh-archive-cleanup'
    const LIST_PATH = '/api/archive-cleanup.list'
    const DELETE_PATH = '/api/archive-cleanup.delete'
    const FORGET_PATH = '/api/archive-cleanup.forget'
    const CLEAR_STALE_PATH = '/api/archive-cleanup.clear-stale'
    const EMPTY_ITEMS = []
    const DELETE_BATCH_SIZE = 200

    const zh = {
      nav: '会话清理',
      title: '会话清理',
      intro: '查看并永久删除已归档会话和未分组的会话，释放磁盘空间。已分组且未归档的会话不会显示；删除不可恢复。',
      refresh: '刷新',
      refreshing: '刷新中…',
      loading: '正在读取可清理会话…',
      loadFailed: '读取可清理会话失败',
      refreshFailed: '刷新列表失败，当前显示的可能是旧数据。',
      retry: '重试',
      summary: '共 {n} 个可清理会话',
      showing: '当前显示 {n} 个',
      sizeApprox: '预计可释放约 {size}',
      sizePartial: '已知可释放约 {size}（部分大小未知）',
      sizeRow: '合计占用约 {size}',
      sizeRowPartial: '已知合计占用约 {size}（部分大小未知）',
      searchPlaceholder: '搜索标题、路径或会话 ID',
      searchLabel: '搜索可清理会话',
      scopeLabel: '显示范围',
      scopeAll: '全部（{n}）',
      scopeArchived: '已归档（{n}）',
      scopeUngrouped: '未分组（{n}）',
      scopeAllTitle: '去重后的全部可清理会话',
      scopeArchivedTitle: '所有已归档会话，包括没有工作区的会话',
      scopeUngroupedTitle: '所有未分组会话，包括已归档的未分组会话',
      scopeArchivedName: '已归档',
      scopeUngroupedName: '未分组',
      sortLabel: '排序方式',
      sortNewest: '最新创建',
      sortOldest: '最早创建',
      sortLargest: '占用最大',
      selectAll: '全选可删除项',
      selected: '已选择 {n} 个',
      selectedRelated: '连带 {n} 个子会话',
      selectedReclaim: '预计释放约 {size}',
      selectedReclaimPartial: '已知可释放约 {size}',
      hiddenSelectedNote: '其中 {hidden} 个不在当前结果中',
      clearSelection: '清空选择',
      deleteSelected: '永久删除已选（{n}）',
      deleteOne: '删除',
      deleteOneAria: '永久删除会话 {title}',
      deleteOneLiveAria: '会话 {title} 正在被当前进程占用，重启 DSH 后才能删除',
      deleteOneUnknownAria: '会话 {title} 的占用状态未知，请刷新后再试',
      selectRow: '选择会话 {title}',
      selectRowLive: '会话 {title} 正在被当前进程占用，重启 DSH 后才能删除',
      selectRowUnknown: '会话 {title} 的占用状态未知，请刷新后再试',
      untitled: '未命名会话',
      noWorkspace: '未归属工作区',
      tagArchived: '已归档',
      tagUngrouped: '未分组',
      created: '创建于 {date}',
      events: '事件：{n}',
      eventsPartial: '事件：{n}+',
      descendants: '子智能体/侧边对话 {n} 个',
      descendantsShort: '含 {n} 个子会话',
      liveTag: '当前进程占用',
      liveTagTitle: '该会话或其子会话仍被当前 DSH 进程持有，需要重启 DSH 后才能删除',
      liveNote: '有 {n} 个可清理会话仍被当前 DSH 进程占用（包括子会话），已暂时禁用删除。请完全退出 DeepSeek Harness（包括托盘或后台进程），不要重新打开这些会话，再回到这里删除。',
      liveUnknownNote: '无法读取当前进程的会话占用状态，已暂时禁用删除。请刷新页面；若仍无法恢复，请完全退出并重新启动 DeepSeek Harness。',
      liveUnknownTitle: '占用状态未知，请刷新后再试',
      confirmLiveNote: '其中 {n} 个会话仍被当前 DSH 进程占用；现在删除会失败。请先完全退出并重新打开 DeepSeek Harness，再回来删除。',
      missingNote: '另有 {n} 条归档记录对应的会话文件已不存在，可清理这些失效记录。',
      missingOnlyTitle: '没有可删除的会话',
      missingOnlyDesc: '有 {n} 条归档记录对应的会话文件已不存在，可清理这些失效记录。',
      forgetMissing: '清理失效归档记录（{n}）',
      forgetting: '正在清理…',
      forgetSummary: '已清理 {n} 条失效归档记录',
      forgetFailed: '清理失效归档记录失败',
      staleCacheNote: '检测到 {n} 条失效的未分组会话缓存记录：对应会话文件已不存在，但侧栏可能仍显示这些旧对话。清理只会移除失效摘要和缓存元数据，不会删除任何会话数据。',
      clearStale: '清理失效会话缓存（{n}）',
      clearingStale: '正在清理缓存…',
      clearStaleSummary: '已清理 {n} 条失效会话缓存',
      clearStaleHint: '侧栏通常会自动更新；如果仍显示旧对话，刷新页面即可。',
      clearStaleFailed: '清理失效会话缓存失败',
      updatedAt: '更新于 {time}',
      noDeleteSupport: '当前会话存储不支持永久删除，只能查看列表。',
      emptyTitle: '没有可清理的会话',
      emptyDesc: '已归档会话和未分组的会话会出现在这里；已分组且未归档的会话不会显示。可以先在侧栏会话菜单里归档会话，再回来批量清理。',
      overlapHint: '已归档与未分组可以重叠：有 {n} 个会话同时属于两者，「全部」中只显示一次。',
      noResultsTitle: '没有匹配的会话',
      noResultsDesc: '换个关键词试试；如果同时在按范围查看，也可以切换范围。',
      clearSearch: '清除搜索',
      clearSearchAndScope: '清除搜索与范围',
      scopeEmptyTitle: '「{scope}」范围内没有会话',
      scopeEmptyDesc: '切换到「全部」或另一个范围查看其他会话。',
      viewAllScopes: '查看全部范围',
      confirmTitleOne: '永久删除这个会话？',
      confirmTitleMany: '确认永久删除这 {n} 个会话？',
      confirmWarning: '删除后会移除所选会话的完整历史，以及它们的子智能体或侧边对话会话。此操作无法恢复。',
      confirmImpactRoots: '永久删除 {n} 个会话',
      confirmImpactChildren: '连带删除 {n} 个子会话',
      confirmImpactSize: '预计释放约 {size}',
      confirmImpactSizePartial: '已知可释放约 {size}',
      confirmHiddenNote: '其中 {hidden} 个不在当前结果中，但仍会被永久删除。',
      confirmListLabelCount: '待删除的会话，共 {n} 个',
      notInView: '不在当前结果中',
      confirmCheck: '我确认永久删除所选会话及其子会话，且知道无法恢复',
      confirmCancel: '取消',
      confirmDelete: '永久删除',
      deletingProgress: '正在永久删除… {done}/{total}',
      deletedSummaryOne: '已永久删除 1 个会话',
      deletedSummaryMany: '已永久删除 {n} 个会话',
      deletedChildren: '同时移除 {n} 个子智能体或侧边对话会话',
      deletedReclaim: '预计释放约 {size}',
      deletedReclaimPartial: '已知释放约 {size}',
      deletedWithFailures: '已删除 {ok} 个，{fail} 个失败',
      failureLine: '{name}：{message}',
      errorUnknown: '操作失败，请重试。',
      errorInvalidIds: '请求包含无效的会话 ID，请刷新后重试。',
      errorNotEligible: '会话不在可清理范围内，可能已分组或已被删除。',
      errorActive: '会话仍在运行，无法删除。',
      errorSubagent: '子智能体或侧边对话会话只能随其创建者一起删除。',
      errorUnsupported: '当前会话存储不支持删除。',
      errorUnknownSession: '会话不存在或已被删除。',
      errorTimeout: '会话未及时停止，请稍后重试。',
      errorOwned: '该会话或其子会话仍被当前 DSH 进程占用，无法立即删除。请完全退出 DeepSeek Harness（包括托盘或后台进程），再回到这里删除。',
      errorFailed: '删除会话存储失败。',
      sizeUnknown: '大小未知',
    }

    const en = {
      nav: 'Session cleanup',
      title: 'Session cleanup',
      intro: 'Review and permanently delete archived sessions and ungrouped sessions to free disk space. Grouped, unarchived sessions are not listed. Deletion is permanent.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      loading: 'Loading cleanable sessions…',
      loadFailed: 'Could not load cleanable sessions',
      refreshFailed: 'Refreshing the list failed; the data shown may be stale.',
      retry: 'Retry',
      summary: '{n} cleanable sessions',
      showing: 'Showing {n}',
      sizeApprox: 'About {size} reclaimable',
      sizePartial: 'About {size} known reclaimable (some sizes unavailable)',
      sizeRow: 'About {size} total',
      sizeRowPartial: 'About {size} known total (some sizes unavailable)',
      searchPlaceholder: 'Search title, path, or session ID',
      searchLabel: 'Search cleanable sessions',
      scopeLabel: 'Show',
      scopeAll: 'All ({n})',
      scopeArchived: 'Archived ({n})',
      scopeUngrouped: 'Ungrouped ({n})',
      scopeAllTitle: 'All cleanable sessions, deduplicated',
      scopeArchivedTitle: 'All archived sessions, including sessions with no workspace',
      scopeUngroupedTitle: 'All ungrouped sessions, including archived ones',
      scopeArchivedName: 'Archived',
      scopeUngroupedName: 'Ungrouped',
      sortLabel: 'Sort by',
      sortNewest: 'Newest first',
      sortOldest: 'Oldest first',
      sortLargest: 'Largest first',
      selectAll: 'Select all deletable',
      selected: '{n} selected',
      selectedRelated: '{n} related sessions included',
      selectedReclaim: 'About {size} to be freed',
      selectedReclaimPartial: 'About {size} known to be freed',
      hiddenSelectedNote: '{hidden} outside the current result',
      clearSelection: 'Clear selection',
      deleteSelected: 'Delete selected ({n})',
      deleteOne: 'Delete',
      deleteOneAria: 'Permanently delete session {title}',
      deleteOneLiveAria: 'Session {title} is in use by DSH; restart DSH before deleting it',
      deleteOneUnknownAria: 'Usage status for session {title} is unknown; refresh and try again',
      selectRow: 'Select session {title}',
      selectRowLive: 'Session {title} is in use by DSH; restart DSH before deleting it',
      selectRowUnknown: 'Usage status for session {title} is unknown; refresh and try again',
      untitled: 'Untitled session',
      noWorkspace: 'No workspace',
      tagArchived: 'Archived',
      tagUngrouped: 'Ungrouped',
      created: 'Created {date}',
      events: 'Events: {n}',
      eventsPartial: 'Events: {n}+',
      descendants: 'Subagents/side chats: {n}',
      descendantsShort: 'Includes {n} related',
      liveTag: 'In use by DSH',
      liveTagTitle: 'This session or one of its related sessions is still held by the running DSH process; restart DSH before deleting it',
      liveNote: 'Deletion is temporarily disabled for {n} cleanable sessions still in use by this DSH process (including related sessions). Fully quit DeepSeek Harness (including any tray or background process), do not reopen these sessions, then return here.',
      liveUnknownNote: 'Could not read which sessions are in use by this DSH process, so deletion is temporarily disabled. Refresh the page; if this persists, fully quit and reopen DeepSeek Harness.',
      liveUnknownTitle: 'Usage status is unknown. Refresh and try again.',
      confirmLiveNote: '{n} selected session(s) are still held by the running DSH process; deleting now will fail. Fully quit and reopen DeepSeek Harness, then return and delete them.',
      missingNote: 'Archived records whose stored session is missing: {n}. You can remove these stale records.',
      missingOnlyTitle: 'No sessions can be deleted',
      missingOnlyDesc: '{n} archived records have no stored session file. You can remove these stale records.',
      forgetMissing: 'Remove stale records ({n})',
      forgetting: 'Removing…',
      forgetSummary: 'Removed {n} stale archived records',
      forgetFailed: 'Could not remove stale archived records',
      staleCacheNote: '{n} stale ungrouped session summaries are still cached. Their session files no longer exist, but the sidebar may still show these old conversations. Clearing removes only the stale summaries and cached metadata; it deletes no session data.',
      clearStale: 'Clear stale summaries ({n})',
      clearingStale: 'Clearing cache…',
      clearStaleSummary: 'Cleared {n} stale session summaries',
      clearStaleHint: 'The sidebar normally updates automatically; refresh the page if old conversations remain.',
      clearStaleFailed: 'Could not clear stale session summaries',
      updatedAt: 'Updated {time}',
      noDeleteSupport: 'The current session store does not support permanent deletion; the list is read-only.',
      emptyTitle: 'No sessions to clean up',
      emptyDesc: 'Archived sessions and ungrouped sessions appear here; grouped, unarchived sessions are not shown. Archive a session from its sidebar menu to clean it up here.',
      overlapHint: 'Archived and Ungrouped can overlap: {n} sessions belong to both and appear once under All.',
      noResultsTitle: 'No sessions match',
      noResultsDesc: 'Try another search; if a scope is active, you can also switch scope.',
      clearSearch: 'Clear search',
      clearSearchAndScope: 'Clear search and scope',
      scopeEmptyTitle: 'No sessions in {scope}',
      scopeEmptyDesc: 'Switch to All or another scope to see other sessions.',
      viewAllScopes: 'View all scopes',
      confirmTitleOne: 'Permanently delete this session?',
      confirmTitleMany: 'Permanently delete these {n} sessions?',
      confirmWarning: "This removes the selected sessions' full history together with their subagent and side-chat sessions. It cannot be undone.",
      confirmImpactRoots: 'Permanently delete {n} sessions',
      confirmImpactChildren: 'Also delete {n} related sessions',
      confirmImpactSize: 'About {size} to be freed',
      confirmImpactSizePartial: 'About {size} known to be freed',
      confirmHiddenNote: '{hidden} selected sessions are outside the current result but will still be permanently deleted.',
      confirmListLabelCount: 'Sessions to delete ({n})',
      notInView: 'Outside current result',
      confirmCheck: 'I understand this permanently deletes the selected sessions and their related sessions, and cannot be undone',
      confirmCancel: 'Cancel',
      confirmDelete: 'Delete permanently',
      deletingProgress: 'Deleting… {done}/{total}',
      deletedSummaryOne: 'Permanently deleted 1 session',
      deletedSummaryMany: 'Permanently deleted {n} sessions',
      deletedChildren: 'Related sessions also removed: {n}',
      deletedReclaim: 'About {size} freed',
      deletedReclaimPartial: 'About {size} known freed',
      deletedWithFailures: 'Deleted {ok}; {fail} failed',
      failureLine: '{name}: {message}',
      errorUnknown: 'Something went wrong. Try again.',
      errorInvalidIds: 'The request contained invalid session IDs. Refresh and try again.',
      errorNotEligible: 'The session is outside the cleanup scope; it may have been grouped or already deleted.',
      errorActive: 'The session is still active and cannot be deleted.',
      errorSubagent: 'A subagent or side-chat session can only be deleted together with its creator.',
      errorUnsupported: 'The session store does not support deletion.',
      errorUnknownSession: 'The session does not exist or was already deleted.',
      errorTimeout: 'The session did not stop in time. Try again later.',
      errorOwned: 'This session or one of its related sessions is still held by the running DSH process and cannot be deleted yet. Fully quit DeepSeek Harness (including any tray or background process), then return here and delete it.',
      errorFailed: 'The session store failed to delete it.',
      sizeUnknown: 'Size unknown',
    }

    const CSS = `
.dsh-ac {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  padding: 8px 0;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  line-height: 22px;
}
.dsh-ac-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.dsh-ac-title {
  margin: 0;
  font-size: 18px;
  line-height: 28px;
  font-weight: 500;
}
.dsh-ac-intro {
  margin: 4px 0 0;
  max-width: 580px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 12px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 12px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
  cursor: pointer;
  white-space: nowrap;
}
@media (hover: hover) {
  .dsh-ac-btn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
  }
}
.dsh-ac-btn:focus-visible,
.dsh-ac-select:focus-visible,
.dsh-ac-input:focus-visible,
.dsh-ac-check:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));
  outline-offset: 2px;
}
.dsh-ac-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.dsh-ac-btnDanger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 55%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
@media (hover: hover) {
  .dsh-ac-btnDanger:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover-danger, color-mix(in srgb, var(--dsw-alias-state-error-primary) 18%, transparent));
  }
}
.dsh-ac-btnSmall {
  min-height: 28px;
  padding: 3px 9px;
  font-size: 12px;
}
.dsh-ac-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-ac-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 4px 12px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-full, 999px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-ac-tab:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-ac-tab:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));
  outline-offset: 2px;
}
.dsh-ac-tab[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-ac-scopeArea {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dsh-ac-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-ac-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-bannerError {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dsh-ac-bannerSuccess {
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.dsh-ac-bannerWarn {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.dsh-ac-bannerIcon {
  flex: none;
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-ac-bannerError .dsh-ac-bannerIcon {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-ac-bannerSuccess .dsh-ac-bannerIcon {
  color: var(--dsw-alias-state-success-primary);
}
.dsh-ac-bannerWarn .dsh-ac-bannerIcon {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-ac-bannerBody {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dsh-ac-bannerTitle {
  font-weight: 500;
}
.dsh-ac-bannerList {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0 0 0 16px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-ac-bannerActions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}
.dsh-ac-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-ac-searchWrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 220px;
  min-width: 0;
}
.dsh-ac-searchIcon {
  position: absolute;
  left: 10px;
  color: var(--dsw-alias-label-secondary);
  pointer-events: none;
}
.dsh-ac-input {
  width: 100%;
  min-width: 0;
  height: 32px;
  box-sizing: border-box;
  padding: 5px 10px 5px 30px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
}
.dsh-ac-input::placeholder {
  color: var(--dsw-alias-label-secondary);
}
.dsh-ac-select {
  height: 32px;
  padding: 4px 26px 4px 10px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
}
.dsh-ac-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}
.dsh-ac-checkLabel {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
  user-select: none;
}
.dsh-ac-check {
  width: 15px;
  height: 15px;
  margin: 0;
  flex: none;
  accent-color: var(--dsw-alias-brand-primary);
  cursor: pointer;
}
.dsh-ac-check:disabled {
  cursor: default;
}
.dsh-ac-spacer {
  flex: 1;
}
.dsh-ac-srOnly {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.dsh-ac-card {
  overflow: hidden;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-xl, 20px);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));
}
.dsh-ac-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
}
.dsh-ac-row + .dsh-ac-row {
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
@media (hover: hover) {
  .dsh-ac-row:hover {
    background: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, transparent));
  }
}
.dsh-ac-rowCheck {
  margin-top: 3px;
}
.dsh-ac-rowMain {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dsh-ac-rowTitleLine {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-width: 0;
}
.dsh-ac-rowTitle {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.dsh-ac-tag {
  padding: 0 6px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
}
.dsh-ac-tagWarn {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-ac-rowMeta,
.dsh-ac-rowSub {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.dsh-ac-rowSub {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  min-width: 0;
}
.dsh-ac-rowId {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  opacity: 0.8;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-ac-rowAction {
  flex: none;
}
.dsh-ac-empty,
.dsh-ac-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 36px 16px;
  text-align: center;
}
.dsh-ac-empty {
  border: 0.5px dashed var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-xl, 20px);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-ac-emptyIcon {
  color: var(--dsw-alias-label-secondary);
  opacity: 0.75;
}
.dsh-ac-emptyTitle {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}
.dsh-ac-emptyDesc {
  max-width: 440px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-state {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-stateError {
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsh-ac-errorDetail {
  max-width: 100%;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.dsh-ac-spinner {
  flex: none;
  width: 16px;
  height: 16px;
  border: 2px solid var(--dsw-alias-border-l2);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: dshAcSpin 0.8s linear infinite;
}
.dsh-ac-confirm {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
}
.dsh-ac-confirmHead {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.dsh-ac-warnIcon {
  flex: none;
  margin-top: 2px;
  color: var(--dsw-alias-state-error-primary);
}
.dsh-ac-confirmTitle {
  margin: 0;
  font-size: 15px;
  line-height: 23px;
  font-weight: 500;
}
.dsh-ac-confirmText {
  margin: 4px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-confirmLive {
  margin: 6px 0 0;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-confirmImpact {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 8px 0 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-confirmImpact span:not(:first-child) {
  color: var(--dsw-alias-label-secondary);
}
.dsh-ac-confirmHidden {
  margin: 6px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-ac-confirmList {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0 0 0 18px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 19px;
}
.dsh-ac-confirmList li {
  overflow-wrap: anywhere;
}
.dsh-ac-confirmListScroll {
  max-height: 220px;
  padding-right: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.dsh-ac-confirmListScroll:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)));
  outline-offset: 2px;
  border-radius: 8px;
}
.dsh-ac-confirmItem {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 2px 0;
}
.dsh-ac-confirmItemTitle {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 19px;
}
.dsh-ac-confirmItemTitle .dsh-ac-tag {
  margin-left: 6px;
  vertical-align: 1px;
}
.dsh-ac-confirmItemMeta {
  color: var(--dsw-alias-label-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 16px;
}
.dsh-ac-confirmItemStats {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-ac-confirmActions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-ac-checkLine {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}
.dsh-ac-progress {
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-bg-base);
}
.dsh-ac-progress > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-state-error-primary);
  transition: width 0.2s ease;
}
@keyframes dshAcSpin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-ac-spinner { animation: none; }
}
@media (pointer: coarse) {
  .dsh-ac-input,
  .dsh-ac-select {
    font-size: 16px;
    height: 40px;
  }
  .dsh-ac-btn,
  .dsh-ac-tab {
    min-height: 40px;
  }
  .dsh-ac-check {
    width: 18px;
    height: 18px;
  }
}
@media (max-width: 560px) {
  .dsh-ac-toolbar { align-items: stretch; }
  .dsh-ac-toolbar .dsh-ac-select { width: 100%; }
  .dsh-ac-bar { align-items: flex-start; }
  .dsh-ac-bar .dsh-ac-spacer { display: none; }
  .dsh-ac-bar .dsh-ac-btnDanger { width: 100%; }
}
`

    function IconAlert({ size = 16, className = '' }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': true, className,
      },
      h('path', { d: 'M8 2.3 14.2 13H1.8L8 2.3Z', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round' }),
      h('path', { d: 'M8 6.1v3.3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      h('circle', { cx: 8, cy: 11.3, r: 0.75, fill: 'currentColor' }))
    }

    function IconCheck({ size = 16, className = '' }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': true, className,
      },
      h('circle', { cx: 8, cy: 8, r: 6.2, stroke: 'currentColor', strokeWidth: 1.3 }),
      h('path', { d: 'M5.2 8.2 7.1 10l3.7-4', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function IconRefresh({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M13.2 6.4A5.6 5.6 0 1 0 13.5 9.2M13.2 2.9v3.5H9.7',
          stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function IconSearch({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, className: 'dsh-ac-searchIcon' },
        h('circle', { cx: 7, cy: 7, r: 4.3, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { d: 'm10.2 10.2 3.1 3.1', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }))
    }

    function IconEmpty({ size = 44 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 48 48', fill: 'none', 'aria-hidden': true, className: 'dsh-ac-emptyIcon' },
        h('path', { d: 'M8.5 15.5h31v6.2h-31z', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' }),
        h('path', { d: 'M11.5 21.7h25v16.2a3 3 0 0 1-3 3h-19a3 3 0 0 1-3-3V21.7Z', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' }),
        h('path', { d: 'M19.5 27.2h9', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('path', { d: 'M24 35.2v-5.1M21.7 32.1l2.3 3.1 2.3-3.1', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.55 }))
    }

    function NavIcon({ size = 16 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M2.6 4.6h10.8M6 4.6V3.3c0-.35.28-.63.63-.63h2.74c.35 0 .63.28.63.63v1.3M4.1 4.6l.55 8.15c.04.55.5.98 1.05.98h4.6c.55 0 1.01-.43 1.05-.98l.55-8.15M6.6 7.1v3.85M9.4 7.1v3.85',
          stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes < 0) return '—'
      if (bytes < 1024) return `${bytes} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = bytes
      let unit = -1
      do {
        value /= 1024
        unit += 1
      } while (value >= 1024 && unit < units.length - 1)
      const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${value.toFixed(digits)} ${units[unit]}`
    }

    function formatDate(timestamp) {
      if (!Number.isFinite(timestamp)) return '—'
      const date = new Date(timestamp)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return date.toLocaleString(undefined, {
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
        })
      } catch {
        return date.toLocaleString()
      }
    }

    function formatTime(timestamp) {
      if (!Number.isFinite(timestamp)) return '—'
      const date = new Date(timestamp)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
      } catch {
        return date.toLocaleTimeString()
      }
    }

    function summarizeCleanupItems(items) {
      let childCount = 0
      let sizeBytes = 0
      let sizeKnown = false
      let sizeComplete = true
      for (const item of items) {
        childCount += Number.isFinite(item?.descendantCount) ? item.descendantCount : 0
        if (!Number.isFinite(item?.sizeBytes)) {
          sizeComplete = false
          continue
        }
        sizeKnown = true
        sizeBytes += item.sizeBytes
        if (item.sizeComplete === false) sizeComplete = false
      }
      return {
        count: items.length,
        childCount,
        sizeKnown,
        sizeBytes: sizeKnown ? sizeBytes : null,
        sizeComplete: sizeKnown && sizeComplete,
      }
    }

    function friendlyFailure(failure, tr) {
      switch (failure?.code) {
        case 'INVALID_IDS': return tr('errorInvalidIds')
        case 'NOT_ELIGIBLE':
        case 'NOT_ARCHIVED': return tr('errorNotEligible')
        case 'WorkspaceActiveSessionError': return tr('errorActive')
        case 'WorkspaceSessionDeleteOriginError': return tr('errorSubagent')
        case 'WorkspaceSessionDeleteUnsupportedError':
        case 'SESSION_DELETE_UNSUPPORTED':
        case 'UNSUPPORTED': return tr('errorUnsupported')
        case 'WorkspaceUnknownSessionError': return tr('errorUnknownSession')
        case 'WorkspaceSessionReleaseTimeoutError': return tr('errorTimeout')
        case 'SessionAlreadyOwnedError': return tr('errorOwned')
        case 'WorkspaceSessionDeleteFailedError': return tr('errorFailed')
        default: return failure?.message || tr('errorUnknown')
      }
    }

    function statusTags(item, tr) {
      const tags = []
      if (item.archived) {
        tags.push(h('span', { key: 'archived', className: 'dsh-ac-tag' }, tr('tagArchived')))
      }
      if (item.ungrouped) {
        tags.push(h('span', { key: 'ungrouped', className: 'dsh-ac-tag' }, tr('tagUngrouped')))
      }
      if (item.live) {
        tags.push(h('span', {
          key: 'live',
          className: 'dsh-ac-tag dsh-ac-tagWarn',
          title: tr('liveTagTitle'),
        }, tr('liveTag')))
      }
      return tags
    }

    function ArchiveCleanupSection(props) {
      const tr = typeof props.tr === 'function' ? props.tr : key => key
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [refreshing, setRefreshing] = useState(false)
      const [loadError, setLoadError] = useState(null)
      const [query, setQuery] = useState('')
      const [scope, setScope] = useState('all')
      const [sort, setSort] = useState('newest')
      const [selected, setSelected] = useState(() => new Set())
      const [confirm, setConfirm] = useState(null)
      const [confirmChecked, setConfirmChecked] = useState(false)
      const [deleting, setDeleting] = useState(false)
      const [forgetting, setForgetting] = useState(false)
      const [clearingStale, setClearingStale] = useState(false)
      const [progress, setProgress] = useState(null)
      const [notice, setNotice] = useState(null)
      const [refreshError, setRefreshError] = useState(null)
      const mountedRef = useRef(false)
      const dataRef = useRef(null)
      const selectAllRef = useRef(null)
      const confirmCheckRef = useRef(null)
      const refreshRef = useRef(null)
      const returnFocusRef = useRef(null)
      const loadSeqRef = useRef(0)
      const lastLoadedAtRef = useRef(0)
      const titleId = useId()
      const confirmTitleId = useId()
      const confirmDescId = useId()

      const load = useCallback(async (silent) => {
        const seq = ++loadSeqRef.current
        if (silent) setRefreshing(true)
        else {
          setLoading(true)
          setNotice(null)
        }
        setLoadError(null)
        setRefreshError(null)
        try {
          const response = await fetch(LIST_PATH, {
            method: 'GET',
            headers: { accept: 'application/json' },
            cache: 'no-store',
          })
          const body = await response.json().catch(() => null)
          if (!mountedRef.current || seq !== loadSeqRef.current) return
          if (!response.ok || !body || body.ok !== true) {
            throw new Error((body && body.message) || `HTTP ${response.status}`)
          }
          lastLoadedAtRef.current = Date.now()
          setData(body)
          setSelected(previous => {
            const valid = new Set(body.liveStatusKnown === false
              ? []
              : (body.items || []).filter(item => !item.live).map(item => item.id))
            if (body.canDelete === false) return previous.size === 0 ? previous : new Set()
            let changed = false
            const next = new Set()
            for (const id of previous) {
              if (valid.has(id)) next.add(id)
              else changed = true
            }
            return changed ? next : previous
          })
        } catch (error) {
          if (!mountedRef.current || seq !== loadSeqRef.current) return
          const message = error instanceof Error ? error.message : String(error)
          if (silent) setRefreshError(message)
          else setLoadError(message)
        } finally {
          if (mountedRef.current && seq === loadSeqRef.current) {
            setLoading(false)
            setRefreshing(false)
          }
        }
      }, [])

      useEffect(() => {
        dataRef.current = data
      }, [data])

      useEffect(() => {
        mountedRef.current = true
        load(false)
        return () => {
          mountedRef.current = false
        }
      }, [load])

      useEffect(() => {
        const refreshIfStale = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          if (confirm || deleting || forgetting || clearingStale || loading || refreshing) return
          if (Date.now() - lastLoadedAtRef.current < 15000) return
          lastLoadedAtRef.current = Date.now()
          void load(true)
        }
        window.addEventListener('focus', refreshIfStale)
        document.addEventListener('visibilitychange', refreshIfStale)
        return () => {
          window.removeEventListener('focus', refreshIfStale)
          document.removeEventListener('visibilitychange', refreshIfStale)
        }
      }, [clearingStale, confirm, deleting, forgetting, load, loading, refreshing])

      const items = data && Array.isArray(data.items) ? data.items : EMPTY_ITEMS
      const byId = useMemo(() => new Map(items.map(item => [item.id, item])), [items])
      const liveKnown = data ? data.liveStatusKnown !== false : true
      const eligibleCount = Number.isFinite(data?.eligibleCount) ? data.eligibleCount : items.length
      const archivedCount = Number.isFinite(data?.archivedCount)
        ? data.archivedCount
        : items.filter(item => item.archived).length
      const ungroupedCount = Number.isFinite(data?.ungroupedCount)
        ? data.ungroupedCount
        : items.filter(item => item.ungrouped).length
      const bothCount = items.filter(item => item.archived && item.ungrouped).length
      const visible = useMemo(() => {
        const needle = query.trim().toLowerCase()
        const scoped = scope === 'all'
          ? items
          : items.filter(item => scope === 'archived' ? item.archived : item.ungrouped)
        const filtered = needle.length === 0
          ? scoped
          : scoped.filter((item) => {
            const hasWorkspace = Boolean(item.workspaceTitle || item.workspacePath || item.cwd)
            const haystack = [
              item.title || tr('untitled'),
              item.workspaceTitle,
              item.workspacePath,
              item.cwd,
              hasWorkspace ? '' : tr('noWorkspace'),
              item.id,
            ].filter(value => typeof value === 'string' && value.length > 0).join('\n').toLowerCase()
            return haystack.includes(needle)
          })
        const sorted = [...filtered]
        const byDate = (a, b) => {
          if (a.createdAt === null && b.createdAt === null) return 0
          if (a.createdAt === null) return 1
          if (b.createdAt === null) return -1
          return a.createdAt - b.createdAt
        }
        if (sort === 'oldest') sorted.sort(byDate)
        else if (sort === 'largest') sorted.sort((a, b) => (b.sizeBytes ?? -1) - (a.sizeBytes ?? -1))
        else sorted.sort((a, b) => byDate(b, a))
        return sorted
      }, [items, query, scope, sort, tr])

      const visibleIdSet = useMemo(() => new Set(visible.map(item => item.id)), [visible])
      const selectedVisibleCount = visible.reduce((count, item) => count + (selected.has(item.id) ? 1 : 0), 0)
      const selectedItems = items.filter(item => selected.has(item.id))
      const selectedSummary = summarizeCleanupItems(selectedItems)
      const selectableVisible = visible.filter(item => liveKnown && !item.live)
      const selectedSelectableCount = selectableVisible.reduce((count, item) => count + (selected.has(item.id) ? 1 : 0), 0)
      const allVisibleSelected = selectableVisible.length > 0 && selectedSelectableCount === selectableVisible.length

      useEffect(() => {
        const node = selectAllRef.current
        if (node) {
          node.indeterminate = selectableVisible.length > 0
            && selectedSelectableCount > 0
            && !allVisibleSelected
        }
      }, [selectableVisible.length, selectedSelectableCount, allVisibleSelected])

      useEffect(() => {
        if (confirm && confirmCheckRef.current) confirmCheckRef.current.focus()
      }, [confirm])

      const toggleRow = useCallback((id) => {
        setSelected(previous => {
          const next = new Set(previous)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }, [])

      const toggleAllVisible = useCallback(() => {
        setSelected(previous => {
          const next = new Set(previous)
          if (allVisibleSelected) {
            for (const item of selectableVisible) next.delete(item.id)
          } else {
            for (const item of selectableVisible) next.add(item.id)
          }
          return next
        })
      }, [allVisibleSelected, selectableVisible])

      const clearSelection = useCallback(() => {
        setSelected(previous => previous.size === 0 ? previous : new Set())
      }, [])

      const openConfirm = useCallback((ids) => {
        const existing = ids.filter((id) => {
          const item = byId.get(id)
          return item !== undefined && liveKnown && !item.live
        })
        if (existing.length === 0) return
        // Invalidate an in-flight list refresh so it cannot restore stale rows
        // underneath the confirmation or after a completed deletion.
        loadSeqRef.current += 1
        setRefreshing(false)
        returnFocusRef.current = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
        setNotice(null)
        setRefreshError(null)
        setConfirmChecked(false)
        setConfirm({ ids: existing })
      }, [byId, liveKnown])

      const cancelConfirm = useCallback(() => {
        if (deleting) return
        const target = returnFocusRef.current
        returnFocusRef.current = null
        setConfirm(null)
        setConfirmChecked(false)
        if (target && target.isConnected && typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => {
            if (target.isConnected) target.focus()
          })
        }
      }, [deleting])

      const handleConfirm = useCallback(async () => {
        if (!confirm || !confirmChecked || deleting) return
        const ids = confirm.ids.filter((id) => {
          const item = byId.get(id)
          return item !== undefined && liveKnown && !item.live
        })
        if (ids.length === 0) {
          setConfirm(null)
          setConfirmChecked(false)
          return
        }
        setDeleting(true)
        setProgress({ done: 0, total: ids.length })
        const deletedRoots = new Set()
        const deletedIds = new Set()
        const failures = []
        let unsupported = false
        try {
          for (let start = 0; start < ids.length; start += DELETE_BATCH_SIZE) {
            const chunk = ids.slice(start, start + DELETE_BATCH_SIZE)
            const nextDone = Math.min(ids.length, start + chunk.length)
            let response
            let body
            try {
              response = await fetch(DELETE_PATH, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json' },
                body: JSON.stringify({ ids: chunk }),
              })
              body = await response.json().catch(() => null)
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error)
              for (const id of chunk) failures.push({ id, code: 'REQUEST_FAILED', message })
              if (mountedRef.current) setProgress({ done: nextDone, total: ids.length })
              continue
            }
            if (!mountedRef.current) return
            if (body && body.code === 'UNSUPPORTED') {
              unsupported = true
              break
            }
            if (!body || (!response.ok && !Array.isArray(body.failures))) {
              const message = (body && body.message) || `HTTP ${response.status}`
              const code = (body && body.code) || 'REQUEST_FAILED'
              for (const id of chunk) failures.push({ id, code, message })
              setProgress({ done: nextDone, total: ids.length })
              continue
            }
            for (const id of body.deletedRootIds || []) {
              if (typeof id === 'string') deletedRoots.add(id)
            }
            for (const id of body.deletedIds || []) {
              if (typeof id === 'string') deletedIds.add(id)
            }
            for (const failure of body.failures || []) failures.push(failure)
            setProgress({ done: nextDone, total: ids.length })
          }
          if (!mountedRef.current) return
          if (unsupported) {
            setNotice({ tone: 'error', title: tr('errorUnsupported'), details: [] })
          } else {
            const finalFailures = failures.filter(failure => !deletedIds.has(failure.id))
            const deletedCount = deletedRoots.size
            if (finalFailures.length > 0) {
              const details = finalFailures.map((failure) => {
                const target = byId.get(failure.id)
                const name = target && target.title ? target.title : failure.id
                return tr('failureLine', { name, message: friendlyFailure(failure, tr) })
              })
              setNotice({
                tone: 'error',
                title: tr('deletedWithFailures', { ok: deletedCount, fail: finalFailures.length }),
                details,
              })
            } else {
              const affected = deletedIds.size
              const details = []
              if (affected > deletedCount) details.push(tr('deletedChildren', { n: affected - deletedCount }))
              const deletedRootItems = [...deletedRoots].map(id => byId.get(id)).filter(Boolean)
              const deletedSummary = summarizeCleanupItems(deletedRootItems)
              if (deletedSummary.sizeKnown) {
                details.push(deletedSummary.sizeComplete
                  ? tr('deletedReclaim', { size: formatBytes(deletedSummary.sizeBytes) })
                  : tr('deletedReclaimPartial', { size: formatBytes(deletedSummary.sizeBytes) }))
              }
              setNotice({
                tone: 'success',
                title: deletedCount === 1 ? tr('deletedSummaryOne') : tr('deletedSummaryMany', { n: deletedCount }),
                details,
              })
            }
            setSelected(previous => {
              const next = new Set(previous)
              for (const id of deletedRoots) next.delete(id)
              return next
            })
          }
          setConfirm(null)
          setConfirmChecked(false)
          await load(true)
        } catch (error) {
          if (!mountedRef.current) return
          setNotice({
            tone: 'error',
            title: tr('errorUnknown'),
            details: [error instanceof Error ? error.message : String(error)],
          })
          setConfirm(null)
          setConfirmChecked(false)
          await load(true)
        } finally {
          if (mountedRef.current) {
            setDeleting(false)
            setProgress(null)
            const target = returnFocusRef.current
            returnFocusRef.current = null
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => {
                if (target && target.isConnected) target.focus()
                else if (refreshRef.current && !refreshRef.current.disabled) refreshRef.current.focus()
              })
            }
          }
        }
      }, [byId, confirm, confirmChecked, deleting, liveKnown, load, tr])

      const handleForgetMissing = useCallback(async () => {
        if (forgetting || deleting || clearingStale) return
        setForgetting(true)
        setNotice(null)
        setRefreshError(null)
        try {
          const response = await fetch(FORGET_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: '{}',
          })
          const body = await response.json().catch(() => null)
          if (!mountedRef.current) return
          if (!response.ok || !body) throw new Error((body && body.message) || `HTTP ${response.status}`)
          if (body.ok === false) {
            const details = Array.isArray(body.failures)
              ? body.failures.map(failure => tr('failureLine', {
                name: failure.id,
                message: friendlyFailure(failure, tr),
              }))
              : []
            if (details.length === 0) details.push(body.message || tr('errorUnknown'))
            setNotice({ tone: 'error', title: tr('forgetFailed'), details })
          } else {
            const removed = Number.isFinite(body.removedCount)
              ? body.removedCount
              : Array.isArray(body.removedIds) ? body.removedIds.length : 0
            setNotice({ tone: 'success', title: tr('forgetSummary', { n: removed }), details: [] })
          }
          await load(true)
        } catch (error) {
          if (!mountedRef.current) return
          setNotice({
            tone: 'error',
            title: tr('forgetFailed'),
            details: [error instanceof Error ? error.message : String(error)],
          })
          await load(true)
        } finally {
          if (mountedRef.current) setForgetting(false)
        }
      }, [clearingStale, deleting, forgetting, load, tr])

      const handleClearStaleSummaries = useCallback(async () => {
        if (clearingStale || deleting || forgetting) return
        setClearingStale(true)
        setNotice(null)
        setRefreshError(null)
        try {
          const response = await fetch(CLEAR_STALE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: '{}',
          })
          const body = await response.json().catch(() => null)
          if (!mountedRef.current) return
          if (!response.ok || !body) throw new Error((body && body.message) || `HTTP ${response.status}`)
          if (body.ok === false) {
            setNotice({
              tone: 'error',
              title: tr('clearStaleFailed'),
              details: [body.message || tr('errorUnknown')],
            })
          } else {
            const removed = Number.isFinite(body.removedCount)
              ? body.removedCount
              : Array.isArray(body.removedIds) ? body.removedIds.length : 0
            setNotice({
              tone: 'success',
              title: tr('clearStaleSummary', { n: removed }),
              details: removed > 0 ? [tr('clearStaleHint')] : [],
            })
          }
          await load(true)
        } catch (error) {
          if (!mountedRef.current) return
          setNotice({
            tone: 'error',
            title: tr('clearStaleFailed'),
            details: [error instanceof Error ? error.message : String(error)],
          })
          await load(true)
        } finally {
          if (mountedRef.current) setClearingStale(false)
        }
      }, [clearingStale, deleting, forgetting, load, tr])

      const noticeNode = notice ? h('div', {
        className: `dsh-ac-banner ${notice.tone === 'success' ? 'dsh-ac-bannerSuccess' : notice.tone === 'warning' ? 'dsh-ac-bannerWarn' : 'dsh-ac-bannerError'}`,
        role: notice.tone === 'error' ? 'alert' : 'status',
      },
      notice.tone === 'success'
        ? h(IconCheck, { className: 'dsh-ac-bannerIcon' })
        : h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
      h('div', { className: 'dsh-ac-bannerBody' },
        h('div', { className: 'dsh-ac-bannerTitle' }, notice.title),
        notice.details && notice.details.length > 0
          ? h('ul', { className: 'dsh-ac-bannerList' }, notice.details.map((line, index) => h('li', { key: index }, line)))
          : null)) : null

      const refreshErrorNode = refreshError ? h('div', {
        className: 'dsh-ac-banner dsh-ac-bannerWarn',
        role: 'status',
      },
      h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
      h('div', { className: 'dsh-ac-bannerBody' },
        h('div', { className: 'dsh-ac-bannerTitle' }, tr('refreshFailed')),
        h('div', { className: 'dsh-ac-errorDetail' }, refreshError))) : null

      const headerNode = h('div', { className: 'dsh-ac-head' },
        h('div', null,
          h('h2', { className: 'dsh-ac-title', id: titleId }, tr('title')),
          h('p', { className: 'dsh-ac-intro' }, tr('intro'))),
        h('button', {
          type: 'button',
          className: 'dsh-ac-btn',
          ref: refreshRef,
          onClick: () => { void load(true) },
          disabled: loading || refreshing || deleting || forgetting || clearingStale || confirm !== null,
          'aria-label': tr('refresh'),
        }, h(IconRefresh), h('span', null, refreshing ? tr('refreshing') : tr('refresh'))))

      const readOnly = Boolean(data && data.canDelete === false)
      const hiddenSelectedCount = Math.max(0, selected.size - selectedVisibleCount)
      let bodyNode

      if (confirm) {
        const confirmItems = confirm.ids.map(id => byId.get(id)).filter(Boolean)
        const confirmIds = confirmItems.map(item => item.id)
        const confirmTitle = confirmItems.length === 1
          ? tr('confirmTitleOne')
          : tr('confirmTitleMany', { n: confirmItems.length })
        const confirmLiveCount = confirmItems.reduce((count, item) => count + (item.live ? 1 : 0), 0)
        const confirmSummary = summarizeCleanupItems(confirmItems)
        const confirmHiddenCount = confirmItems.reduce((count, item) => count + (visibleIdSet.has(item.id) ? 0 : 1), 0)
        const confirmImpactParts = [tr('confirmImpactRoots', { n: confirmItems.length })]
        if (confirmSummary.childCount > 0) {
          confirmImpactParts.push(tr('confirmImpactChildren', { n: confirmSummary.childCount }))
        }
        if (confirmSummary.sizeKnown) {
          confirmImpactParts.push(confirmSummary.sizeComplete
            ? tr('confirmImpactSize', { size: formatBytes(confirmSummary.sizeBytes) })
            : tr('confirmImpactSizePartial', { size: formatBytes(confirmSummary.sizeBytes) }))
        }
        bodyNode = h('section', {
          className: 'dsh-ac-confirm',
          'aria-labelledby': confirmTitleId,
          'aria-describedby': confirmDescId,
          onKeyDown: (event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            event.stopPropagation()
            if (!deleting) cancelConfirm()
          },
        },
        h('div', { className: 'dsh-ac-confirmHead' },
          h(IconAlert, { size: 18, className: 'dsh-ac-warnIcon' }),
          h('div', { className: 'dsh-ac-confirmCopy' },
            h('h3', { className: 'dsh-ac-confirmTitle', id: confirmTitleId }, confirmTitle),
            h('p', { className: 'dsh-ac-confirmText', id: confirmDescId }, tr('confirmWarning')),
            h('div', { className: 'dsh-ac-confirmImpact' },
              confirmImpactParts.map((part, index) => h('span', { key: index }, part))),
            confirmHiddenCount > 0
              ? h('p', { className: 'dsh-ac-confirmHidden' }, tr('confirmHiddenNote', { n: confirmHiddenCount }))
              : null,
            confirmLiveCount > 0
              ? h('p', { className: 'dsh-ac-confirmLive' }, tr('confirmLiveNote', { n: confirmLiveCount }))
              : null)),
        confirmItems.length > 0
          ? h('ul', {
            className: 'dsh-ac-confirmList dsh-ac-confirmListScroll',
            tabIndex: 0,
            'aria-label': tr('confirmListLabelCount', { n: confirmItems.length }),
          },
            confirmItems.map((item) => {
              const workspace = item.workspaceTitle || item.workspacePath || item.cwd || tr('noWorkspace')
              const path = item.workspacePath || item.cwd
              const workspaceLine = path && path !== workspace ? `${workspace} · ${path}` : workspace
              const itemImpact = []
              if (item.descendantCount > 0) itemImpact.push(tr('descendants', { n: item.descendantCount }))
              if (item.sizeBytes !== null) {
                itemImpact.push(item.sizeComplete === false
                  ? tr('sizeRowPartial', { size: formatBytes(item.sizeBytes) })
                  : tr('sizeRow', { size: formatBytes(item.sizeBytes) }))
              }
              return h('li', { key: item.id, className: 'dsh-ac-confirmItem' },
                h('span', { className: 'dsh-ac-confirmItemTitle' },
                  item.title || tr('untitled'),
                  ...statusTags(item, tr),
                  visibleIdSet.has(item.id)
                    ? null
                    : h('span', { key: 'not-in-view', className: 'dsh-ac-tag' }, tr('notInView'))),
                h('span', { className: 'dsh-ac-confirmItemMeta' }, `${workspaceLine} · ${item.id}`),
                itemImpact.length > 0
                  ? h('span', { className: 'dsh-ac-confirmItemStats' }, itemImpact.join(' · '))
                  : null)
            }))
          : null,
        progress
          ? h('div', {
            className: 'dsh-ac-progress',
            role: 'progressbar',
            'aria-valuemin': 0,
            'aria-valuemax': progress.total,
            'aria-valuenow': progress.done,
            'aria-label': tr('deletingProgress', { done: progress.done, total: progress.total }),
          }, h('span', { style: { width: `${progress.total > 0 ? Math.max(8, Math.round((progress.done / progress.total) * 100)) : 0}%` } }))
          : null,
        h('div', { className: 'dsh-ac-srOnly', role: 'status', 'aria-live': 'polite' },
          deleting ? tr('deletingProgress', { done: progress?.done ?? 0, total: progress?.total ?? confirmItems.length }) : ''),
        h('label', { className: 'dsh-ac-checkLine' },
          h('input', {
            type: 'checkbox',
            className: 'dsh-ac-check',
            ref: confirmCheckRef,
            checked: confirmChecked,
            disabled: deleting,
            onChange: event => setConfirmChecked(event.target.checked),
          }),
          h('span', null, tr('confirmCheck'))),
        h('div', { className: 'dsh-ac-confirmActions' },
          h('button', {
            type: 'button',
            className: 'dsh-ac-btn',
            onClick: cancelConfirm,
            disabled: deleting,
          }, tr('confirmCancel')),
          h('button', {
            type: 'button',
            className: 'dsh-ac-btn dsh-ac-btnDanger',
            onClick: () => { void handleConfirm() },
            disabled: !confirmChecked || deleting || confirmIds.length === 0,
          }, deleting
            ? tr('deletingProgress', { done: progress?.done ?? 0, total: progress?.total ?? confirmItems.length })
            : tr('confirmDelete'))))
      } else if (loading && !data) {
        bodyNode = h('div', { className: 'dsh-ac-state', role: 'status' },
          h('span', { className: 'dsh-ac-spinner', 'aria-hidden': true }),
          h('span', null, tr('loading')))
      } else if (loadError && !data) {
        bodyNode = h('div', { className: 'dsh-ac-state dsh-ac-stateError', role: 'alert' },
          h(IconAlert, { size: 20, className: 'dsh-ac-warnIcon' }),
          h('div', { className: 'dsh-ac-emptyTitle' }, tr('loadFailed')),
          h('div', { className: 'dsh-ac-errorDetail' }, loadError),
          h('button', { type: 'button', className: 'dsh-ac-btn', onClick: () => { void load(false) } }, tr('retry')))
      } else {
        const filteredView = scope !== 'all' || query.trim().length > 0
        const summaryItems = filteredView ? visible : items
        const summaryStats = summarizeCleanupItems(summaryItems)
        const parts = []
        if (data) {
          parts.push(filteredView ? tr('showing', { n: visible.length }) : tr('summary', { n: eligibleCount }))
          if (summaryItems.length > 0) {
            parts.push(summaryStats.sizeKnown
              ? summaryStats.sizeComplete
                ? tr('sizeApprox', { size: formatBytes(summaryStats.sizeBytes) })
                : tr('sizePartial', { size: formatBytes(summaryStats.sizeBytes) })
              : tr('sizeUnknown'))
          }
          if (Number.isFinite(data.generatedAt)) {
            parts.push(tr('updatedAt', { time: formatTime(data.generatedAt) }))
          }
        }
        const warnings = []
        if (readOnly) {
          warnings.push(h('div', { key: 'readonly', className: 'dsh-ac-banner dsh-ac-bannerWarn', role: 'status' },
            h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
            h('div', { className: 'dsh-ac-bannerBody' }, tr('noDeleteSupport'))))
        }
        if (data && data.liveStatusKnown === false && !readOnly) {
          warnings.push(h('div', { key: 'live-unknown', className: 'dsh-ac-banner dsh-ac-bannerWarn', role: 'alert' },
            h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
            h('div', { className: 'dsh-ac-bannerBody' }, tr('liveUnknownNote'))))
        } else if (data && data.liveCount > 0 && !readOnly) {
          warnings.push(h('div', { key: 'live', className: 'dsh-ac-banner dsh-ac-bannerWarn', role: 'status' },
            h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
            h('div', { className: 'dsh-ac-bannerBody' }, tr('liveNote', { n: data.liveCount }))))
        }
        if (data && data.missingCount > 0 && items.length > 0) {
          warnings.push(h('div', { key: 'missing', className: 'dsh-ac-banner dsh-ac-bannerWarn', role: 'status' },
            h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
            h('div', { className: 'dsh-ac-bannerBody' },
              h('div', null, tr('missingNote', { n: data.missingCount })),
              h('div', { className: 'dsh-ac-bannerActions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-ac-btn dsh-ac-btnSmall',
                  disabled: forgetting || deleting || loading || refreshing,
                  onClick: () => { void handleForgetMissing() },
                }, forgetting ? tr('forgetting') : tr('forgetMissing', { n: data.missingCount }))))))
        }
        if (data && data.staleCacheCount > 0) {
          warnings.push(h('div', { key: 'stale-cache', className: 'dsh-ac-banner dsh-ac-bannerWarn', role: 'status' },
            h(IconAlert, { className: 'dsh-ac-bannerIcon' }),
            h('div', { className: 'dsh-ac-bannerBody' },
              h('div', null, tr('staleCacheNote', { n: data.staleCacheCount })),
              h('div', { className: 'dsh-ac-bannerActions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-ac-btn dsh-ac-btnSmall',
                  disabled: clearingStale || deleting || forgetting || loading || refreshing,
                  onClick: () => { void handleClearStaleSummaries() },
                }, clearingStale ? tr('clearingStale') : tr('clearStale', { n: data.staleCacheCount }))))))
        }

        let contentNode
        if (items.length === 0) {
          const allMissing = Boolean(data && data.missingCount > 0)
          contentNode = h('div', { className: 'dsh-ac-empty' },
            h(IconEmpty),
            h('div', { className: 'dsh-ac-emptyTitle' }, allMissing ? tr('missingOnlyTitle') : tr('emptyTitle')),
            h('div', { className: 'dsh-ac-emptyDesc' }, allMissing ? tr('missingOnlyDesc', { n: data.missingCount }) : tr('emptyDesc')),
            allMissing
              ? h('button', {
                type: 'button',
                className: 'dsh-ac-btn',
                disabled: forgetting || deleting || loading || refreshing,
                onClick: () => { void handleForgetMissing() },
              }, forgetting ? tr('forgetting') : tr('forgetMissing', { n: data.missingCount }))
              : null)
        } else {
          const scopeTabs = h('div', {
            className: 'dsh-ac-tabs',
            role: 'group',
            'aria-label': tr('scopeLabel'),
          },
          h('button', {
            type: 'button',
            className: `dsh-ac-tab${scope === 'all' ? ' dsh-ac-tabActive' : ''}`,
            'aria-pressed': scope === 'all',
            title: tr('scopeAllTitle'),
            onClick: () => setScope('all'),
          }, tr('scopeAll', { n: eligibleCount })),
          h('button', {
            type: 'button',
            className: `dsh-ac-tab${scope === 'archived' ? ' dsh-ac-tabActive' : ''}`,
            'aria-pressed': scope === 'archived',
            title: tr('scopeArchivedTitle'),
            onClick: () => setScope('archived'),
          }, tr('scopeArchived', { n: archivedCount })),
          h('button', {
            type: 'button',
            className: `dsh-ac-tab${scope === 'ungrouped' ? ' dsh-ac-tabActive' : ''}`,
            'aria-pressed': scope === 'ungrouped',
            title: tr('scopeUngroupedTitle'),
            onClick: () => setScope('ungrouped'),
          }, tr('scopeUngrouped', { n: ungroupedCount })))
          const overlapHint = bothCount > 0
            ? h('div', { className: 'dsh-ac-hint' }, tr('overlapHint', { n: bothCount }))
            : null
          const scopeArea = h('div', { className: 'dsh-ac-scopeArea' }, scopeTabs, overlapHint)

          const toolbar = h('div', { className: 'dsh-ac-toolbar' },
            h('div', { className: 'dsh-ac-searchWrap' },
              h(IconSearch),
              h('input', {
                type: 'search',
                className: 'dsh-ac-input',
                value: query,
                placeholder: tr('searchPlaceholder'),
                'aria-label': tr('searchLabel'),
                onChange: event => setQuery(event.target.value),
              })),
            h('select', {
              className: 'dsh-ac-select',
              value: sort,
              'aria-label': tr('sortLabel'),
              onChange: event => setSort(event.target.value),
            },
            h('option', { value: 'newest' }, tr('sortNewest')),
            h('option', { value: 'oldest' }, tr('sortOldest')),
            h('option', { value: 'largest' }, tr('sortLargest'))))

          const selectionParts = [tr('selected', { n: selected.size })]
          if (selectedSummary.childCount > 0) {
            selectionParts.push(tr('selectedRelated', { n: selectedSummary.childCount }))
          }
          if (selectedSummary.sizeKnown) {
            selectionParts.push(selectedSummary.sizeComplete
              ? tr('selectedReclaim', { size: formatBytes(selectedSummary.sizeBytes) })
              : tr('selectedReclaimPartial', { size: formatBytes(selectedSummary.sizeBytes) }))
          }
          if (hiddenSelectedCount > 0) {
            selectionParts.push(tr('hiddenSelectedNote', { hidden: hiddenSelectedCount }))
          }

          const selectionBar = h('div', { className: 'dsh-ac-bar' },
            h('label', { className: 'dsh-ac-checkLabel', title: selectableVisible.length === 0 ? '' : tr('selectAll') },
              h('input', {
                type: 'checkbox',
                className: 'dsh-ac-check',
                ref: selectAllRef,
                checked: allVisibleSelected,
                disabled: selectableVisible.length === 0 || deleting || forgetting || readOnly,
                onChange: toggleAllVisible,
              }),
              h('span', null, tr('selectAll'))),
            h('div', { className: 'dsh-ac-summary dsh-ac-selectionSummary' },
              selectionParts.map((part, index) => h('span', { key: index }, part))),
            selected.size > 0
              ? h('button', {
                type: 'button',
                className: 'dsh-ac-btn dsh-ac-btnSmall',
                disabled: deleting || forgetting,
                onClick: clearSelection,
              }, tr('clearSelection'))
              : null,
            h('span', { className: 'dsh-ac-spacer' }),
            h('button', {
              type: 'button',
              className: 'dsh-ac-btn dsh-ac-btnDanger',
              disabled: selected.size === 0 || deleting || forgetting || readOnly,
              onClick: () => openConfirm([...selected]),
            }, tr('deleteSelected', { n: selected.size })))

          const rows = visible.map((item) => {
            const title = item.title || tr('untitled')
            const workspace = item.workspaceTitle || item.workspacePath || item.cwd || tr('noWorkspace')
            const path = item.workspacePath || item.cwd
            const workspaceLine = path && path !== workspace ? `${workspace} · ${path}` : workspace
            const rowLockedByLive = item.live
            const rowLockedByUnknown = !liveKnown
            const rowLocked = deleting || forgetting || readOnly || rowLockedByLive || rowLockedByUnknown
            const subBits = [
              item.createdAt === null ? null : tr('created', { date: formatDate(item.createdAt) }),
              item.sizeBytes === null
                ? tr('sizeUnknown')
                : item.sizeComplete === false
                  ? tr('sizeRowPartial', { size: formatBytes(item.sizeBytes) })
                  : tr('sizeRow', { size: formatBytes(item.sizeBytes) }),
              item.eventCount === null
                ? null
                : tr(item.eventCountComplete === false ? 'eventsPartial' : 'events', { n: item.eventCount }),
            ].filter(Boolean)
            return h('div', { className: 'dsh-ac-row', key: item.id, role: 'listitem' },
              h('input', {
                type: 'checkbox',
                className: 'dsh-ac-check dsh-ac-rowCheck',
                checked: selected.has(item.id),
                disabled: rowLocked,
                'aria-label': tr(rowLockedByLive
                  ? 'selectRowLive'
                  : rowLockedByUnknown ? 'selectRowUnknown' : 'selectRow', { title }),
                title: rowLockedByLive
                  ? tr('liveTagTitle')
                  : rowLockedByUnknown ? tr('liveUnknownTitle') : undefined,
                onChange: () => toggleRow(item.id),
              }),
              h('div', { className: 'dsh-ac-rowMain' },
                h('div', { className: 'dsh-ac-rowTitleLine' },
                  h('span', { className: 'dsh-ac-rowTitle' }, title),
                  ...statusTags(item, tr),
                  item.descendantCount > 0 ? h('span', { className: 'dsh-ac-tag' }, tr('descendantsShort', { n: item.descendantCount })) : null),
                h('div', { className: 'dsh-ac-rowMeta' }, workspaceLine),
                h('div', { className: 'dsh-ac-rowSub' },
                  subBits.map((bit, index) => h('span', { key: index }, bit)),
                  h('span', { className: 'dsh-ac-rowId', title: item.id }, item.id))),
              h('div', { className: 'dsh-ac-rowAction' },
                h('button', {
                  type: 'button',
                  className: 'dsh-ac-btn dsh-ac-btnDanger dsh-ac-btnSmall',
                  disabled: rowLocked,
                  'aria-label': tr(rowLockedByLive
                    ? 'deleteOneLiveAria'
                    : rowLockedByUnknown ? 'deleteOneUnknownAria' : 'deleteOneAria', { title }),
                  title: rowLockedByLive
                    ? tr('liveTagTitle')
                    : rowLockedByUnknown ? tr('liveUnknownTitle') : undefined,
                  onClick: () => openConfirm([item.id]),
                }, tr('deleteOne'))))
          })

          const queryActive = query.trim().length > 0
          const scopeActive = scope !== 'all'
          let emptyNode = null
          if (visible.length === 0) {
            let emptyTitle = tr('noResultsTitle')
            let emptyDesc = tr('noResultsDesc')
            let emptyActionLabel = tr('clearSearch')
            let clearQuery = true
            let clearScope = false
            if (!queryActive && scopeActive) {
              emptyTitle = tr('scopeEmptyTitle', {
                scope: tr(scope === 'archived' ? 'scopeArchivedName' : 'scopeUngroupedName'),
              })
              emptyDesc = tr('scopeEmptyDesc')
              emptyActionLabel = tr('viewAllScopes')
              clearQuery = false
              clearScope = true
            } else if (queryActive && scopeActive) {
              emptyActionLabel = tr('clearSearchAndScope')
              clearScope = true
            }
            emptyNode = h('div', { className: 'dsh-ac-empty' },
              h(IconEmpty),
              h('div', { className: 'dsh-ac-emptyTitle' }, emptyTitle),
              h('div', { className: 'dsh-ac-emptyDesc' }, emptyDesc),
              h('button', {
                type: 'button',
                className: 'dsh-ac-btn',
                onClick: () => {
                  if (clearQuery) setQuery('')
                  if (clearScope) setScope('all')
                },
              }, emptyActionLabel))
          }
          const listNode = emptyNode ?? h('div', { className: 'dsh-ac-card', role: 'list' }, rows)

          contentNode = h(React.Fragment, null, scopeArea, toolbar, selectionBar, listNode)
        }

        bodyNode = h(React.Fragment, null,
          h('div', { className: 'dsh-ac-summary' },
            parts.map((part, index) => h('span', { key: index }, part))),
          warnings,
          contentNode)
      }

      return h('div', { className: 'dsh-ac', 'aria-busy': loading || refreshing || deleting || forgetting || clearingStale ? true : undefined },
        h('style', null, CSS),
        headerNode,
        noticeNode,
        refreshErrorNode,
        bodyNode)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'archive-cleanup: copy dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'archive-cleanup',
          order: 50,
          label: () => t('nav'),
          inject: () => ({ tr: t }),
        }, ArchiveCleanupSection))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'archive-cleanup',
        }, NavIcon))
      },
    }
  },
})
