# Session cleanup (Archive cleanup)

English | [简体中文](README.md)

Session cleanup adds a dedicated **会话清理** (Session cleanup) page under Settings for permanently deleting archived sessions and ungrouped sessions, and for clearing stale sidebar summaries left behind by already-missing sessions. It was previously called **归档删除 / Archive cleanup**. It is a small, local-only DSH plugin with a Host half and a Web UI half.

Repository: <https://github.com/baifenzhiyi-cn/dsh-archive-cleanup>

## Cleanup scope

The page lists **root sessions** that are either:

- **Archived**: every archived root session, including one that has no workspace; or
- **Ungrouped**: every root session that no workspace accounts for, whether archived or not.

Grouped sessions that are not archived are not listed and are refused by the Host delete route. Subagent and side-chat child sessions are **never listed as standalone rows**, even when archived; they are counted on their parent and removed together when the parent is deleted.

The scope tabs offer **全部** (All — the deduplicated union), **已归档** (Archived — all archived roots), and **未分组** (Ungrouped — all ungrouped roots, including archived ones). The two scopes can therefore overlap: an archived session with no workspace appears under both and carries both tags. When such overlap exists, the page shows a short hint so the tab counts are not mistaken for disjoint sets.

## What it does

- Lists archived and ungrouped root sessions with their title, workspace or path, creation date, descendant count, and cleanup-set totals.
- Reports the size and event count of each cleanup set: the root plus every subagent and side descendant that deletion would remove. Sizes come from the persisted artifact sizes the session store reports, so they are estimates; missing pieces are marked as partial. The totals section will not call a set complete when a live-only descendant or an unknown live state prevents verification.
- Filters by the **全部 / 已归档 / 未分组** (All / Archived / Ungrouped) tabs; searches across title, workspace, path, and session ID; and sorts by newest, oldest, or largest cleanup set.
- Tags rows so scope and state are visible: **已归档** (Archived), **未分组** (Ungrouped), **当前进程占用** (In use by DSH), and the descendant count.
- Shows when the list was last refreshed. When the window regains focus or visibility, it silently re-checks occupancy (throttled to once per 15 seconds) so a session released elsewhere stops being disabled without opening the page again.
- Marks a row **当前进程占用** (In use by DSH) when the root or any descendant is still held by the running DSH process. Its checkbox and delete buttons are disabled until the process releases it; unexpectedly unknown live state disables all deletion and shows a warning instead of silently assuming the rows are free.
- Shows live selection totals: selected root count, related sessions that will be removed, estimated space to free, and how many selected items are outside the current search/scope filter. A **清空选择** (Clear selection) button is always available when something is selected.
- Supports single-row deletion and multi-select batch deletion, with progress feedback and a screen-reader status announcement.
- Requires an explicit confirmation checkbox before the **永久删除** (Delete permanently) action is enabled. The confirmation panel shows the impact summary (roots, related sessions, estimated space), the complete list of selected roots — including rows outside the current filter, clearly marked — plus each row's descendant count and cleanup-set size.
- Deletes only through DSH's official `workspaceRegistry.deleteSession()` API, which removes stored history and every registry reference together with the subagent and side-chat descendants of the selected sessions.
- After a successful deletion, removes the deleted ids from the projection cache and emits session-removal notifications so the already-open sidebar drops those rows immediately instead of keeping stale summaries.
- Detects **stale ungrouped session summaries**: projection-cache entries whose session ids are absent from stored sessions, the live session store, workspaces, and the archive set. Those are exactly the entries that can keep showing as undeletable conversations under Ungrouped after their session files are already gone. The page shows their count and offers **清理失效会话缓存** (Clear stale summaries), which deletes only the derived cache rows and notifies connected clients; it never deletes session history.
- Offers **清理失效归档记录** (Remove stale records) when an archive record points to a session file that no longer exists. This calls `workspaceRegistry.unarchiveSession()` only for archived ids that are absent from session persistence and the live session store; it deletes no data and never unarchives a real session.
- Offers **清理失效会话缓存** (Clear stale summaries) when stale ungrouped projection-cache entries remain. The Host re-verifies against persistence, live sessions, workspaces, and archive records before removing derived cache rows and announcing their removal to clients.
- Uses owner-only `connection.fetch` routes under DSH's authenticated `/api` fence; it does not register unauthenticated web routes or outbound network calls.

## Where to find it

1. Open **Settings → 会话清理**.
2. Or open **Plugins**, select **会话清理**, and use the bundle row's **Configure** control to open the embedded page.

The page is available only in the Web / Desktop GUI; there is no agent tool for deletion. Deleting sessions is intentionally a user-only action.

## How to use

1. Archived and ungrouped sessions are already in scope. To clean up a conversation that is in a workspace, archive it from the sidebar session menu first.
2. Open the page and use the **全部 / 已归档 / 未分组** (All / Archived / Ungrouped) scope tabs, then search or sort the list. Use the checkboxes (or **删除** on one row) to choose sessions.
3. Review the confirmation panel: the impact summary gives the number of root sessions, related sessions, and estimated space to free. Hidden selections from other filters are marked in the full list.
4. Tick **我确认永久删除所选会话及其子会话，且知道无法恢复** and choose **永久删除**.

An archived session can still be a live Agent in the running DSH process: archiving hides the session but does not close its write handle. DSH 0.4's official `deleteSession()` cannot release that handle, and the plugin does not bypass the API or edit files directly. If a session is otherwise still active, already gone, grouped and unarchived, or cannot be removed by the current session store, the page reports that failure and keeps the remaining sessions in the list.

### If a listed session is still in use

