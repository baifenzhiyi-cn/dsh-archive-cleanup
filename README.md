# Session cleanup (Archive cleanup)

Session cleanup adds a dedicated **会话清理** (Session cleanup) page under Settings for permanently deleting archived sessions and ungrouped sessions, and for clearing stale sidebar summaries left behind by already-missing sessions. It was previously called **归档删除 / Archive cleanup**. It is a small, local-only DSH plugin with a Host half and a Web UI half.

Repository: <https://github.com/baifenzhiyi-cn/dsh-archive-cleanup>

## Cleanup scope

The page lists **root sessions** that are either:

- **Archived**: every archived root session, including one that has no workspace; or
- **Ungrouped**: every root session that no workspace accounts for, whether archived or not.

Grouped sessions that are not archived are not listed and are refused by the Host delete route. Subagent and side-chat child sessions are **never listed as standalone rows**, even when archived; they are counted on their parent and removed together when the parent is deleted.

The scope tabs offer **All** (the deduplicated union), **Archived** (all archived roots), and **Ungrouped** (all ungrouped roots, including archived ones). Archived and Ungrouped can therefore overlap: an archived session with no workspace appears under both and carries both tags. When such overlap exists, the page shows a short hint so the tab counts are not mistaken for disjoint sets.

## What it does

- Lists archived and ungrouped root sessions with their title, workspace or path, creation date, descendant count, and cleanup-set totals.
- Reports the size and event count of each cleanup set: the root plus every subagent and side descendant that deletion would remove. Sizes come from the persisted artifact sizes the session store reports, so they are estimates; missing pieces are marked as partial. The totals section will not call a set complete when a live-only descendant or an unknown live state prevents verification.
- Filters by the **All / Archived / Ungrouped** tabs; searches across title, workspace, path, and session ID; and sorts by newest, oldest, or largest cleanup set.
- Tags rows so scope and state are visible: **Archived**, **Ungrouped**, **In use by DSH**, and the descendant count.
- Shows when the list was last refreshed. When the window regains focus or visibility, it silently re-checks occupancy (throttled to once per 15 seconds) so a session released elsewhere stops being disabled without opening the page again.
- Marks a row **In use by DSH** when the root or any descendant is still held by the running DSH process. Its checkbox and delete buttons are disabled until the process releases it; unexpectedly unknown live state disables all deletion and shows a warning instead of silently assuming the rows are free.
- Shows live selection totals: selected root count, related sessions that will be removed, estimated space to free, and how many selected items are outside the current search/scope filter. A **Clear selection** button is always available when something is selected.
- Supports single-row deletion and multi-select batch deletion, with progress feedback and a screen-reader status announcement.
- Requires an explicit confirmation checkbox before the **永久删除 / Delete permanently** action is enabled. The confirmation panel shows the impact summary (roots, related sessions, estimated space), the complete list of selected roots — including rows outside the current filter, clearly marked — plus each row's descendant count and cleanup-set size.
- Deletes only through DSH's official `workspaceRegistry.deleteSession()` API, which removes stored history and every registry reference together with the subagent and side-chat descendants of the selected sessions.
- After a successful deletion, removes the deleted ids from the projection cache and emits session-removal notifications so the already-open sidebar drops those rows immediately instead of keeping stale summaries.
- Detects **stale ungrouped session summaries**: projection-cache entries whose session ids are absent from stored sessions, the live session store, workspaces, and the archive set. Those are exactly the entries that can keep showing as undeletable conversations under Ungrouped after their session files are already gone. The page shows their count and offers **Clear stale summaries / 清理失效会话缓存**, which deletes only the derived cache rows and notifies connected clients; it never deletes session history.
- Offers **清理失效归档记录 / Remove stale records** when an archive record points to a session file that no longer exists. This calls `workspaceRegistry.unarchiveSession()` only for archived ids that are absent from session persistence and the live session store; it deletes no data and never unarchives a real session.
- Offers **清理失效会话缓存 / Clear stale summaries** when stale ungrouped projection-cache entries remain. The Host re-verifies against persistence, live sessions, workspaces, and archive records before removing derived cache rows and announcing their removal to clients.
- Uses owner-only `connection.fetch` routes under DSH's authenticated `/api` fence; it does not register unauthenticated web routes or outbound network calls.

