/**
 * Browser half of dsh-session-cleaner.
 *
 * Contributes:
 *   - `sidebar.panellist` launcher (below Plugins) + `sidebar.panellist.trailing` count
 *   - `main` keyed panel (`session-cleaner`) with stats, filters, search, sorting,
 *     pagination, subagent tree expansion, batch archive/unarchive/delete,
 *     measured progress, and failure retry
 *   - `shell.overlay` confirmation / progress / result dialogs
 *
 * No Harness Client package is imported at runtime; React comes from the
 * browser module table and styling uses only `--dsw-alias-*` theme tokens.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-cleaner',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } = React;

    const NS = 'dsh-session-cleaner';
    const PANEL_ID = 'session-cleaner';
    const ROUTE = '/dsh-session-cleaner';
    const CLIENT_CHUNK = 50;

    const zh = {
      'panel': '会话清理',
      'title': '会话清理',
      'intro': '集中浏览、筛选、归档和批量删除会话，支持已归档会话与子智能体层级清理。默认移入系统回收站。',
      'refresh': '刷新',
      'loading': '正在读取会话清单…',
      'loadError': '会话清单加载失败',
      'retry': '重试',
      'engine.reference': '删除引擎：dsh-delete-session',
      'engine.builtin': '删除引擎：内置安全模式',
      'stat.all': '全部会话',
      'stat.active': '活跃会话',
      'stat.archived': '已归档',
      'stat.subagents': '子智能体',
      'stat.orphans': '孤立子智能体',
      'stat.blank': '空白会话',
      'tab.all': '全部',
      'tab.active': '活跃',
      'tab.archived': '已归档',
      'tab.subagents': '子智能体',
      'tab.orphans': '孤立子智能体',
      'tab.blank': '空白',
      'search.placeholder': '搜索标题、ID、路径或子智能体…',
      'filter.workspace': '全部工作区',
      'filter.noWorkspace': '未分组',
      'sort.updatedDesc': '最近活跃优先',
      'sort.updatedAsc': '最早活跃优先',
      'sort.createdDesc': '最新创建优先',
      'sort.sizeDesc': '占用空间最大',
      'sort.eventsDesc': '事件数最多',
      'sort.titleAsc': '按标题排序',
      'sort.label': '排序方式',
      'selectPage': '全选本页',
      'close': '关闭',
      'eventsUnit': '{count} 事件',
      'recycle.label': '移入回收站',
      'recycle.hint': '关闭后将永久删除，无法恢复',
      'cascade.label': '级联子智能体',
      'cascade.hint': '删除父会话时一并删除其所有子智能体',
      'bulk.selected': '已选 {count} 个',
      'bulk.clear': '清除选择',
      'bulk.selectFiltered': '全选筛选结果 ({count})',
      'bulk.archive': '归档',
      'bulk.unarchive': '取消归档',
      'bulk.delete': '删除所选',
      'col.session': '会话',
      'col.workspace': '工作区 / 路径',
      'col.children': '子智能体',
      'col.updated': '最近活跃',
      'col.size': '大小 / 事件',
      'col.actions': '操作',
      'badge.current': '当前',
      'badge.running': '运行中',
      'badge.archived': '已归档',
      'badge.blank': '空白',
      'badge.orphan': '孤立',
      'badge.subagent': '子智能体',
      'badge.side': '分叉',
      'badge.pinned': '已置顶',
      'badge.unsaved': '未落盘',
      'untitled': '未命名会话',
      'newSession': '新会话',
      'noWorkspace': '未分组',
      'noChildren': '无子智能体',
      'expand.children': '展开 {count} 个子智能体',
      'collapse.children': '收起子智能体',
      'action.open': '打开会话',
      'action.archive': '归档',
      'action.unarchive': '恢复',
      'action.delete': '删除',
      'action.copyId': '复制会话 ID',
      'empty.title': '没有匹配的会话',
      'empty.hint': '尝试切换分类、清除搜索关键词或调整工作区筛选。',
      'pagination.total': '共 {count} 个主会话',
      'pagination.matched': '（命中 {count} 个会话）',
      'pagination.perPage': '{size} 条/页',
      'pagination.prev': '上一页',
      'pagination.next': '下一页',
      'pagination.jump': '跳至',
      'pagination.page': '页',
      'dialog.delete.title': '确认删除会话',
      'dialog.delete.desc': '将删除 {roots} 个会话{extra}。此操作会清理会话日志、缓存与工作区记录。',
      'dialog.delete.extra': '（含 {count} 个子智能体）',
      'dialog.delete.permanentDesc': '永久删除不可恢复，请谨慎确认。',
      'dialog.delete.recycle': '移入系统回收站（推荐，可恢复）',
      'dialog.delete.permanent': '永久删除（不可恢复）',
      'dialog.delete.includeChildren': '同时删除以下 {count} 个子智能体会话',
      'dialog.delete.runningWarn': '所选会话中有 {count} 个正在运行，删除前将先停止其运行。',
      'dialog.delete.currentWarn': '所选会话包含你当前正在查看的会话，删除后当前对话将无法继续。',
      'dialog.delete.ackCurrent': '我了解当前打开的会话也会被删除',
      'dialog.delete.quarantine': '同时将该会话产出的文件移入隔离区（可恢复）',
      'dialog.delete.quarantineSkipGit': '跳过 Git 仓库内的文件',
      'dialog.delete.confirm': '确认删除 ({count})',
      'dialog.delete.cancel': '取消',
      'dialog.delete.more': '展开全部 {count} 项',
      'dialog.delete.less': '收起列表',
      'dialog.archiveActive.title': '会话仍在运行',
      'dialog.archiveActive.desc': '{count} 个会话正在运行或等待输入，无法直接归档。是否停止其运行并归档？',
      'dialog.archiveActive.confirm': '停止并归档',
      'progress.deleting': '正在安全删除会话…',
      'progress.working': '正在处理，请稍候…',
      'progress.detail': '已完成 {done} / {total}',
      'result.title': '批量操作完成',
      'result.deleted': '成功删除 {ok} 个会话',
      'result.archived': '成功归档 {ok} 个会话',
      'result.unarchived': '成功恢复 {ok} 个会话',
      'result.failed': '{count} 个失败',
      'result.retryFailed': '重试失败项 ({count})',
      'result.close': '完成',
      'result.recycleNote': '已移入回收站或 DSH 暂存目录，可从系统回收站恢复。',
      'notice.archived': '已归档 {count} 个会话',
      'notice.unarchived': '已恢复 {count} 个会话',
      'notice.copied': '已复制会话 ID',
      'subagent.oneShot': '一次性',
      'subagent.continuable': '可持续',
      'bulk.outsideFilter': '含 {count} 个当前筛选外的会话',
      'bulk.keepFiltered': '仅保留当前筛选',
      'dialog.delete.childrenHint': '可逐个取消勾选以保留特定子智能体',
      'result.quarantine': '已隔离 {count} 个产出文件',
      'result.quarantineFailed': '{count} 个产出文件隔离失败',
      'error.busy': '会话仍被占用，请稍后重试',
      'error.not-found': '会话已不存在',
      'error.verify-failed': '会话文件清理未完全完成',
      'error.self-delete': '为保护当前任务，已拒绝删除调用者自身会话',
      'error.invalid': '会话 ID 无效',
    };

    const en = {
      'panel': 'Session cleaner',
      'title': 'Session cleaner',
      'intro': 'Browse, filter, archive, and batch-delete sessions, including archived conversations and subagent trees. Moves to the system trash by default.',
      'refresh': 'Refresh',
      'loading': 'Loading session inventory…',
      'loadError': 'Failed to load sessions',
      'retry': 'Retry',
      'engine.reference': 'Engine: dsh-delete-session',
      'engine.builtin': 'Engine: built-in safe mode',
      'stat.all': 'All sessions',
      'stat.active': 'Active',
      'stat.archived': 'Archived',
      'stat.subagents': 'Subagents',
      'stat.orphans': 'Orphaned',
      'stat.blank': 'Blank',
      'tab.all': 'All',
      'tab.active': 'Active',
      'tab.archived': 'Archived',
      'tab.subagents': 'Subagents',
      'tab.orphans': 'Orphaned',
      'tab.blank': 'Blank',
      'search.placeholder': 'Search title, ID, path, or subagent…',
      'filter.workspace': 'All workspaces',
      'filter.noWorkspace': 'Ungrouped',
      'sort.updatedDesc': 'Recently active',
      'sort.updatedAsc': 'Oldest active',
      'sort.createdDesc': 'Newest created',
      'sort.sizeDesc': 'Largest size',
      'sort.eventsDesc': 'Most events',
      'sort.titleAsc': 'Title A–Z',
      'sort.label': 'Sort by',
      'selectPage': 'Select this page',
      'close': 'Close',
      'eventsUnit': '{count} events',
      'recycle.label': 'Move to trash',
      'recycle.hint': 'When off, sessions are permanently deleted',
      'cascade.label': 'Include subagents',
      'cascade.hint': 'Delete all subagent descendants along with their parent',
      'bulk.selected': '{count} selected',
      'bulk.clear': 'Clear selection',
      'bulk.selectFiltered': 'Select filtered ({count})',
      'bulk.archive': 'Archive',
      'bulk.unarchive': 'Unarchive',
      'bulk.delete': 'Delete selected',
      'col.session': 'Session',
      'col.workspace': 'Workspace / path',
      'col.children': 'Subagents',
      'col.updated': 'Last active',
      'col.size': 'Size / events',
      'col.actions': 'Actions',
      'badge.current': 'Current',
      'badge.running': 'Running',
      'badge.archived': 'Archived',
      'badge.blank': 'Blank',
      'badge.orphan': 'Orphaned',
      'badge.subagent': 'Subagent',
      'badge.side': 'Fork',
      'badge.pinned': 'Pinned',
      'badge.unsaved': 'Not flushed',
      'untitled': 'Untitled session',
      'newSession': 'New session',
      'noWorkspace': 'Ungrouped',
      'noChildren': 'No subagents',
      'expand.children': 'Expand {count} subagents',
      'collapse.children': 'Collapse subagents',
      'action.open': 'Open session',
      'action.archive': 'Archive',
      'action.unarchive': 'Unarchive',
      'action.delete': 'Delete',
      'action.copyId': 'Copy session ID',
      'empty.title': 'No matching sessions',
      'empty.hint': 'Try another tab, clear the search query, or change the workspace filter.',
      'pagination.total': '{count} root session(s)',
      'pagination.matched': ' ({count} sessions matched)',
      'pagination.perPage': '{size} / page',
      'pagination.prev': 'Previous',
      'pagination.next': 'Next',
      'pagination.jump': 'Go to',
      'pagination.page': '',
      'dialog.delete.title': 'Delete sessions?',
      'dialog.delete.desc': 'This will delete {roots} session(s){extra}, removing their logs, caches, and workspace accounting.',
      'dialog.delete.extra': ' (including {count} subagents)',
      'dialog.delete.permanentDesc': 'Permanent deletion cannot be undone.',
      'dialog.delete.recycle': 'Move to system trash (recommended, recoverable)',
      'dialog.delete.permanent': 'Delete permanently (cannot be undone)',
      'dialog.delete.includeChildren': 'Also delete the following {count} subagent sessions',
      'dialog.delete.runningWarn': '{count} selected session(s) are running and will be stopped first.',
      'dialog.delete.currentWarn': 'The selection includes the session you are currently viewing. That conversation will no longer be available.',
      'dialog.delete.ackCurrent': 'I understand the currently open session will be deleted',
      'dialog.delete.quarantine': 'Also quarantine files produced by this session (recoverable)',
      'dialog.delete.quarantineSkipGit': 'Skip files inside Git repositories',
      'dialog.delete.confirm': 'Delete ({count})',
      'dialog.delete.cancel': 'Cancel',
      'dialog.delete.more': 'Show all {count} items',
      'dialog.delete.less': 'Show less',
      'dialog.archiveActive.title': 'Sessions are still running',
      'dialog.archiveActive.desc': '{count} session(s) are running or waiting for input and cannot be archived directly. Stop their work and archive them?',
      'dialog.archiveActive.confirm': 'Stop and archive',
      'progress.deleting': 'Safely deleting sessions…',
      'progress.working': 'Working, please wait…',
      'progress.detail': '{done} / {total} completed',
      'result.title': 'Batch operation finished',
      'result.deleted': 'Deleted {ok} session(s)',
      'result.archived': 'Archived {ok} session(s)',
      'result.unarchived': 'Unarchived {ok} session(s)',
      'result.failed': '{count} failed',
      'result.retryFailed': 'Retry failed ({count})',
      'result.close': 'Done',
      'result.recycleNote': 'Deleted sessions were moved to the system trash or the DSH staging folder.',
      'notice.archived': 'Archived {count} session(s)',
      'notice.unarchived': 'Unarchived {count} session(s)',
      'notice.copied': 'Session ID copied',
      'subagent.oneShot': 'one-shot',
      'subagent.continuable': 'continuable',
      'bulk.outsideFilter': '{count} selected outside this filter',
      'bulk.keepFiltered': 'Keep only filtered',
      'dialog.delete.childrenHint': 'Uncheck individual subagents to keep them',
      'result.quarantine': 'Quarantined {count} produced file(s)',
      'result.quarantineFailed': '{count} file(s) failed to quarantine',
      'error.busy': 'Session is still busy; please retry shortly',
      'error.not-found': 'Session no longer exists',
      'error.verify-failed': 'Session files were not fully removed',
      'error.self-delete': 'Refused to delete the calling session itself',
      'error.invalid': 'Invalid session ID',
    };

    // --- tiny helpers ---------------------------------------------------------

    const bareId = (id) => (typeof id === 'string' && id.startsWith('session-') ? id.slice(8) : id);
    const sameId = (a, b) => typeof a === 'string' && typeof b === 'string' && bareId(a) === bareId(b);
    const shortId = (id) => {
      const raw = bareId(String(id || ''));
      return raw.length > 12 ? `${raw.slice(0, 8)}…${raw.slice(-4)}` : raw;
    };
    const fill = (template, vars) => String(template).replace(/\{(\w+)\}/g, (_, key) => String(vars?.[key] ?? ''));

    function formatBytes(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—';
      if (value < 1024) return `${value} B`;
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10240 ? 1 : 0)} KB`;
      if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(value < 10485760 ? 1 : 0)} MB`;
      return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    function formatTime(ts, locale) {
      if (typeof ts !== 'number' || ts <= 0) return '—';
      const diff = Date.now() - ts;
      const rtf = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', { numeric: 'auto' });
      if (diff >= 0 && diff < 60_000) return rtf.format(-Math.max(1, Math.floor(diff / 1000)), 'second');
      if (diff >= 0 && diff < 3_600_000) return rtf.format(-Math.floor(diff / 60_000), 'minute');
      if (diff >= 0 && diff < 86_400_000) return rtf.format(-Math.floor(diff / 3_600_000), 'hour');
      if (diff >= 0 && diff < 7 * 86_400_000) return rtf.format(-Math.floor(diff / 86_400_000), 'day');
      try {
        return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', {
          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }).format(new Date(ts));
      } catch {
        return new Date(ts).toLocaleString();
      }
    }

    async function api(path, body) {
      const response = await fetch(`${ROUTE}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      });
      let data = {};
      try { data = await response.json(); } catch { /* keep {} */ }
      if (!response.ok || data.ok === false) {
        const error = new Error(data.error || `HTTP ${response.status}`);
        error.code = data.code || 'http';
        error.status = response.status;
        throw error;
      }
      return data;
    }

    // --- inline icons ---------------------------------------------------------

    function svg(paths, size = 16, extra) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { flex: 'none', display: 'block' }, ...extra,
      }, ...paths);
    }
    const p = (d, key) => h('path', { key, d });
    const ICONS = {
      refresh: (s) => svg([p('M13.5 8a5.5 5.5 0 0 1-9.7 3.5M2.5 8a5.5 5.5 0 0 1 9.7-3.5', 'a'), p('M12.4 2.2v2.5h2.5M3.6 13.8v-2.5H1.1', 'b')], s),
      search: (s) => svg([h('circle', { key: 'c', cx: 7, cy: 7, r: 4.2 }), p('m10.2 10.2 3.1 3.1', 'l')], s),
      trash: (s) => svg([p('M2.5 4h11M6 4V2.5h4V4M3.8 4l.6 9.2a1 1 0 0 0 1 .8h5.2a1 1 0 0 0 1-.8l.6-9.2M6.5 7v4M9.5 7v4', 'a')], s),
      archive: (s) => svg([p('M2 3.5h12v2.5H2zM3.2 6v6.2a.8.8 0 0 0 .8.8h8a.8.8 0 0 0 .8-.8V6M6.2 8.5h3.6', 'a')], s),
      unarchive: (s) => svg([p('M2 3.5h12v2.5H2zM3.2 6v6.2a.8.8 0 0 0 .8.8h8a.8.8 0 0 0 .8-.8V6M8 11V7.8m0 0-1.6 1.6M8 7.8l1.6 1.6', 'a')], s),
      chevronRight: (s) => svg([p('m6 3.5 4.5 4.5L6 12.5', 'a')], s),
      chevronDown: (s) => svg([p('m3.5 6 4.5 4.5L12.5 6', 'a')], s),
      open: (s) => svg([p('M6.5 3H3v10h10V9.5M9 3h4v4M13 3 7.5 8.5', 'a')], s),
      alert: (s) => svg([p('M8 2.2 14.5 13.5H1.5L8 2.2ZM8 6.2v3.3M8 11.2v.1', 'a')], s),
      close: (s) => svg([p('m4 4 8 8M12 4l-8 8', 'a')], s),
      bot: (s) => svg([p('M8 2v2M4.5 4h7A1.5 1.5 0 0 1 13 5.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 10.5v-5A1.5 1.5 0 0 1 4.5 4ZM5.8 7.2v1M10.2 7.2v1M6 11v1.5M10 11v1.5', 'a')], s),
      folder: (s) => svg([p('M1.8 4.2a1 1 0 0 1 1-1h3l1.3 1.6h6.1a1 1 0 0 1 1 1v5.7a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1V4.2Z', 'a')], s),
      copy: (s) => svg([p('M5.5 5.5h7v8h-7zM3 10.5V2.5h7', 'a')], s),
    };
    const Icon = ({ name, size = 16 }) => (ICONS[name] ? ICONS[name](size) : null);

    function PanelGlyph({ size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { display: 'block' },
      },
        h('path', { d: 'M2.5 6.2h11l-1 6.3a1 1 0 0 1-1 .85h-7a1 1 0 0 1-1-.85l-1-6.3Z' }),
        h('path', { d: 'M1.8 5.5h12.4M8 1.6v3.2m0 0 1.4-1.4M8 4.8 6.6 3.4' }),
        h('path', { d: 'M6.2 9.2h3.6' }));
    }

    // --- reusable controls ----------------------------------------------------

    function Checkbox({ checked, indeterminate = false, onChange, label, ariaLabel, disabled = false, className = '' }) {
      const ref = useRef(null);
      useEffect(() => {
        if (ref.current) ref.current.indeterminate = Boolean(indeterminate && !checked);
      }, [checked, indeterminate]);
      const accessibleName = ariaLabel || (typeof label === 'string' ? label : undefined);
      return h('label', { className: `dsc-checkbox ${className}`, onClick: (event) => event.stopPropagation() },
        h('span', { className: 'dsc-checkbox-control' },
          h('input', {
            ref, type: 'checkbox', checked: Boolean(checked), disabled,
            'aria-label': accessibleName,
            onChange: (event) => onChange?.(event.target.checked),
          }),
          h('svg', { className: 'dsc-checkbox-mark', viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: 'm2.2 6.2 2.4 2.4 5.2-5.2' })),
          h('span', { className: 'dsc-checkbox-dash', 'aria-hidden': true })),
          label !== undefined && label !== null && label !== false && label !== ''
            ? h('span', { className: 'dsc-checkbox-label' }, label)
            : null);
    }

    function Switch({ checked, onChange, label, disabled = false }) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false',
        'aria-label': label, disabled, className: 'dsc-switch',
        onClick: (event) => { event.stopPropagation(); onChange?.(!checked); },
      }, h('span', { className: 'dsc-switch-thumb', 'aria-hidden': true }));
    }

    function Button({ variant = 'outline', size = 'md', icon, children, className = '', ...rest }) {
      return h('button', {
        type: 'button',
        className: `dsc-button dsc-button-${variant} dsc-button-${size} ${className}`,
        ...rest,
      }, icon ? h('span', { className: 'dsc-button-icon', 'aria-hidden': true }, h(Icon, { name: icon, size: size === 'sm' ? 14 : 16 })) : null, children);
    }

    function Badge({ tone = 'neutral', children, title }) {
      return h('span', { className: `dsc-badge dsc-badge-${tone}`, title }, children);
    }

    function sessionTitle(row, t) {
      if (row.blank) return t('newSession');
      return row.title || row.subagentLabel || row.subagentName || t('untitled');
    }

    // --- styles ---------------------------------------------------------------

    const CSS = `
.dsc-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 0 clamp(16px, 3vw, 40px);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}
.dsc-page *, .dsc-page *::before, .dsc-page *::after,
.dsc-overlay *, .dsc-overlay *::before, .dsc-overlay *::after { box-sizing: border-box; }
.dsc-page-inner {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  min-height: 0;
  flex: 1;
}
.dsc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px 16px;
  padding-top: calc(24px + var(--dsh-frame-top-clearance, 0px));
}
.dsc-title { margin: 0; font-size: 20px; font-weight: 500; line-height: 28px; }
.dsc-intro { margin: 4px 0 0; max-width: 720px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsc-head-side { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsc-engine { font-size: 12px; color: var(--dsw-alias-label-tertiary); }

.dsc-stats {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}
.dsc-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
  padding: 8px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsc-stat-value { font-size: 20px; font-weight: 600; line-height: 26px; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsc-stat-label { font-size: 12px; line-height: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsc-stat[data-active='true'] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.dsc-stat[data-tone='warn'] .dsc-stat-value { color: var(--dsw-alias-state-warn-primary); }
.dsc-stat[data-tone='muted'] .dsc-stat-value { color: var(--dsw-alias-label-secondary); }
@media (hover: hover) { .dsc-stat:hover { background: var(--dsw-alias-interactive-bg-hover); } }

.dsc-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.dsc-search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 240px;
  min-width: 180px;
  height: 32px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-tertiary);
}
.dsc-search:focus-within { border-color: var(--dsw-alias-state-business-primary); }
.dsc-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; padding: 0; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px;
}
.dsc-search input::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsc-select {
  height: 32px;
  max-width: 200px;
  padding: 0 26px 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.dsc-toolbar-toggles { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-left: auto; }
.dsc-toggle-item { display: inline-flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; white-space: nowrap; }

.dsc-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 3px;
  width: fit-content;
  max-width: 100%;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  border: 0.5px solid var(--dsw-alias-border-l1);
}
.dsc-tab {
  border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary);
  padding: 4px 10px; font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap;
}
.dsc-tab[data-active='true'] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l2); }
.dsc-tab-count { margin-left: 4px; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }

.dsc-bulkbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  min-height: 40px;
  padding: 5px 10px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
}
.dsc-bulk-left, .dsc-bulk-right { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsc-bulk-count { font-weight: 500; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsc-link {
  border: 0; padding: 0; background: none; color: var(--dsw-alias-state-business-primary);
  font: inherit; font-size: 12.5px; cursor: pointer;
}
.dsc-link:hover { text-decoration: underline; }

.dsc-table-wrap {
  flex: 1;
  min-height: 160px;
  overflow: auto;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
}
.dsc-table { width: 100%; min-width: 860px; border-collapse: collapse; table-layout: fixed; }
.dsc-table thead th {
  position: sticky; top: 0; z-index: 1;
  padding: 9px 10px;
  background: var(--dsw-alias-bg-layer-1);
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px; font-weight: 400; text-align: left; white-space: nowrap;
}
.dsc-table tbody td {
  padding: 8px 10px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  vertical-align: middle;
  color: var(--dsw-alias-label-secondary);
}
.dsc-table tbody tr:last-child td { border-bottom: 0; }
.dsc-row { transition: background 80ms ease; }
.dsc-row[data-selected='true'] { background: var(--dsw-alias-interactive-bg-active); }
.dsc-row[data-child='true'] td { background: var(--dsw-alias-bg-base); }
.dsc-row[data-child='true'][data-selected='true'] td { background: var(--dsw-alias-interactive-bg-active); }
@media (hover: hover) {
  .dsc-row:hover td { background: var(--dsw-alias-interactive-bg-hover); }
  .dsc-row-actions { opacity: 0; }
  .dsc-row:hover .dsc-row-actions, .dsc-row:focus-within .dsc-row-actions { opacity: 1; }
}
.dsc-cell-check { width: 34px; text-align: center !important; }
.dsc-cell-session { width: auto; }
.dsc-cell-ws { width: 20%; }
.dsc-cell-children { width: 92px; }
.dsc-cell-time { width: 128px; white-space: nowrap; }
.dsc-cell-size { width: 108px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dsc-cell-actions { width: 118px; text-align: right !important; }
.dsc-session-cell { display: flex; align-items: flex-start; gap: 6px; min-width: 0; }
.dsc-tree-toggle {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 20px; margin-left: -4px; padding: 0; border: 0; border-radius: var(--dsw-radius-xs);
  background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
.dsc-tree-toggle:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsc-tree-spacer { flex: none; width: 14px; }
.dsc-session-main { min-width: 0; flex: 1; }
.dsc-session-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-width: 0; }
.dsc-session-title {
  font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%;
}
.dsc-session-sub {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 1px;
  font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-tertiary);
}
.dsc-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; }
.dsc-ws { display: flex; align-items: center; gap: 5px; min-width: 0; }
.dsc-ws-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }
.dsc-ws-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dsc-children-btn {
  display: inline-flex; align-items: center; gap: 3px; padding: 2px 6px;
  border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm);
  background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.dsc-children-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dsc-children-btn:disabled { opacity: 0.45; cursor: default; border-color: transparent; }
.dsc-row-actions { display: inline-flex; align-items: center; justify-content: flex-end; gap: 2px; transition: opacity 100ms ease; }
@media (hover: none) { .dsc-row-actions { opacity: 1; } }
.dsc-icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--dsw-radius-sm);
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.dsc-icon-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsc-icon-btn-danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); color: var(--dsw-alias-state-error-primary); }
.dsc-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.dsc-badge {
  display: inline-flex; align-items: center; gap: 3px; flex: none;
  padding: 0 5px; height: 18px; border-radius: var(--dsw-radius-xs);
  font-size: 10.5px; line-height: 18px; white-space: nowrap;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l2);
}
.dsc-badge-brand { color: var(--dsw-alias-brand-primary); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-brand-primary); background: transparent; }
.dsc-badge-success { color: var(--dsw-alias-state-success-primary); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-state-success-primary); background: transparent; }
.dsc-badge-warn { color: var(--dsw-alias-state-warn-primary); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-state-warn-primary); background: transparent; }
.dsc-badge-error { color: var(--dsw-alias-state-error-primary); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-state-error-primary); background: transparent; }

.dsc-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 220px; padding: 32px; text-align: center; }
.dsc-empty-title { font-size: 14px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsc-empty-hint { font-size: 12.5px; color: var(--dsw-alias-label-tertiary); }

.dsc-pagination {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 8px 12px; padding-bottom: 16px; color: var(--dsw-alias-label-secondary); font-size: 12.5px;
}
.dsc-pages { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.dsc-page-btn {
  min-width: 28px; height: 28px; padding: 0 6px; border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums;
}
.dsc-page-btn[data-active='true'] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.dsc-page-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.dsc-page-jump { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; }
.dsc-page-jump input {
  width: 48px; height: 28px; padding: 0 4px; text-align: center;
  border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none;
}

.dsc-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 0; border-radius: var(--dsw-radius-md); cursor: pointer;
  font: inherit; color: var(--dsw-alias-label-primary); background: transparent; white-space: nowrap;
}
.dsc-button:disabled { cursor: not-allowed; opacity: 0.45; }
.dsc-button-md { height: 32px; padding: 0 12px; font-size: 13px; }
.dsc-button-sm { height: 28px; padding: 0 9px; font-size: 12px; border-radius: var(--dsw-radius-sm); }
.dsc-button-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.dsc-button-danger { background: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-label-primary-foreground); }
.dsc-button-outline { box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l3); background: transparent; }
.dsc-button-ghost { background: transparent; color: var(--dsw-alias-label-secondary); }
@media (hover: hover) {
  .dsc-button-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
  .dsc-button-danger:hover:not(:disabled) { filter: brightness(1.08); }
  .dsc-button-outline:hover:not(:disabled), .dsc-button-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsc-button:focus-visible, .dsc-icon-btn:focus-visible, .dsc-page-btn:focus-visible, .dsc-tab:focus-visible,
.dsc-stat:focus-visible, .dsc-select:focus-visible, .dsc-link:focus-visible, .dsc-tree-toggle:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsc-checkbox { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.dsc-checkbox-control { position: relative; display: inline-flex; flex: none; }
.dsc-checkbox input {
  appearance: none; box-sizing: border-box; width: 16px; height: 16px; margin: 0;
  border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-1); cursor: inherit;
}
.dsc-checkbox input:checked, .dsc-checkbox input:indeterminate { border-color: var(--dsw-alias-button-primary-fill); background: var(--dsw-alias-button-primary-fill); }
.dsc-checkbox-mark { position: absolute; inset: 0; margin: auto; width: 12px; height: 12px; visibility: hidden; pointer-events: none; color: var(--dsw-alias-label-primary-foreground); }
.dsc-checkbox input:checked:not(:indeterminate) + .dsc-checkbox-mark { visibility: visible; }
.dsc-checkbox-dash { position: absolute; inset: 0; margin: auto; width: 8px; height: 2px; border-radius: 1px; visibility: hidden; pointer-events: none; background: var(--dsw-alias-label-primary-foreground); }
.dsc-checkbox input:indeterminate ~ .dsc-checkbox-dash { visibility: visible; }
.dsc-checkbox input:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }

.dsc-switch {
  box-sizing: border-box; position: relative; flex: 0 0 auto; width: 34px; height: 19px; padding: 2px;
  border: 0; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-border-l3); cursor: pointer;
}
.dsc-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.dsc-switch:disabled { cursor: default; opacity: 0.5; }
.dsc-switch:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.dsc-switch-thumb { display: block; width: 15px; height: 15px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-switch-thumb, var(--dsw-alias-label-primary-foreground)); transition: transform 120ms ease; }
.dsc-switch[aria-checked='true'] .dsc-switch-thumb { transform: translateX(15px); background: var(--dsw-alias-label-primary-foreground); }

.dsc-notice {
  display: flex; align-items: flex-start; gap: 8px; padding: 8px 12px;
  border-radius: var(--dsw-radius-md); font-size: 12.5px; line-height: 19px;
  border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
}
.dsc-notice-success { color: var(--dsw-alias-state-success-primary); }
.dsc-notice-error { color: var(--dsw-alias-state-error-primary); }
.dsc-notice-info { color: var(--dsw-alias-label-secondary); }

.dsc-overlay { pointer-events: auto; position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: max(20px, var(--dsh-frame-overlay-top, 20px)) 20px; }
.dsc-mask { position: absolute; inset: var(--dsh-frame-chrome-top, 0px) 0 0; backdrop-filter: var(--dsw-mask-blur); background: var(--dsw-alias-bg-mask-1); }
.dsc-dialog {
  position: relative; z-index: 1; display: flex; flex-direction: column; gap: 14px;
  width: min(520px, 100%); max-height: 100%; padding: 20px 22px;
  border-radius: var(--dsw-radius-panel, var(--dsw-radius-xl)); background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-prominent); overflow: hidden;
}
.dsc-dialog:focus { outline: none; }
.dsc-dialog-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.dsc-dialog-title { margin: 0; font-size: 16px; font-weight: 500; line-height: 24px; color: var(--dsw-alias-label-primary); display: flex; align-items: center; gap: 8px; }
.dsc-dialog-desc { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.dsc-dialog-body { display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
.dsc-dialog-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding-top: 2px; }
.dsc-callout {
  display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px;
  border-radius: var(--dsw-radius-md); font-size: 12.5px; line-height: 18px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-state-warn-primary);
  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l2);
}
.dsc-callout-error { color: var(--dsw-alias-state-error-primary); }
.dsc-radio-row { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.dsc-radio-row input { accent-color: var(--dsw-alias-brand-primary); margin: 0; }
.dsc-radio-row[data-danger='true'] { color: var(--dsw-alias-state-error-primary); }
.dsc-target-list {
  max-height: 200px; overflow-y: auto; border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1);
}
.dsc-target-row { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); min-width: 0; }
.dsc-target-row:last-child { border-bottom: 0; }
.dsc-target-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 12.5px; }
.dsc-target-meta { flex: none; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dsc-progress-track { width: 100%; height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-3); overflow: hidden; }
.dsc-progress-fill { height: 100%; border-radius: 999px; background: var(--dsw-alias-brand-primary); transition: width 160ms ease; }
.dsc-progress-fill[data-indeterminate='true'] { width: 38% !important; animation: dsc-slide 1.1s ease-in-out infinite alternate; }
@keyframes dsc-slide { from { margin-left: 0; } to { margin-left: 62%; } }
.dsc-failure-list { max-height: 180px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
.dsc-failure-row { padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-state-error-primary); word-break: break-all; }

@media (max-width: 900px) {
  .dsc-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .dsc-toolbar-toggles { margin-left: 0; }
}
@media (max-width: 560px) {
  .dsc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dsc-head { padding-top: calc(16px + var(--dsh-frame-top-clearance, 0px)); }
  .dsc-pagination { justify-content: center; }
}
@media (pointer: coarse) { .dsc-search input { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) {
  .dsc-progress-fill[data-indeterminate='true'] { animation: none; width: 60% !important; }
  .dsc-switch-thumb { transition: none; }
}
`;

    // --- overlay host ---------------------------------------------------------

    function createOverlayBus() {
      let current = null;
      const listeners = new Set();
      return {
        get: () => current,
        set: (next) => { current = next; for (const fn of listeners) fn(); },
        subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      };
    }

    function Modal({ title, icon, onClose, children, footer, busy = false, labelledBy, closeLabel = 'Close' }) {
      const dialogRef = useRef(null);
      const busyRef = useRef(busy);
      const onCloseRef = useRef(onClose);
      busyRef.current = busy;
      onCloseRef.current = onClose;
      const autoId = useId();
      const titleId = labelledBy || autoId;
      useEffect(() => {
        const node = dialogRef.current;
        if (!node) return undefined;
        const previouslyFocused = document.activeElement;
        const initial = node.querySelector('input:not(:disabled), button:not(:disabled), select:not(:disabled)');
        if (initial && initial !== node) initial.focus();
        else node.focus();
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busyRef.current) {
            event.stopPropagation();
            onCloseRef.current?.();
            return;
          }
          if (event.key !== 'Tab') return;
          const focusables = node.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])');
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        };
        node.addEventListener('keydown', onKeyDown);
        return () => {
          node.removeEventListener('keydown', onKeyDown);
          if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
            try { previouslyFocused.focus(); } catch { /* detached */ }
          }
        };
      }, []);

      return h('div', { className: 'dsc-overlay', role: 'presentation' },
        h('div', { className: 'dsc-mask', onClick: busy ? undefined : onClose, 'aria-hidden': true }),
        h('div', {
          ref: dialogRef, className: 'dsc-dialog', role: 'dialog', 'aria-modal': true,
          'aria-labelledby': titleId, tabIndex: -1,
        },
          h('div', { className: 'dsc-dialog-head' },
            h('h2', { id: titleId, className: 'dsc-dialog-title' },
              icon ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)', display: 'inline-flex' } }, h(Icon, { name: icon, size: 18 })) : null,
              title),
            !busy && h('button', { type: 'button', className: 'dsc-icon-btn', 'aria-label': closeLabel, onClick: onClose }, h(Icon, { name: 'close', size: 15 }))),
          children,
          footer ? h('div', { className: 'dsc-dialog-foot' }, footer) : null));
    }

    // --- delete confirmation dialog -------------------------------------------

    function DeleteDialog({ dialog, rowsById, t, locale, busy, onCancel, onConfirm }) {
      const [recycle, setRecycle] = useState(dialog.recycle);
      const [ackCurrent, setAckCurrent] = useState(false);
      const [includeChildren, setIncludeChildren] = useState(dialog.includeChildren);
      const [excludedChildren, setExcludedChildren] = useState(() => new Set());
      const [quarantine, setQuarantine] = useState(false);
      const [skipGit, setSkipGit] = useState(true);

      const roots = useMemo(() => dialog.ids.map((id) => rowsById.get(id)).filter(Boolean), [dialog.ids, rowsById]);
      const allDescendants = useMemo(() => {
        const seen = new Set(dialog.ids.map(bareId));
        const list = [];
        for (const row of roots) {
          for (const childId of row.descendantIds || []) {
            const key = bareId(childId);
            if (seen.has(key)) continue;
            seen.add(key);
            const child = rowsById.get(childId);
            if (child) list.push(child);
          }
        }
        return list;
      }, [dialog.ids, rowsById, roots]);
      const pickedDescendants = includeChildren
        ? allDescendants.filter((row) => !excludedChildren.has(bareId(row.id)))
        : [];
      const totalCount = roots.length + pickedDescendants.length;
      const runningCount = roots.filter((row) => row.running).length + pickedDescendants.filter((row) => row.running).length;
      const hasCurrent = dialog.currentId
        ? roots.some((row) => sameId(row.id, dialog.currentId)) || pickedDescendants.some((row) => sameId(row.id, dialog.currentId))
        : false;
      const canSubmit = !busy && totalCount > 0 && (!hasCurrent || ackCurrent);
      const canQuarantine = dialog.engineQuarantine && roots.length === 1;

      const toggleChild = (row, checked) => {
        setExcludedChildren((prev) => {
          const next = new Set(prev);
          if (checked) next.delete(bareId(row.id));
          else next.add(bareId(row.id));
          return next;
        });
      };

      const renderRoot = (row) => h('div', { key: row.id, className: 'dsc-target-row' },
        h('span', { style: { width: 16, flex: 'none' }, 'aria-hidden': true }),
        h('span', { className: 'dsc-target-title', title: row.id }, sessionTitle(row, t)),
        row.running ? h(Badge, { tone: 'warn' }, t('badge.running')) : null,
        dialog.currentId && sameId(row.id, dialog.currentId) ? h(Badge, { tone: 'error' }, t('badge.current')) : null,
        h('span', { className: 'dsc-target-meta' }, formatBytes(row.sizeBytes)));

      const renderChild = (row) => h('div', { key: row.id, className: 'dsc-target-row', style: { paddingLeft: 26 } },
        h(Checkbox, {
          checked: includeChildren && !excludedChildren.has(bareId(row.id)),
          onChange: (checked) => toggleChild(row, checked),
          ariaLabel: sessionTitle(row, t),
          disabled: busy,
        }),
        h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', display: 'inline-flex' } }, h(Icon, { name: 'bot', size: 14 })),
        h('span', { className: 'dsc-target-title', title: row.id }, sessionTitle(row, t)),
        row.running ? h(Badge, { tone: 'warn' }, t('badge.running')) : null,
        dialog.currentId && sameId(row.id, dialog.currentId) ? h(Badge, { tone: 'error' }, t('badge.current')) : null,
        h('span', { className: 'dsc-target-meta' }, formatBytes(row.sizeBytes)));

      return h(Modal, {
        title: t('dialog.delete.title'),
        icon: 'alert',
        busy,
        closeLabel: t('close'),
        onClose: onCancel,
        footer: h(React.Fragment, null,
          h(Button, { variant: 'ghost', onClick: onCancel, disabled: busy }, t('dialog.delete.cancel')),
          h(Button, {
            variant: 'danger',
            icon: 'trash',
            disabled: !canSubmit,
            onClick: () => onConfirm({
              ids: roots.map((row) => row.id),
              childIds: pickedDescendants.map((row) => row.id),
              totalCount,
              recycle,
              quarantine: canQuarantine && quarantine ? { sessionId: roots[0].id, skipGit } : undefined,
            }),
          }, busy ? t('progress.working') : fill(t('dialog.delete.confirm'), { count: totalCount }))),
      },
        h('p', { className: 'dsc-dialog-desc' },
          fill(t('dialog.delete.desc'), {
            roots: roots.length,
            extra: pickedDescendants.length > 0 ? fill(t('dialog.delete.extra'), { count: pickedDescendants.length }) : '',
          })),
        !recycle ? h('div', { className: 'dsc-callout dsc-callout-error' }, h(Icon, { name: 'alert', size: 15 }), t('dialog.delete.permanentDesc')) : null,
        runningCount > 0 ? h('div', { className: 'dsc-callout' }, h(Icon, { name: 'alert', size: 15 }), fill(t('dialog.delete.runningWarn'), { count: runningCount })) : null,
        hasCurrent ? h('div', { className: 'dsc-callout dsc-callout-error' },
          h(Icon, { name: 'alert', size: 15 }),
          h('div', null,
            h('div', null, t('dialog.delete.currentWarn')),
            h(Checkbox, { checked: ackCurrent, onChange: setAckCurrent, label: t('dialog.delete.ackCurrent') }))) : null,
        allDescendants.length > 0
          ? h(Checkbox, {
              checked: includeChildren,
              onChange: (checked) => { setIncludeChildren(checked); if (checked) setExcludedChildren(new Set()); },
              label: fill(t('dialog.delete.includeChildren'), { count: includeChildren ? pickedDescendants.length : allDescendants.length }),
            })
          : null,
        allDescendants.length > 0 && includeChildren
          ? h('div', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-tertiary)' } }, t('dialog.delete.childrenHint'))
          : null,
        h('div', { className: 'dsc-target-list', role: 'list' },
          roots.map(renderRoot),
          allDescendants.map(renderChild)),
        h('label', { className: 'dsc-radio-row' },
          h('input', { type: 'radio', name: 'dsc-delete-mode', checked: recycle, onChange: () => setRecycle(true), disabled: busy }),
          t('dialog.delete.recycle')),
        h('label', { className: 'dsc-radio-row', 'data-danger': 'true' },
          h('input', { type: 'radio', name: 'dsc-delete-mode', checked: !recycle, onChange: () => setRecycle(false), disabled: busy }),
          t('dialog.delete.permanent')),
        canQuarantine ? h('div', null,
          h(Checkbox, { checked: quarantine, onChange: setQuarantine, label: t('dialog.delete.quarantine'), disabled: busy }),
          quarantine ? h('div', { style: { marginLeft: 24, marginTop: 4 } },
            h(Checkbox, { checked: skipGit, onChange: setSkipGit, label: t('dialog.delete.quarantineSkipGit'), disabled: busy })) : null) : null);
    }

    // --- frame-wide overlay bus -----------------------------------------------

    function createPanelBus() {
      let state = {
        busy: false,
        progress: null,
        dialog: null,
        resultDialog: null,
        rowsById: new Map(),
        controller: null,
      };
      const listeners = new Set();
      const emit = () => { for (const fn of listeners) fn(); };
      return {
        getSnapshot: () => state,
        subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
        update: (patch) => { state = { ...state, ...patch }; emit(); },
        clear: () => {
          state = { busy: false, progress: null, dialog: null, resultDialog: null, rowsById: new Map(), controller: null };
          emit();
        },
      };
    }

    function SessionCleanerOverlays({ bus, useLocale, t }) {
      const snap = useSyncExternalStore(bus.subscribe, bus.getSnapshot);
      const localeSnap = useLocale();
      const isZh = String(localeSnap?.active || 'zh').toLowerCase().startsWith('zh');
      const { busy, progress, dialog, resultDialog, rowsById, controller } = snap;
      if (!controller) return null;
      const closeDialog = () => bus.update({ dialog: null });
      const closeResult = () => bus.update({ resultDialog: null });
      const failureText = (item) => {
        const key = `error.${item.code}`;
        const localized = t(key);
        if (localized && localized !== key) return localized;
        return item.error || item.code || 'error';
      };

      return h(React.Fragment, null,
        dialog?.kind === 'delete' ? h(DeleteDialog, {
          key: dialog.ids.join('|'),
          dialog, rowsById, t, locale: isZh ? 'zh' : 'en', busy,
          onCancel: closeDialog,
          onConfirm: controller.runDelete,
        }) : null,
        dialog?.kind === 'archiveActive' ? h(Modal, {
          title: t('dialog.archiveActive.title'), icon: 'alert', busy,
          closeLabel: t('close'),
          onClose: closeDialog,
          footer: h(React.Fragment, null,
            h(Button, { variant: 'ghost', disabled: busy, onClick: closeDialog }, t('dialog.delete.cancel')),
            h(Button, { variant: 'primary', disabled: busy, onClick: () => controller.runArchive(dialog.ids, true) }, t('dialog.archiveActive.confirm'))),
        }, h('p', { className: 'dsc-dialog-desc' }, fill(t('dialog.archiveActive.desc'), { count: dialog.ids.length }))) : null,
        progress ? h(Modal, {
          title: progress.label || t('progress.working'), busy: true,
          onClose: () => {},
        },
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
            h('div', {
              className: 'dsc-progress-track', role: 'progressbar',
              'aria-label': progress.label || t('progress.working'),
              'aria-valuemin': 0,
              'aria-valuemax': Math.max(1, progress.total),
              'aria-valuenow': progress.done,
            },
              h('div', {
                className: 'dsc-progress-fill',
                'aria-hidden': true,
                'data-indeterminate': progress.total > 0 && progress.done === 0 ? 'true' : undefined,
                style: { width: progress.total > 0 ? `${Math.round((progress.done / progress.total) * 100)}%` : '38%' },
              })),
            h('div', { 'aria-live': 'polite', style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' } },
              progress.total > 0 ? fill(t('progress.detail'), { done: progress.done, total: progress.total }) : ''))) : null,
        resultDialog ? h(Modal, {
          title: t('result.title'), icon: resultDialog.results.some((r) => !r.ok) ? 'alert' : undefined,
          closeLabel: t('close'),
          onClose: closeResult,
          footer: h(React.Fragment, null,
            resultDialog.results.some((r) => !r.ok && r.sessionId) ? h(Button, {
              variant: 'outline', icon: 'refresh',
              onClick: () => {
                const failedIds = resultDialog.results.filter((r) => !r.ok && r.sessionId).map((r) => r.sessionId);
                const action = resultDialog.action;
                closeResult();
                if (action === 'delete') controller.runDelete({ ids: failedIds, childIds: [], recycle: resultDialog.recycle });
                else if (action === 'archive') controller.runArchive(failedIds);
                else if (action === 'unarchive') controller.runUnarchive(failedIds);
              },
            }, fill(t('result.retryFailed'), { count: resultDialog.results.filter((r) => !r.ok).length })) : null,
            h(Button, { variant: 'primary', onClick: closeResult }, t('result.close'))),
        },
          h('p', { className: 'dsc-dialog-desc' },
            fill(t(`result.${resultDialog.action === 'delete' ? 'deleted' : resultDialog.action === 'archive' ? 'archived' : 'unarchived'}`), { ok: resultDialog.ok }),
            resultDialog.results.some((r) => !r.ok) ? ` · ${fill(t('result.failed'), { count: resultDialog.results.filter((r) => !r.ok).length })}` : ''),
          resultDialog.action === 'delete' && resultDialog.recycle ? h('p', { className: 'dsc-dialog-desc' }, t('result.recycleNote')) : null,
          resultDialog.quarantine ? h('p', { className: 'dsc-dialog-desc' },
            fill(t('result.quarantine'), { count: resultDialog.quarantine.moved ?? resultDialog.quarantine.files?.length ?? 0 }),
            (resultDialog.quarantine.failed?.length ?? 0) > 0 ? ` · ${fill(t('result.quarantineFailed'), { count: resultDialog.quarantine.failed.length })}` : '') : null,
          h('div', { className: 'dsc-failure-list' },
            resultDialog.results.filter((r) => !r.ok).map((item, index) => h('div', { key: `${item.sessionId}-${index}`, className: 'dsc-failure-row' },
              h('strong', { className: 'dsc-mono' }, shortId(item.sessionId)), ` · ${failureText(item)}`)))) : null);
    }

    // --- main page ------------------------------------------------------------

    function SessionCleanerPage(props) {
      const { useSessions, t, bus, useLocale } = props;
      const localeSnap = useLocale();
      const isZh = String(localeSnap?.active || 'zh').toLowerCase().startsWith('zh');

      const currentSessionId = useSessions((state) => {
        const byId = state?.byId ?? {};
        const viewed = Object.values(byId).find((row) => (row.retainedBy?.mainView ?? 0) > 0);
        if (viewed?.id) return viewed.id;
        // While a non-conversation main panel is active, the Conversation view
        // releases its `mainView` retention; ui-workspace still persists the
        // selected Session in `dsh.sessions.current`.
        try {
          const saved = JSON.parse(localStorage.getItem('dsh.sessions.current') || 'null');
          if (saved?.sessionId && byId[saved.sessionId]) return saved.sessionId;
        } catch { /* storage unavailable or malformed */ }
        return undefined;
      });

      const [data, setData] = useState(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState(null);
      const [tab, setTab] = useState('all');
      const [query, setQuery] = useState('');
      const [workspaceFilter, setWorkspaceFilter] = useState('all');
      const [sort, setSort] = useState('updatedDesc');
      const [page, setPage] = useState(1);
      const [pageSize, setPageSize] = useState(20);
      const [jumpValue, setJumpValue] = useState('');
      const [selected, setSelected] = useState(() => new Set());
      const [expanded, setExpanded] = useState(() => new Set());
      const [recycle, setRecycle] = useState(true);
      const [includeDescendants, setIncludeDescendants] = useState(true);
      const [busy, setBusy] = useState(false);
      const [progress, setProgress] = useState(null);
      const [notice, setNotice] = useState(null);
      const [dialog, setDialog] = useState(null);
      const [resultDialog, setResultDialog] = useState(null);
      const noticeTimer = useRef(null);
      const defaultsApplied = useRef(false);

      const load = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
          const next = await api('/list', {});
          setData(next);
          if (!defaultsApplied.current && next.defaults && typeof next.defaults.recycle === 'boolean') {
            defaultsApplied.current = true;
            setRecycle(next.defaults.recycle);
          }
          // Drop selections that no longer exist on disk.
          const alive = new Set(next.sessions.map((row) => bareId(row.id)));
          setSelected((prev) => {
            const kept = [...prev].filter((id) => alive.has(bareId(id)));
            return kept.length === prev.size ? prev : new Set(kept);
          });
        } catch (reason) {
          setError(String(reason?.message || reason));
        } finally {
          setLoading(false);
        }
      }, []);

      useEffect(() => { load(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
      useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

      const flash = useCallback((kind, text) => {
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        setNotice({ kind, text });
        noticeTimer.current = setTimeout(() => setNotice(null), 5000);
      }, []);

      const rows = data?.sessions ?? [];
      const rowsById = useMemo(() => {
        const map = new Map();
        for (const row of rows) map.set(row.id, row);
        return map;
      }, [rows]);
      const rowsByBare = useMemo(() => {
        const map = new Map();
        for (const row of rows) map.set(bareId(row.id), row);
        return map;
      }, [rows]);

      // Top-level rows for hierarchical tabs; subagents render under their parent
      // unless the parent is filtered out (e.g. a search hit) or orphaned.
      const { filtered, matchedCount, matchedRows, childMap, orphanIds } = useMemo(() => {
        const q = query.trim().toLowerCase();
        const baseMatch = (row) => {
          if (workspaceFilter === 'none' && row.workspaceId) return false;
          if (workspaceFilter !== 'all' && workspaceFilter !== 'none' && row.workspaceId !== workspaceFilter) return false;
          if (!q) return true;
          return [row.title, row.id, row.bareId, row.cwd, row.workspaceTitle, row.subagentLabel, row.subagentName]
            .some((field) => typeof field === 'string' && field.toLowerCase().includes(q));
        };
        const tabMatch = (row) => {
          switch (tab) {
            case 'active': return !row.archived && !row.isSubagent;
            case 'archived': return row.archived;
            case 'subagents': return row.isSubagent;
            case 'orphans': return row.isSubagent;
            case 'blank': return row.blank;
            default: return true;
          }
        };
        const matched = rows.filter((row) => baseMatch(row) && tabMatch(row));
        const matchedIds = new Set(matched.map((row) => bareId(row.id)));

        const children = new Map();
        const orphanSet = new Set();
        for (const row of rows) {
          if (row.isSubagent) {
            const parentKey = bareId(row.parentSessionId || '');
            if (!rowsByBare.has(parentKey)) {
              orphanSet.add(row.id);
              for (const descId of row.descendantIds || []) orphanSet.add(descId);
            }
            const list = children.get(parentKey);
            if (list) list.push(row);
            else children.set(parentKey, [row]);
          }
        }
        for (const list of children.values()) list.sort((a, b) => a.createdAt - b.createdAt);

        let topLevel;
        if (tab === 'orphans') {
          topLevel = matched.filter((row) => orphanSet.has(row.id) && !matchedIds.has(bareId(row.parentSessionId || '')));
        } else {
          // In hierarchical views, a subagent appears as a root only when its
          // parent did not match the current filter (so search hits stay visible).
          // This also keeps the Subagents tab free of duplicate expanded rows.
          topLevel = matched.filter((row) => !row.isSubagent || !matchedIds.has(bareId(row.parentSessionId || '')));
        }

        const titleOf = (row) => sessionTitle(row, t).toLowerCase();
        const sorters = {
          updatedDesc: (a, b) => b.updatedAt - a.updatedAt,
          updatedAsc: (a, b) => a.updatedAt - b.updatedAt,
          createdDesc: (a, b) => b.createdAt - a.createdAt,
          sizeDesc: (a, b) => (b.sizeBytes ?? -1) - (a.sizeBytes ?? -1),
          eventsDesc: (a, b) => (b.eventCount ?? -1) - (a.eventCount ?? -1),
          titleAsc: (a, b) => titleOf(a).localeCompare(titleOf(b), isZh ? 'zh-CN' : 'en'),
        };
        topLevel = [...topLevel].sort(sorters[sort] || sorters.updatedDesc);
        return { filtered: topLevel, matchedCount: matched.length, matchedRows: matched, childMap: children, orphanIds: orphanSet };
      }, [rows, rowsByBare, query, workspaceFilter, tab, sort, isZh, t]);

      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      useEffect(() => { setPage(1); setJumpValue(''); }, [tab, query, workspaceFilter, sort, pageSize]);
      useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

      const pageRows = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filtered.slice(start, start + pageSize);
      }, [filtered, page, pageSize]);

      const stats = data?.stats ?? { total: 0, active: 0, archived: 0, subagents: 0, orphans: 0, blank: 0 };

      const toggleSelect = useCallback((id, checked) => {
        setSelected((prev) => {
          const next = new Set(prev);
          if (checked) next.add(id);
          else {
            for (const existing of next) if (sameId(existing, id)) next.delete(existing);
          }
          return next;
        });
      }, []);

      const toggleExpand = useCallback((id) => {
        setExpanded((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }, []);

      const refreshHostSessions = useCallback(() => {
        try { props.sessionsService?.refresh?.(); } catch { /* optional */ }
      }, [props.sessionsService]);

      const openSession = useCallback((row) => {
        if (row.blank && row.archived) {
          flash('info', t('badge.archived'));
          return;
        }
        try {
          props.uiWorkspace?.openSession?.(row.id);
          props.layout?.selectPanel?.(null);
        } catch (reason) {
          flash('error', String(reason?.message || reason));
        }
      }, [props.uiWorkspace, props.layout, flash, t]);

      const runArchive = useCallback(async (ids, stopActivity = false) => {
        setBusy(true);
        setProgress({ done: 0, total: ids.length, label: t('progress.working') });
        try {
          const res = await api('/archive', { sessionIds: ids, stopActivity });
          const activeFailures = res.results.filter((item) => !item.ok && item.code === 'active');
          const otherFailures = res.results.filter((item) => !item.ok && item.code !== 'active');
          const okIds = new Set(res.results.filter((item) => item.ok).map((item) => bareId(item.sessionId)));
          setSelected((prev) => new Set([...prev].filter((id) => !okIds.has(bareId(id)))));
          if (activeFailures.length > 0 && !stopActivity) {
            // Keep the confirmation dialog open: do NOT clear `dialog` on this path.
            await load(true);
            refreshHostSessions();
            if (otherFailures.length > 0) {
              setResultDialog({ action: 'archive', ok: res.archived, results: otherFailures });
            }
            setDialog({ kind: 'archiveActive', ids: activeFailures.map((item) => item.sessionId) });
            return;
          }
          await load(true);
          refreshHostSessions();
          if (otherFailures.length > 0) {
            setResultDialog({ action: 'archive', ok: res.archived, results: res.results });
          } else {
            flash('success', fill(t('notice.archived'), { count: res.archived }));
          }
        } catch (reason) {
          flash('error', String(reason?.message || reason));
        } finally {
          setBusy(false);
          setProgress(null);
        }
      }, [load, refreshHostSessions, flash, t]);

      const runUnarchive = useCallback(async (ids) => {
        setBusy(true);
        setProgress({ done: 0, total: ids.length, label: t('progress.working') });
        try {
          const res = await api('/unarchive', { sessionIds: ids });
          const okIds = new Set(res.results.filter((item) => item.ok).map((item) => bareId(item.sessionId)));
          setSelected((prev) => new Set([...prev].filter((id) => !okIds.has(bareId(id)))));
          await load(true);
          refreshHostSessions();
          if (res.failed > 0) setResultDialog({ action: 'unarchive', ok: res.unarchived, results: res.results });
          else flash('success', fill(t('notice.unarchived'), { count: res.unarchived }));
        } catch (reason) {
          flash('error', String(reason?.message || reason));
        } finally {
          setBusy(false);
          setProgress(null);
        }
      }, [load, refreshHostSessions, flash, t]);

      const runDelete = useCallback(async ({ ids, childIds, totalCount, recycle: useRecycle, quarantine }) => {
        // Expand on the client from the already-loaded descendant table so we can
        // send deduplicated chunks and report measured progress.
        const allIds = [];
        const seen = new Set();
        const pushId = (id) => {
          const key = bareId(id);
          if (!seen.has(key)) { seen.add(key); allIds.push(id); }
        };
        ids.forEach(pushId);
        (childIds || []).forEach(pushId);
        if (includeDescendants && !childIds) {
          for (const id of ids) for (const desc of rowsById.get(id)?.descendantIds || []) pushId(desc);
        }
        const total = totalCount || allIds.length;
        const chunkSize = Math.max(1, Math.min(CLIENT_CHUNK, data?.defaults?.maxBatch ?? CLIENT_CHUNK));
        setDialog(null);
        setBusy(true);
        setProgress({ done: 0, total, label: t('progress.deleting') });
        const results = [];
        let quarantineResult = null;
        try {
          for (let offset = 0; offset < allIds.length; offset += chunkSize) {
            const chunk = allIds.slice(offset, offset + chunkSize);
            const res = await api('/delete', {
              sessionIds: chunk,
              includeDescendants: false,
              recycle: useRecycle,
              ...(offset === 0 && quarantine ? { quarantine } : {}),
            });
            results.push(...res.results);
            if (res.quarantine) quarantineResult = res.quarantine;
            setProgress({ done: Math.min(total, offset + chunk.length), total, label: t('progress.deleting') });
          }
          const deletedKeys = new Set(results.filter((item) => item.ok).map((item) => bareId(item.sessionId)));
          setSelected((prev) => new Set([...prev].filter((id) => !deletedKeys.has(bareId(id)))));
          setExpanded((prev) => new Set([...prev].filter((id) => !deletedKeys.has(bareId(id)))));
          await load(true);
          refreshHostSessions();
          if (currentSessionId && deletedKeys.has(bareId(currentSessionId))) {
            try {
              const saved = JSON.parse(localStorage.getItem('dsh.sessions.current') || 'null');
              if (saved?.sessionId && deletedKeys.has(bareId(saved.sessionId))) {
                localStorage.removeItem('dsh.sessions.current');
              }
            } catch { /* optional */ }
            props.layout?.selectPanel?.(null);
            props.uiWorkspace?.startSession?.();
          }
          const failed = results.filter((item) => !item.ok);
          if (failed.length > 0) {
            setResultDialog({ action: 'delete', ok: results.length - failed.length, results, recycle: useRecycle, quarantine: quarantineResult });
          } else {
            let summary = fill(t('result.deleted'), { ok: results.length });
            if (useRecycle) summary += ` · ${t('result.recycleNote')}`;
            if (quarantineResult) {
              summary += ` · ${fill(t('result.quarantine'), { count: quarantineResult.moved ?? quarantineResult.files?.length ?? 0 })}`;
            }
            flash('success', summary);
          }
        } catch (reason) {
          await load(true);
          refreshHostSessions();
          const done = results.filter((item) => item.ok).length;
          const remaining = allIds.slice(results.length).map((sessionId) => ({
            sessionId,
            ok: false,
            code: reason?.code || 'error',
            error: String(reason?.message || reason),
          }));
          setResultDialog({
            action: 'delete',
            ok: done,
            results: [...results, ...remaining],
            recycle: useRecycle,
            quarantine: quarantineResult,
          });
        } finally {
          setBusy(false);
          setProgress(null);
        }
      }, [includeDescendants, rowsById, data?.defaults?.maxBatch, currentSessionId, props.layout, props.uiWorkspace, load, refreshHostSessions, flash, t]);

      const copyId = useCallback(async (row) => {
        try {
          await navigator.clipboard.writeText(row.id);
          flash('success', t('notice.copied'));
        } catch {
          flash('error', row.id);
        }
      }, [flash, t]);

      // Mirror dialog / progress state into the frame-wide `shell.overlay` seat so
      // fixed-position dialogs are never clipped by an animated ancestor column.
      useEffect(() => {
        bus.update({ busy, progress, dialog, resultDialog, rowsById });
      }, [bus, busy, progress, dialog, resultDialog, rowsById]);

      useEffect(() => {
        bus.update({ controller: { runDelete, runArchive, runUnarchive } });
        return () => bus.clear();
      }, [bus, runDelete, runArchive, runUnarchive]);

      const allPageSelected = pageRows.length > 0 && pageRows.every((row) => selected.has(row.id));
      const somePageSelected = pageRows.some((row) => selected.has(row.id));
      const selectedRows = useMemo(() => [...selected].map((id) => rowsById.get(id)).filter(Boolean), [selected, rowsById]);
      const selectedSize = useMemo(() => selectedRows.reduce((sum, row) => sum + (row.sizeBytes || 0), 0), [selectedRows]);
      const matchedBareSet = useMemo(() => new Set(matchedRows.map((row) => bareId(row.id))), [matchedRows]);
      const outsideFilterCount = useMemo(
        () => selectedRows.filter((row) => !matchedBareSet.has(bareId(row.id))).length,
        [selectedRows, matchedBareSet],
      );

      const toggleSelectPage = (checked) => {
        setSelected((prev) => {
          const next = new Set(prev);
          for (const row of pageRows) {
            if (checked) next.add(row.id);
            else for (const existing of next) if (sameId(existing, row.id)) next.delete(existing);
          }
          return next;
        });
      };

      const renderBadges = (row) => h(React.Fragment, null,
        currentSessionId && sameId(row.id, currentSessionId) ? h(Badge, { tone: 'error' }, t('badge.current')) : null,
        row.running ? h(Badge, { tone: 'warn' }, t('badge.running')) : null,
        row.selfArchived ? h(Badge, null, t('badge.archived')) : null,
        !row.selfArchived && row.archivedByAncestor ? h(Badge, null, t('badge.archived')) : null,
        row.blank ? h(Badge, null, t('badge.blank')) : null,
        row.orphan ? h(Badge, { tone: 'error' }, t('badge.orphan')) : null,
        row.isSubagent ? h(Badge, { tone: 'brand' }, row.subagentMode === 'continuable' ? t('subagent.continuable') : t('badge.subagent')) : null,
        row.origin === 'side' ? h(Badge, null, t('badge.side')) : null,
        row.pinned ? h(Badge, null, t('badge.pinned')) : null,
        !row.persisted ? h(Badge, { tone: 'warn' }, t('badge.unsaved')) : null);

      const renderRow = (row, { isChild = false, depth = 0 } = {}) => {
        const isChecked = selected.has(row.id);
        const directChildren = childMap.get(bareId(row.id)) || [];
        const hasChildren = directChildren.length > 0;
        const isExpanded = expanded.has(row.id);
        const parentRow = row.isSubagent && row.parentSessionId ? rowsById.get(row.parentSessionId) : null;
        const out = [];
        out.push(h('tr', {
          key: row.id,
          className: 'dsc-row',
          'data-selected': isChecked ? 'true' : 'false',
          'data-child': isChild ? 'true' : 'false',
        },
          h('td', { className: 'dsc-cell-check' },
            h(Checkbox, { checked: isChecked, onChange: (checked) => toggleSelect(row.id, checked), ariaLabel: sessionTitle(row, t) })),
          h('td', { className: 'dsc-cell-session' },
            h('div', { className: 'dsc-session-cell', style: isChild ? { paddingLeft: `${Math.min(depth, 5) * 16 + 6}px` } : undefined },
              hasChildren
                ? h('button', {
                    type: 'button', className: 'dsc-tree-toggle',
                    'aria-label': fill(isExpanded ? t('collapse.children') : t('expand.children'), { count: row.descendantCount || directChildren.length }),
                    'aria-expanded': isExpanded,
                    onClick: () => toggleExpand(row.id),
                  }, h(Icon, { name: isExpanded ? 'chevronDown' : 'chevronRight', size: 14 }))
                : h('span', { className: 'dsc-tree-spacer', 'aria-hidden': true }),
              h('div', { className: 'dsc-session-main' },
                h('div', { className: 'dsc-session-title-row' },
                  h('span', { className: 'dsc-session-title', title: sessionTitle(row, t) }, sessionTitle(row, t)),
                  renderBadges(row)),
                h('div', { className: 'dsc-session-sub' },
                  h('button', { type: 'button', className: 'dsc-link dsc-mono', title: t('action.copyId'), onClick: () => copyId(row) }, shortId(row.id)),
                  row.subagentLabel && row.subagentLabel !== row.title
                    ? h('span', { title: row.subagentLabel }, `· ${row.subagentLabel}`)
                    : null,
                  parentRow && (tab === 'subagents' || tab === 'orphans' || isChild)
                    ? h('span', { title: parentRow.id }, `↑ ${sessionTitle(parentRow, t)}`)
                    : null,
                  row.agentPreset ? h('span', null, `· ${row.agentPreset}`) : null)))),
          h('td', { className: 'dsc-cell-ws' },
            h('div', { className: 'dsc-ws', title: row.cwd || row.workspaceTitle },
              h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', display: 'inline-flex' } }, h(Icon, { name: 'folder', size: 14 })),
              h('div', { style: { minWidth: 0 } },
                h('div', { className: 'dsc-ws-name' }, row.workspaceTitle || (row.cwd ? row.cwd.split('/').filter(Boolean).pop() : t('noWorkspace'))),
                h('div', { className: 'dsc-ws-path' }, row.cwd || '—')))),
          h('td', { className: 'dsc-cell-children' },
            row.childCount > 0
              ? h('button', {
                  type: 'button', className: 'dsc-children-btn',
                  title: fill(isExpanded ? t('collapse.children') : t('expand.children'), { count: row.descendantCount || row.childCount }),
                  onClick: () => toggleExpand(row.id),
                }, h(Icon, { name: 'bot', size: 13 }), `${row.childCount}${row.descendantCount > row.childCount ? ` (+${row.descendantCount - row.childCount})` : ''}`)
              : h('span', { style: { opacity: 0.5 } }, '—')),
          h('td', { className: 'dsc-cell-time', title: row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '' },
            formatTime(row.updatedAt, isZh ? 'zh' : 'en')),
          h('td', { className: 'dsc-cell-size' },
            h('div', null, formatBytes(row.sizeBytes)),
            h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' } }, row.eventCount != null ? fill(t('eventsUnit'), { count: row.eventCount }) : '—')),
          h('td', { className: 'dsc-cell-actions' },
            h('div', { className: 'dsc-row-actions' },
              h('button', { type: 'button', className: 'dsc-icon-btn', title: t('action.open'), 'aria-label': t('action.open'), onClick: () => openSession(row) }, h(Icon, { name: 'open', size: 14 })),
              row.selfArchived
                ? h('button', { type: 'button', className: 'dsc-icon-btn', title: t('action.unarchive'), 'aria-label': t('action.unarchive'), disabled: busy, onClick: () => runUnarchive([row.id]) }, h(Icon, { name: 'unarchive', size: 14 }))
                : h('button', { type: 'button', className: 'dsc-icon-btn', title: t('action.archive'), 'aria-label': t('action.archive'), disabled: busy, onClick: () => runArchive([row.id]) }, h(Icon, { name: 'archive', size: 14 })),
              h('button', {
                type: 'button', className: 'dsc-icon-btn dsc-icon-btn-danger', title: t('action.delete'), 'aria-label': t('action.delete'), disabled: busy,
                onClick: () => setDialog({
                  kind: 'delete',
                  ids: [row.id],
                  currentId: currentSessionId,
                  recycle,
                  includeChildren: includeDescendants,
                  engineQuarantine: data?.engine?.quarantine === true,
                }),
              }, h(Icon, { name: 'trash', size: 14 }))))));

        if (isExpanded && hasChildren) {
          const appendChildren = (parentId, level) => {
            const kids = childMap.get(bareId(parentId)) || [];
            for (const kid of kids) {
              out.push(...renderRow(kid, { isChild: true, depth: level }));
              if (expanded.has(kid.id)) appendChildren(kid.id, level + 1);
            }
          };
          appendChildren(row.id, 1);
        }
        return out;
      };

      const statCards = [
        ['all', stats.total, 'neutral'],
        ['active', stats.active, 'neutral'],
        ['archived', stats.archived, 'muted'],
        ['subagents', stats.subagents, 'neutral'],
        ['orphans', stats.orphans, stats.orphans > 0 ? 'warn' : 'neutral'],
        ['blank', stats.blank, 'muted'],
      ];

      const pageNumbers = useMemo(() => {
        const set = new Set([1, totalPages, page - 1, page, page + 1]);
        if (page <= 3) { set.add(2); set.add(3); }
        if (page >= totalPages - 2) { set.add(totalPages - 1); set.add(totalPages - 2); }
        const list = [...set].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
        const out = [];
        let prev = 0;
        for (const n of list) {
          if (prev && n - prev > 1) out.push(`gap-${prev}-${n}`);
          out.push(n);
          prev = n;
        }
        return out;
      }, [page, totalPages]);

      const submitJump = () => {
        const target = Number.parseInt(jumpValue, 10);
        if (Number.isFinite(target)) setPage(Math.min(totalPages, Math.max(1, target)));
        setJumpValue('');
      };

      return h('div', { className: 'dsc-page' },
        h('div', { className: 'dsc-page-inner' },
          h('div', { className: 'dsc-head', 'data-window-drag': true },
            h('div', null,
              h('h1', { className: 'dsc-title' }, t('title')),
              h('p', { className: 'dsc-intro' }, t('intro'))),
            h('div', { className: 'dsc-head-side' },
              data?.engine ? h('span', { className: 'dsc-engine' }, t(data.engine.kind === 'dsh-delete-session' ? 'engine.reference' : 'engine.builtin') + (data.engine.version ? ` v${data.engine.version}` : '')) : null,
              h(Button, { variant: 'outline', size: 'sm', icon: 'refresh', disabled: loading || busy, onClick: () => load() }, t('refresh')))),

          h('div', { className: 'dsc-stats', role: 'group', 'aria-label': t('title') },
            statCards.map(([key, value, tone]) => h('button', {
              key, type: 'button', 'aria-pressed': tab === key,
              className: 'dsc-stat', 'data-active': tab === key ? 'true' : 'false', 'data-tone': tone,
              onClick: () => setTab(key),
            },
              h('span', { className: 'dsc-stat-value' }, value),
              h('span', { className: 'dsc-stat-label' }, t(`stat.${key}`))))),

          h('div', { className: 'dsc-toolbar' },
            h('label', { className: 'dsc-search' },
              h(Icon, { name: 'search', size: 15 }),
              h('input', {
                type: 'search', value: query, placeholder: t('search.placeholder'),
                'aria-label': t('search.placeholder'),
                onChange: (event) => setQuery(event.target.value),
              })),
            h('select', {
              className: 'dsc-select', value: workspaceFilter, 'aria-label': t('filter.workspace'),
              onChange: (event) => setWorkspaceFilter(event.target.value),
            },
              h('option', { value: 'all' }, t('filter.workspace')),
              (data?.workspaces ?? []).map((ws) => h('option', { key: ws.id, value: ws.id }, ws.title)),
              h('option', { value: 'none' }, t('filter.noWorkspace'))),
            h('select', {
              className: 'dsc-select', value: sort, 'aria-label': t('sort.label'),
              onChange: (event) => setSort(event.target.value),
            },
              ['updatedDesc', 'updatedAsc', 'createdDesc', 'sizeDesc', 'eventsDesc', 'titleAsc'].map((key) => h('option', { key, value: key }, t(`sort.${key}`)))),
            h('div', { className: 'dsc-toolbar-toggles' },
              h('div', { className: 'dsc-toggle-item', title: t('recycle.hint') },
                h(Switch, { checked: recycle, onChange: setRecycle, label: t('recycle.label'), disabled: busy }),
                h('span', null, t('recycle.label'))),
              h('div', { className: 'dsc-toggle-item', title: t('cascade.hint') },
                h(Switch, { checked: includeDescendants, onChange: setIncludeDescendants, label: t('cascade.label'), disabled: busy }),
                h('span', null, t('cascade.label'))))),

          notice ? h('div', { className: `dsc-notice dsc-notice-${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' },
            h(Icon, { name: notice.kind === 'error' ? 'alert' : 'refresh', size: 15 }),
            h('span', null, notice.text)) : null,

          selected.size > 0 ? h('div', { className: 'dsc-bulkbar' },
            h('div', { className: 'dsc-bulk-left' },
              h(Checkbox, {
                checked: allPageSelected, indeterminate: !allPageSelected && somePageSelected,
                onChange: toggleSelectPage, label: fill(t('bulk.selected'), { count: selected.size }),
              }),
              selectedSize > 0 ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', fontSize: 12 } }, `(${formatBytes(selectedSize)})`) : null,
              h('button', { type: 'button', className: 'dsc-link', onClick: () => setSelected(new Set(matchedRows.map((row) => row.id))) },
                fill(t('bulk.selectFiltered'), { count: matchedRows.length })),
              outsideFilterCount > 0 ? h(React.Fragment, null,
                h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)', fontSize: 12 } },
                  fill(t('bulk.outsideFilter'), { count: outsideFilterCount })),
                h('button', {
                  type: 'button', className: 'dsc-link',
                  onClick: () => setSelected((prev) => new Set([...prev].filter((id) => matchedBareSet.has(bareId(id))))),
                }, t('bulk.keepFiltered'))) : null,
              h('button', { type: 'button', className: 'dsc-link', onClick: () => setSelected(new Set()) }, t('bulk.clear'))),
            h('div', { className: 'dsc-bulk-right' },
              h(Button, { size: 'sm', icon: 'archive', disabled: busy, onClick: () => runArchive([...selected]) }, t('bulk.archive')),
              h(Button, { size: 'sm', icon: 'unarchive', disabled: busy, onClick: () => runUnarchive([...selected]) }, t('bulk.unarchive')),
              h(Button, {
                size: 'sm', variant: 'danger', icon: 'trash', disabled: busy,
                onClick: () => setDialog({
                  kind: 'delete', ids: [...selected], currentId: currentSessionId,
                  recycle, includeChildren: includeDescendants,
                  engineQuarantine: data?.engine?.quarantine === true,
                }),
              }, t('bulk.delete')))) : null,

          h('div', { className: 'dsc-table-wrap' },
            loading && rows.length === 0
              ? h('div', { className: 'dsc-empty' },
                  h('div', { className: 'dsc-empty-title' }, t('loading')),
                  h('div', { className: 'dsc-progress-track', style: { width: 180, marginTop: 8 } }, h('div', { className: 'dsc-progress-fill', 'data-indeterminate': 'true' })))
              : error && rows.length === 0
                ? h('div', { className: 'dsc-empty' },
                    h('div', { className: 'dsc-empty-title' }, t('loadError')),
                    h('div', { className: 'dsc-empty-hint' }, error),
                    h(Button, { size: 'sm', icon: 'refresh', onClick: () => load() }, t('retry')))
                : filtered.length === 0
                  ? h('div', { className: 'dsc-empty' },
                      h('div', { className: 'dsc-empty-title' }, t('empty.title')),
                      h('div', { className: 'dsc-empty-hint' }, t('empty.hint')))
                  : h('table', { className: 'dsc-table' },
                      h('thead', null, h('tr', null,
                        h('th', { className: 'dsc-cell-check' },
                          h(Checkbox, { checked: allPageSelected, indeterminate: !allPageSelected && somePageSelected, onChange: toggleSelectPage, ariaLabel: t('selectPage') })),
                        h('th', { className: 'dsc-cell-session' }, t('col.session')),
                        h('th', { className: 'dsc-cell-ws' }, t('col.workspace')),
                        h('th', { className: 'dsc-cell-children' }, t('col.children')),
                        h('th', { className: 'dsc-cell-time' }, t('col.updated')),
                        h('th', { className: 'dsc-cell-size' }, t('col.size')),
                        h('th', { className: 'dsc-cell-actions' }, t('col.actions')))),
                      h('tbody', null, pageRows.flatMap((row) => renderRow(row))))),

          filtered.length > 0 ? h('div', { className: 'dsc-pagination' },
            h('span', null,
              fill(t('pagination.total'), { count: filtered.length }),
              matchedCount > filtered.length ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, fill(t('pagination.matched'), { count: matchedCount })) : null),
            h('div', { className: 'dsc-pages' },
              h('select', {
                className: 'dsc-select', style: { height: 28, maxWidth: 110 },
                value: String(pageSize), 'aria-label': fill(t('pagination.perPage'), { size: pageSize }),
                onChange: (event) => setPageSize(Number(event.target.value)),
              }, [20, 50, 100, 200].map((size) => h('option', { key: size, value: size }, fill(t('pagination.perPage'), { size })))),
              h('button', { type: 'button', className: 'dsc-page-btn', disabled: page <= 1, onClick: () => setPage((p) => Math.max(1, p - 1)) }, t('pagination.prev')),
              pageNumbers.map((item) => typeof item === 'string'
                ? h('span', { key: item, style: { padding: '0 4px', color: 'var(--dsw-alias-label-tertiary)' } }, '…')
                : h('button', {
                    key: item, type: 'button', className: 'dsc-page-btn', 'data-active': item === page ? 'true' : 'false',
                    'aria-current': item === page ? 'page' : undefined,
                    onClick: () => setPage(item),
                  }, item)),
              h('button', { type: 'button', className: 'dsc-page-btn', disabled: page >= totalPages, onClick: () => setPage((p) => Math.min(totalPages, p + 1)) }, t('pagination.next')),
              h('span', { className: 'dsc-page-jump' },
                h('span', null, t('pagination.jump')),
                h('input', {
                  type: 'text', inputMode: 'numeric', value: jumpValue, 'aria-label': t('pagination.jump'),
                  onChange: (event) => setJumpValue(event.target.value.replace(/[^0-9]/g, '')),
                  onKeyDown: (event) => { if (event.key === 'Enter') submitJump(); },
                  onBlur: () => { if (jumpValue) submitJump(); },
                }),
                isZh ? h('span', null, t('pagination.page')) : null))) : null));
    }

    // --- sidebar trailing count -----------------------------------------------

    function SessionCountTrailing({ useSessions }) {
      const count = useSessions((state) => state?.ids?.length ?? 0);
      if (!count) return null;
      return h('span', {
        'aria-hidden': true,
        style: {
          fontSize: 11, lineHeight: '16px', padding: '0 5px', borderRadius: 4,
          color: 'var(--dsw-alias-label-tertiary)', background: 'var(--dsw-alias-bg-layer-2)',
          fontVariantNumeric: 'tabular-nums',
        },
      }, count > 999 ? '999+' : count);
    }

    // --- plugin entry ---------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          if (typeof document === 'undefined') return undefined;
          const existing = document.querySelector('style[data-dsc-styles]');
          if (existing) return undefined;
          const style = document.createElement('style');
          style.setAttribute('data-dsc-styles', '');
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => { try { style.remove(); } catch { /* already removed */ } };
        }, 'dsh-session-cleaner: styles');

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-session-cleaner: dictionaries');
        const t = ctx.locale.bind(NS);
        const bus = createPanelBus();
        let localeSnapshot = ctx.locale.getSnapshot();
        const localeListeners = new Set();
        ctx.effect(() => {
          const off = ctx.locale.subscribe(() => {
            localeSnapshot = ctx.locale.getSnapshot();
            for (const fn of localeListeners) fn();
          });
          return () => { try { off?.(); } catch { /* optional */ } localeListeners.clear(); };
        }, 'dsh-session-cleaner: locale subscription');
        const localeStore = {
          getSnapshot: () => localeSnapshot,
          subscribe: (fn) => { localeListeners.add(fn); return () => localeListeners.delete(fn); },
        };
        const useLocale = () => useSyncExternalStore(localeStore.subscribe, localeStore.getSnapshot);
        const getService = (name) => {
          try { return ctx.get(name) || null; } catch { return null; }
        };

        const Page = (slotProps) => h(SessionCleanerPage, {
          ...slotProps,
          bus,
          useLocale,
          uiWorkspace: getService('uiWorkspace'),
          layout: getService('layout'),
          sessionsService: getService('sessions'),
        });
        const Overlays = (slotProps) => h(SessionCleanerOverlays, { ...slotProps, bus, useLocale });

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 15,
          locale: NS,
          label: () => t('panel'),
        }, PanelGlyph));

        ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
          name: 'sidebar.panellist.trailing',
          id: PANEL_ID,
        }, SessionCountTrailing));

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, Page));

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: `${NS}-overlays`,
          order: 20,
          locale: NS,
        }, Overlays));
      },
    };
  },
});