Rows marked **当前进程占用** (In use by DSH) cannot be selected or deleted. The mark also appears when only a child session is live, because deleting the root would still fail on that child's write handle.

1. Fully quit DeepSeek Harness, including any tray or background process, then reopen it. Restarting releases the old process's live session handles while keeping the archive records.
2. Do **not** reopen the session you want to remove.
3. Go directly to **Settings → 会话清理**, tick the session, confirm, and delete it. If the **当前进程占用** tag is gone after the restart, the handle was released and the official deletion can proceed.

If the page shows an unknown-usage warning instead of the normal list, it could not read the live store. Refresh the page; if the warning persists, fully quit and reopen DeepSeek Harness.

### Stale sidebar conversations

A conversation whose session files were already removed (for example by an older deletion path or manual cleanup) can remain visible under **Ungrouped** if the already-loaded client still holds its cached summary and title. The Host itself no longer lists such ids in the session list. The cleanup page detects these cache-only ungrouped entries separately from real cleanup candidates and shows a banner with **清理失效会话缓存** (Clear stale summaries).

Clearing stale summaries removes only derived projection-cache rows for those already-missing ids and notifies connected clients to drop the stale rows. It does not delete any session files, history, or real conversations. The page tells you that the sidebar normally updates automatically and that a page refresh is the fallback if a client window still shows old rows; a full list refresh uses the Host list and removes anything absent from it.

## Safety and data

- **Permanent.** The page deletes sessions; it does not move them to a trash can and cannot restore them.
- **Bounded scope.** The deletion route re-checks the current registry state on the Host. Only existing root sessions that are archived or ungrouped are accepted; grouped, unarchived sessions, all subagent/side child ids (archived or not), and unknown ids are refused, even when a direct request names them. Eligibility is checked at request time before calling the official API; it is not atomic with the deletion, and DSH's delete call does not re-check workspace or archive membership.
- **Descendants included.** Deleting an archived or ungrouped root removes its `subagent` and `side` descendants, as DSH's own deletion set defines. The impact summary and per-row counts show how many related sessions that includes. Ordinary forks and rewind sessions are not treated as descendants and are never deleted as side effects.
- **No external transfer.** Titles and metadata are read from the local DSH services; nothing is uploaded. The plugin has no dependencies beyond DSH host packages.
- **No configuration.** It does not modify DSH settings or session files directly.
- **Stale-summary cleanup is non-destructive.** It only removes derived projection-cache entries for ids confirmed absent from stored sessions, live sessions, and workspace accounts, then tells connected clients those summaries are gone. No real session data is touched.
- **Deletion notifications.** Normal deletions now also clear projection-cache rows for the deleted set and emit removal notifications, so the sidebar and the cleanup page leave the same state without requiring a restart.

## Compatibility

- DSH `>=0.4.0-rc.1 <0.5.0-0`
- Node.js `>=22.19.0`
- Uses the installed DSH services `workspaceRegistry`, `sessionPersistence`, `sessionQuery`, `sessions`, `sessionProjectionCache`, and `connection`.
- The Web UI uses the standard `settings.section` and `settings.section.icon` slots and the Client locale service; it does not import Harness UI primitives or touch the DOM outside its own React tree.
- The plugin interface is Simplified Chinese only; English and other built-in DSH locales also show Chinese.

## Install

From GitHub:

```sh
dsh plugin --profile web add https://github.com/baifenzhiyi-cn/dsh-archive-cleanup
```

From npm (after it is published):

```sh
dsh plugin --profile web add dsh-archive-cleanup
```

For local development, open **Plugins → Add plugin** and choose this directory, or install the linked directory through the plugin manager. The package has no build step.

## Limitations

- A session still held by the running DSH process cannot be deleted until DSH is fully restarted. This is a current DSH lifecycle limitation: archiving does not close the live Agent, and the official deletion API refuses while its write handle exists. The page flags these sessions, disables their deletion controls, and explains the restart step.
- Subagent and side-chat sessions are only handled through their parent. An orphaned archived child whose parent no longer exists stays outside the cleanup scope.
- Grouped sessions that are not archived are deliberately outside the cleanup scope. Archive them from the sidebar first; they then appear under **已归档** (Archived) and can be removed here.
- A session whose archive record exists but whose stored session file is missing cannot be deleted through the official API. The page reports how many such records exist and offers **清理失效归档记录** (Remove stale records); there is no session data left to delete.
- If an already-loaded sidebar still shows rows for sessions that were deleted before this version, the Host reports them as stale cache-only summaries and offers the **清理失效会话缓存** action. A page refresh is the fallback if a client misses the removal notification.
- Reclaimable sizes and event counts are aggregated from what the current persistence backend reports for the cleanup set. The size is an estimate of stored session artifacts, not a guarantee of the exact filesystem bytes freed; missing pieces are marked as partial or unknown.
- Titles come from DSH's log-backed title projection. A session without a title is shown as **未命名会话** (Untitled session).
- The plugin is deliberately Web/Desktop-only. It does not add a slash command or an agent tool.

## Development

```sh
npm test
npm run check
```

Host logic lives in `lib/host.js`; `index.js` only wires the authenticated routes. `client.js` is a plain browser module that registers the Settings page and its navigation icon. `test/host.test.mjs` covers root-only scope, descendant size/event aggregation, live-root and live-child flags, unknown live state, fail-closed workspace reads, deletion eligibility, batch/partial failures, stale archive and stale-summary cleanup, client removal events, and the route boundary. `test/client.test.mjs` verifies client registration, copy dictionaries, and that every referenced copy key exists.

## License

MIT