## Where to find it

1. Open **设置 → 会话清理** (Settings → Session cleanup).
2. Or open **插件** (Plugins), select **Session cleanup**, and use the bundle row's **配置 / Configure** control to open the embedded page.

The page is available only in the Web / Desktop GUI; there is no agent tool for deletion. Deleting sessions is intentionally a user-only action.

## How to use

1. Archived and ungrouped sessions are already in scope. To clean up a conversation that is in a workspace, archive it from the sidebar session menu first.
2. Open the page and use the **All / Archived / Ungrouped** scope tabs, then search or sort the list. Use the checkboxes (or **删除 / Delete** on one row) to choose sessions.
3. Review the confirmation panel: the impact summary gives the number of root sessions, related sessions, and estimated space to free. Hidden selections from other filters are marked in the full list.
4. Tick **我确认永久删除所选会话及其子会话，且知道无法恢复 / I understand…** and choose **永久删除 / Delete permanently**.

An archived session can still be a live Agent in the running DSH process: archiving hides the session but does not close its write handle. DSH 0.4's official `deleteSession()` cannot release that handle, and the plugin does not bypass the API or edit files directly. If a session is otherwise still active, already gone, grouped and unarchived, or cannot be removed by the current session store, the page reports that failure and keeps the remaining sessions in the list.

### If a listed session is still in use

Rows marked **In use by DSH / 当前进程占用** cannot be selected or deleted. The mark also appears when only a child session is live, because deleting the root would still fail on that child's write handle.

1. Fully quit DeepSeek Harness, including any tray or background process, then reopen it. Restarting releases the old process's live session handles while keeping the archive records.
2. Do **not** reopen the session you want to remove.
3. Go directly to **Settings → Session cleanup**, tick the session, confirm, and delete it. If the **In use** tag is gone after the restart, the handle was released and the official deletion can proceed.

If the page shows an unknown-usage warning instead of the normal list, it could not read the live store. Refresh the page; if the warning persists, fully quit and reopen DeepSeek Harness.

### Stale sidebar conversations

A conversation whose session files were already removed (for example by an older deletion path or manual cleanup) can remain visible under **Ungrouped** if the already-loaded client still holds its cached summary and title. The Host itself no longer lists such ids in the session list. The cleanup page detects these cache-only ungrouped entries separately from real cleanup candidates and shows a banner with **Clear stale summaries**.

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
- English and Simplified Chinese dictionaries are bundled; other built-in DSH locales fall back to English.

## Install

From GitHub:

```sh
dsh plugin --profile web add https://github.com/baifenzhiyi-cn/dsh-archive-cleanup
```

From npm (after it is published):

```sh
dsh plugin --profile web add dsh-archive-cleanup
```

For local development, open **插件 → 添加插件** (Plugins → Add plugin) and choose this directory, or install the linked directory through the plugin manager. The package has no build step.

## Limitations

- A session still held by the running DSH process cannot be deleted until DSH is fully restarted. This is a current DSH lifecycle limitation: archiving does not close the live Agent, and the official deletion API refuses while its write handle exists. The page flags these sessions, disables their deletion controls, and explains the restart step.
- Subagent and side-chat sessions are only handled through their parent. An orphaned archived child whose parent no longer exists stays outside the cleanup scope.
- Grouped sessions that are not archived are deliberately outside the cleanup scope. Archive them from the sidebar first; they then appear under **Archived** and can be removed here.
- A session whose archive record exists but whose stored session file is missing cannot be deleted through the official API. The page reports how many such records exist and offers to remove the stale archive record; there is no session data left to delete.
- If an already-loaded sidebar still shows rows for sessions that were deleted before this version, the Host reports them as stale cache-only summaries and offers the **Clear stale summaries** action. A page refresh is the fallback if a client misses the removal notification.
- Reclaimable sizes and event counts are aggregated from what the current persistence backend reports for the cleanup set. The size is an estimate of stored session artifacts, not a guarantee of the exact filesystem bytes freed; missing pieces are marked as partial or unknown.
- Titles come from DSH's log-backed title projection. A session without a title is shown as **未命名会话 / Untitled session**.
- The plugin is deliberately Web/Desktop-only. It does not add a slash command or an agent tool.

## Development

```sh
npm test
npm run check
```

Host logic lives in `lib/host.js`; `index.js` only wires the authenticated routes. `client.js` is a plain browser module that registers the Settings page and its navigation icon. `test/host.test.mjs` covers root-only scope, descendant size/event aggregation, live-root and live-child flags, unknown live state, fail-closed workspace reads, deletion eligibility, batch/partial failures, stale archive and stale-summary cleanup, client removal events, and the route boundary. `test/client.test.mjs` verifies client registration, copy dictionaries, and that every referenced copy key exists.

## License

MIT

---

# 会话清理（原「归档删除」）

「会话清理」在设置中增加一个独立页面，用来查看并永久删除**已归档会话**和**未分组的会话**，并清理已经丢失的会话留下的失效侧栏摘要。原名为「归档删除」。它是一个仅在本机运行的小插件，由 Host 半边和 Web UI 半边组成。

## 清理范围

页面只列出**根会话**，条件为以下任一：

- **已归档**：所有已归档根会话，包括没有工作区的已归档会话；
- **未分组**：所有没有被任何工作区登记的根会话，无论是否已归档。

已分组且未归档的会话不会列出，Host 删除路由也会拒绝。子智能体和侧边对话子会话**永远不会单独成行**，即使它们已归档；它们会计入父会话的数量，并随父会话一起删除。

页面顶部的范围标签提供 **全部**（去重后的并集）、**已归档**（所有已归档根会话）和 **未分组**（所有未分组根会话，包括已归档的未分组会话）。因此「已归档」与「未分组」可能重叠：一个既已归档又没有工作区的会话会在两个范围中都出现，并同时带有 **已归档** 与 **未分组** 标签。存在重叠时页面会显示一行提示，避免把两个标签的数量误当成互斥集合。

## 功能

- 列出已归档和未分组的根会话，包括标题、工作区或路径、创建时间、子会话数量，以及清理集合合计。
- 显示每个清理集合的**大小**和**事件数**：根会话加上会随它一起删除的全部子智能体与侧边对话后代。大小来自会话存储报告的实际会话工件大小，是估算值；缺失部分会明确标记。存在仅 live 的后代或占用状态读取失败时，不会把这些数字当作完整值。
- 可用 **全部 / 已归档 / 未分组** 标签切换范围；按标题、工作区、路径或会话 ID 搜索；按最新、最早或占用最大排序（占用按清理集合合计）。
- 用标签标明范围与状态：**已归档**、**未分组**、**当前进程占用**，以及子会话数量。
- 显示列表最近一次刷新的时间。窗口重新获得焦点或重新可见时，会静默复查当前进程占用状态（最多每 15 秒一次），这样在其他窗口释放会话后，无需重新打开页面就能解除禁用。
- 只要根会话或其任意后代仍被当前 DSH 进程持有，该行就会标为 **当前进程占用**，禁用复选框和删除按钮。若无法读取当前进程的占用状态，页面会显示警告并禁用全部删除，而不是默认假设不存在占用。
- 选择栏汇总已选根会话数、将连带删除的子会话数、预计释放空间，以及有多少已选项不在当前搜索/范围结果中。有选择时始终提供 **清空选择** 按钮。
- 支持单条删除和多选批量删除，显示进度，并向屏幕阅读器播报进度。
- 删除前必须勾选确认项，之后 **永久删除** 按钮才可用。确认面板会显示影响摘要（根会话数、连带子会话数、预计释放空间）和完整的已选根会话列表——不在当前筛选结果中的项会明确标出——并列出每项的子会话数量与合计大小。
- 只调用 DSH 官方 `workspaceRegistry.deleteSession()`，由它清理存储历史、工作区/归档/置顶引用，以及所选会话的子智能体与侧边对话子会话。
- 删除成功后会同时移除对应 ID 的投影缓存，并发出会话移除通知，让已经打开的侧栏立即去掉这些行，而不是继续保留失效摘要。
- 会检测**失效的未分组会话摘要**：投影缓存中存在，但会话存储、运行会话、工作区和归档集合中都不存在的 ID。它们正是会话文件已经消失、却仍可能显示在「未分组」里且无法删除的旧对话。页面会显示数量并提供 **清理失效会话缓存**，只移除这些派生缓存并通知已连接的客户端，不会删除任何会话历史。
- 当归档记录对应的会话文件已不存在时，可一键 **清理失效归档记录**：只对归档中且会话存储/运行会话均不存在的 ID 调用 `workspaceRegistry.unarchiveSession()`，不删除任何数据，也不会移出真实会话。
- 当仍残留失效的未分组投影缓存时，可一键 **清理失效会话缓存**：Host 会再次核对会话存储、运行会话、工作区和归档记录，然后删除派生的缓存行并通知客户端；不删除任何数据。
- Host 路由注册在 DSH 已鉴权的 `connection.fetch` 通道（`/api`）上，只接受 owner；不注册无鉴权网页路由，也不发起外部网络请求。

## 在哪里找到

1. 打开 **设置 → 会话清理**。
2. 或者在 **插件** 页选中 **会话清理**，用该组合包行的 **配置** 控件打开内嵌设置页。

该页面只在 Web / 桌面端 GUI 中提供；不提供 Agent 工具。删除会话有意设计为用户本人操作。

## 使用步骤

1. 已归档会话和未分组会话都会自动进入范围。工作区内的会话可以先在侧栏会话菜单中归档。
2. 打开页面，用顶部的 **全部 / 已归档 / 未分组** 范围标签切换视图，搜索或排序列表，用复选框（或单行的 **删除** 按钮）选择要清理的会话。
3. 在确认面板核对影响摘要（根会话数、连带子会话数、预计释放空间）；被其他筛选隐藏的已选项也会在完整列表中明确标出。
4. 勾选 **我确认永久删除所选会话及其子会话，且知道无法恢复**，然后点击 **永久删除**。

归档并不等于关闭会话：一个已归档会话可能仍是当前 DSH 进程中的运行中 Agent，继续持有写句柄。DSH 0.4 的官方 `deleteSession()` 无法释放这个写句柄；本插件不会绕过官方接口或直接改文件。如果会话因其他原因仍在运行、已经不存在、属于已分组未归档会话，或当前会话存储不支持删除，页面会显示失败原因，并保留其余列表项。

### 如果列表中的会话显示“当前进程占用”

标为 **当前进程占用** 的行不能勾选或删除。即使只有某个子会话仍在运行，父行也会带上这个标记，因为删除父会话时同样会在该子会话的写句柄上失败。

1. 完全退出 DeepSeek Harness（包括托盘或后台进程），再重新打开。重启会释放旧进程持有的运行会话句柄，归档记录会保留。
2. **不要**重新打开要删除的会话。
3. 直接进入 **设置 → 会话清理**，勾选该会话、确认并删除。如果重启后该标签消失，说明写句柄已释放，可以正常删除。

如果页面显示的是“占用状态未知”的警告而不是正常列表，说明读取运行会话失败。请刷新页面；若警告仍在，请完全退出并重新启动 DeepSeek Harness。

### 侧栏里残留的旧对话

如果某个对话的会话文件早已被删除（例如旧版本删除路径或手动清理），而已加载的客户端仍保留它的摘要和标题，它就会继续显示在 **未分组** 下。Host 的会话列表本身已经不含这些 ID。清理页会把这类“仅剩缓存”的未分组条目与真正的待清理会话分开检测，并显示提示和 **清理失效会话缓存** 按钮。

清理只会删除这些已确认缺失 ID 的派生投影缓存行，并通知已连接客户端移除旧行；不会删除任何会话文件、历史或真实会话。清理后的反馈会提示侧栏通常会自动更新，若某个窗口仍显示旧行，刷新该窗口即可；完整列表刷新以 Host 列表为准，会自动丢掉不存在的条目。

## 安全与数据

- **永久删除**：不会进入回收站，也无法恢复。
- **范围受限**：删除路由每次请求都会在 Host 重新核对当前注册表状态。只接受仍然存在的已归档根会话或未分组根会话；已分组未归档会话、所有子智能体/侧边对话子会话（无论是否归档），以及不存在的 ID 都会被拒绝，即使有人直接发请求也一样。资格检查在调用官方接口前完成，但并非与删除原子化；DSH 的删除调用本身不会重新校验工作区或归档成员关系。
- **包含子会话**：删除已归档或未分组的根会话时，会连同其 `subagent` 与 `side` 子会话一起删除，与 DSH 自己的删除集一致。影响摘要和每行数量会显示将连带删除多少会话。普通 fork 和 rewind 会话不算作子会话，也不会作为副作用被删除。
- **不向外部传输**：标题和元数据都从本机 DSH 服务读取，插件不会上传任何内容，也没有 DSH 宿主包之外的依赖。
- **不直接改文件**：不修改 DSH 设置，不直接操作会话文件。
- **清理失效摘要不破坏数据**：只删除已确认不在会话存储、运行会话和工作区中的 ID 所对应的派生投影缓存行，然后通知客户端这些摘要已移除；不会触碰任何真实会话数据。
- **删除通知**：正常删除现在也会清理被删集合的投影缓存行并发出移除通知，因此侧栏与清理页不需要重启就能保持一致。

## 兼容性

- DSH `>=0.4.0-rc.1 <0.5.0-0`
- Node.js `>=22.19.0`
- 使用已安装的 `workspaceRegistry`、`sessionPersistence`、`sessionQuery`、`sessions`、`sessionProjectionCache`、`connection` 服务；UI 使用标准 `settings.section` 与 `settings.section.icon` 插槽及客户端 locale 服务。
- 内置英文与简体中文字典；其他 DSH 界面语言会回退到英文。

## 安装

从 GitHub 安装：

```sh
dsh plugin --profile web add https://github.com/baifenzhiyi-cn/dsh-archive-cleanup
```

发布到 npm 后：

```sh
dsh plugin --profile web add dsh-archive-cleanup
```

本地开发时，在 **插件 → 添加插件** 中选择本目录，或通过插件管理器安装该目录；无需构建步骤。

## 限制

- 已归档或未分组的会话如果仍被当前 DSH 进程持有写句柄，必须完全重启 DSH 后才能删除。这是当前 DSH 生命周期限制：归档不会关闭运行中的 Agent，而官方删除接口在写句柄存在时会拒绝删除；页面会提前标记、禁用该行及关联行的删除控件，并说明重启步骤。
- 子智能体和侧边对话会话只能通过父会话处理。如果父会话已经不存在、自身却仍归档的孤儿子会话，不在清理范围内。
- 未归档且已分组的会话有意不在清理范围内。需要删除时可先在侧栏归档，再回到本页清理。
- 归档记录存在但对应会话文件已丢失时，官方 API 无法删除；页面会提示这类记录的数量，并提供“清理失效归档记录”按钮将其移出归档。
- 如果在旧版本删除过会话，已加载的侧栏可能仍保留旧行；Host 会把这些仅剩缓存的未分组摘要报告为失效记录，并提供“清理失效会话缓存”按钮。若某个客户端错过移除通知，刷新页面即可。
- 可释放大小和事件数由当前持久化后端报告的清理集合数据聚合而来。大小是对会话工件大小的估算，不等同于文件系统实际释放的精确字节数；缺失部分会标记为部分未知或未知。
- 标题来自 DSH 的会话日志标题投影；没有标题的会话显示为 **未命名会话**。
- 仅支持 Web / 桌面端；不提供斜杠命令或 Agent 工具。

## 开发

```sh
npm test
npm run check
```

Host 逻辑在 `lib/host.js`，`index.js` 只负责接入已鉴权路由；`client.js` 是注册设置页和导航图标的浏览器模块。测试覆盖根会话范围、后代大小/事件聚合、根/子会话占用传播、占用状态未知、工作区读取失败时的 fail-closed、删除资格、批量与部分失败、失效归档与失效摘要清理、客户端移除事件、路由边界、客户端注册和双语字典键一致性。

## 许可

MIT
