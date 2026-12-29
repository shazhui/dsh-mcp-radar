/**
 * dsh-mcp-radar — Client half (browser bundle).
 *
 * Renders:
 *  - Composer pill (`conversation.input.right`): displays currently active MCPs
 *    right inside the chat box and toggles the picker panel.
 *  - Docked picker panel (`conversation.input.dock`): lets you search, inspect
 *    mounted tool names per server, check/uncheck configured MCP servers, or
 *    one-click import MCP servers auto-discovered from other local AI clients.
 */
window.__ModuleLoader__.load({
  id: 'dsh-mcp-radar',

  factory(require) {
    const React = require('react')
    const h = React.createElement

    const STYLE_ID = 'dsh-mcp-radar-css'
    const GROUP_ORDER = ['daily', 'dev', 'office', 'engineering', 'other']

    const DICTS = {
      zh: {
        pillOff: 'MCP: 关',
        pillFound: n => `MCP: 发现 ${n}`,
        tooltipEnabledHead: '当前已勾选 MCP：',
        tooltipEmpty: '当前未启用任何 MCP，点击勾选或导入本机已安装的 MCP',
        tooltipFound: n => `🔍 本机自动发现 ${n} 个可一键导入的 MCP`,
        tooltipRestart: '（有待生效变更，重启 DSH 后生效）',
        toolsUnit: n => `${n} 工具`,
        panelTitle: '🔌 MCP 工具开关',
        selectedBadge: (a, b) => `已选 ${a}/${b}`,
        mountedBadge: n => `挂载 ${n} 工具`,
        discoveredBadge: n => `新发现 ${n}`,
        searchPlaceholder: '搜索 MCP / 来源…',
        presetDaily: '仅日常',
        presetDev: '+开发',
        presetOffice: '+Office',
        presetEng: '+工程',
        presetAll: '全选',
        presetNone: '全关',
        refreshTitle: '重新扫描本机 MCP 与刷新状态',
        closeTitle: '收起 (Esc)',
        emptyNone: '未检测到已配置的 MCP 服务（已自动扫描 DSH / Claude / Cursor / VS Code / Windsurf / Antigravity）',
        emptyMatch: q => `未找到匹配「${q}」的 MCP 服务`,
        statusOff: '已停用',
        statusPendingOn: '待启用',
        statusPendingOff: '待停用',
        statusLive: '运行中',
        statusLiveCount: n => `运行中·${n}`,
        toolsDrawerTitle: (name, n) => `${name} 已挂载工具 (${n})`,
        toolsDrawerEmpty: '暂无工具明细（可能仍在启动中）',
        discoveredHead: n => `🔍 本机其他客户端发现的可导入 MCP (${n})`,
        importAll: n => `全部导入 (${n})`,
        importOne: '+ 导入',
        sourceLabel: s => `来源: ${s}`,
        cmdLabel: c => `命令/地址: ${c}`,
        toastToggleLive: '已实时生效，可直接对话使用',
        toastToggleRestart: '已写入配置，重启 DSH 生效',
        toastBatchLive: '批量切换已实时生效，可直接对话使用',
        toastBatchRestart: '已批量保存，重启 DSH 生效',
        toastImportLive: n => `已导入并启用 ${n} 个 MCP（已实时生效）`,
        toastImportRestart: n => `已导入 ${n} 个 MCP 到配置，重启 DSH 生效`,
        toastImportNone: '未导入新的 MCP（可能已存在）',
        footError: e => `错误：${e}`,
        footRestart: '配置已保存到 cordis.patch.yml，重启 DeepSeek Harness 后生效。',
        footDefault: '支持自动发现本机 MCP 并一键导入；点击「运行中」标签可查看工具明细。',
        groupLabels: {
          daily: '日常高频',
          dev: '开发 / 浏览器',
          office: 'Office / 文档',
          engineering: 'EDA / 工程仿真',
          other: '其他 / 辅助',
        },
      },
      en: {
        pillOff: 'MCP: Off',
        pillFound: n => `MCP: ${n} found`,
        tooltipEnabledHead: 'Enabled MCP servers:',
        tooltipEmpty: 'No MCP enabled. Click to toggle or import local MCP servers.',
        tooltipFound: n => `🔍 ${n} local MCP server(s) auto-discovered for 1-click import`,
        tooltipRestart: '(Pending changes — restart DSH to apply)',
        toolsUnit: n => `${n} tools`,
        panelTitle: '🔌 MCP Radar',
        selectedBadge: (a, b) => `${a}/${b} on`,
        mountedBadge: n => `${n} tools`,
        discoveredBadge: n => `${n} found`,
        searchPlaceholder: 'Search MCP / source…',
        presetDaily: 'Daily',
        presetDev: '+Dev',
        presetOffice: '+Office',
        presetEng: '+Eng',
        presetAll: 'All',
        presetNone: 'None',
        refreshTitle: 'Rescan local MCPs & refresh status',
        closeTitle: 'Close (Esc)',
        emptyNone: 'No MCP servers detected (scanned DSH / Claude / Cursor / VS Code / Windsurf / Antigravity)',
        emptyMatch: q => `No MCP server matches "${q}"`,
        statusOff: 'Off',
        statusPendingOn: 'Pending on',
        statusPendingOff: 'Pending off',
        statusLive: 'Live',
        statusLiveCount: n => `Live · ${n}`,
        toolsDrawerTitle: (name, n) => `${name} mounted tools (${n})`,
        toolsDrawerEmpty: 'No tool schema reported yet (server may still be starting)',
        discoveredHead: n => `🔍 Auto-discovered on this machine (${n})`,
        importAll: n => `Import all (${n})`,
        importOne: '+ Import',
        sourceLabel: s => `Source: ${s}`,
        cmdLabel: c => `Command/URL: ${c}`,
        toastToggleLive: 'Applied live — ready to use immediately',
        toastToggleRestart: 'Saved to config — restart DSH to apply',
        toastBatchLive: 'Batch changes applied live',
        toastBatchRestart: 'Batch saved — restart DSH to apply',
        toastImportLive: n => `Imported & started ${n} MCP server(s) live`,
        toastImportRestart: n => `Imported ${n} MCP server(s) — restart DSH to apply`,
        toastImportNone: 'No new MCP imported (already configured)',
        footError: e => `Error: ${e}`,
        footRestart: 'Saved to cordis.patch.yml — restart DeepSeek Harness to apply.',
        footDefault: 'Auto-discovers local MCPs for 1-click import; click a Live badge to inspect tools.',
        groupLabels: {
          daily: 'Daily',
          dev: 'Dev / Browser',
          office: 'Office / Docs',
          engineering: 'EDA / Engineering',
          other: 'Other',
        },
      },
    }

    function lang() {
      try {
        const tag = String(document.documentElement?.lang || navigator?.language || '')
        return tag.toLowerCase().startsWith('zh') ? 'zh' : 'en'
      } catch {
        return 'zh'
      }
    }

    function t(key, ...args) {
      const dict = DICTS[lang()] ?? DICTS.zh
      const val = dict[key] ?? DICTS.zh[key] ?? key
      return typeof val === 'function' ? val(...args) : val
    }

    function apiUrl(endpoint) {
      const base = document.baseURI || document.location?.href || '/'
      return new URL(`api/mcp-radar/${endpoint}`, base).toString()
    }

    const CSS = `
.dmcp-pill-wrap{
  display:inline-flex;
  align-items:center;
  flex:0 0 auto;
}
.dmcp-pill{
  display:inline-flex;
  align-items:center;
  gap:5px;
  box-sizing:border-box;
  height:24px;
  max-width:360px;
  padding:0 8px;
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:6px;
  background:transparent;
  color:var(--dsw-alias-label-secondary);
  font:inherit;
  font-size:12px;
  line-height:1;
  white-space:nowrap;
  cursor:pointer;
  transition:background .12s ease,border-color .12s ease,color .12s ease;
}
.dmcp-pill:hover{
  color:var(--dsw-alias-label-primary);
  border-color:var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-layer-1);
}
.dmcp-pill.is-open,
.dmcp-pill.is-active{
  color:var(--dsw-alias-label-primary);
  border-color:var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-layer-1);
}
.dmcp-pill-text{
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}
.dmcp-dot{
  width:6px;height:6px;border-radius:50%;flex:0 0 auto;
  background:var(--dsw-alias-label-secondary);opacity:.45;
}
.dmcp-pill.is-active .dmcp-dot{background:#22c55e;opacity:1;}
.dmcp-pill.is-pending .dmcp-dot{background:#f59e0b;opacity:1;}
.dmcp-panel{
  box-sizing:border-box;
  width:100%;
  margin:0 0 8px;
  border:1px solid var(--dsw-alias-border-l2);
  border-radius:12px;
  background:var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  color:var(--dsw-alias-label-primary);
  box-shadow:0 8px 24px rgba(0,0,0,.12);
  font-size:12.5px;
  line-height:1.45;
  overflow:hidden;
}
.dmcp-head{
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  gap:6px;
  padding:8px 12px;
  border-bottom:1px solid var(--dsw-alias-border-l1);
}
.dmcp-title{font-weight:600;font-size:13px;}
.dmcp-badge{
  font-size:11px;
  padding:1px 7px;
  border-radius:999px;
  background:var(--dsw-alias-bg-layer-2, rgba(127,127,127,.12));
  color:var(--dsw-alias-label-secondary);
}
.dmcp-badge.is-discover{background:rgba(59,130,246,.14);color:#2563eb;}
.dmcp-search{
  height:22px;
  width:132px;
  padding:0 7px;
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:6px;
  background:transparent;
  color:var(--dsw-alias-label-primary);
  font:inherit;
  font-size:11.5px;
  outline:none;
}
.dmcp-search:focus{border-color:var(--dsw-alias-brand-primary, var(--dsw-alias-border-l2));}
.dmcp-spacer{flex:1 1 auto;}
.dmcp-qbtn{
  height:22px;
  padding:0 7px;
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:6px;
  background:transparent;
  color:var(--dsw-alias-label-secondary);
  font:inherit;
  font-size:11.5px;
  cursor:pointer;
}
.dmcp-qbtn:hover:not(:disabled){
  color:var(--dsw-alias-label-primary);
  border-color:var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-layer-2, rgba(127,127,127,.10));
}
.dmcp-qbtn.is-accent{border-color:rgba(59,130,246,.45);color:#2563eb;}
.dmcp-qbtn:disabled{opacity:.5;cursor:progress;}
.dmcp-body{
  padding:8px 10px;
  max-height:min(72vh, 660px);
  overflow:auto;
  display:flex;
  flex-direction:column;
  gap:8px;
}
.dmcp-empty{
  padding:14px 8px;
  text-align:center;
  color:var(--dsw-alias-label-secondary);
  font-size:12px;
}
.dmcp-group-head{
  display:flex;
  align-items:center;
  justify-content:space-between;
  margin:0 0 4px;
}
.dmcp-group-title{
  font-size:11px;
  font-weight:600;
  color:var(--dsw-alias-label-secondary);
  margin:0 0 4px;
}
.dmcp-group-head .dmcp-group-title{margin:0;}
.dmcp-grid{
  display:grid;
  grid-template-columns:repeat(auto-fill, minmax(175px, 1fr));
  gap:5px;
}
.dmcp-item{
  display:flex;
  align-items:center;
  gap:6px;
  padding:4px 7px;
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:7px;
  background:transparent;
  cursor:pointer;
  user-select:none;
  transition:border-color .12s ease, background .12s ease;
}
.dmcp-item:hover{
  border-color:var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-layer-2, rgba(127,127,127,.07));
}
.dmcp-item.is-checked{
  border-color:var(--dsw-alias-brand-primary, var(--dsw-alias-border-l2));
  background:var(--dsw-alias-bg-layer-2, rgba(34,197,94,.06));
}
.dmcp-item.is-discovered{
  border-style:dashed;
  border-color:rgba(59,130,246,.38);
  cursor:default;
}
.dmcp-item input[type="checkbox"]{
  margin:0;
  width:14px;
  height:14px;
  accent-color:var(--dsw-alias-brand-primary, #2563eb);
  cursor:pointer;
  flex:0 0 auto;
}
.dmcp-item-info{
  min-width:0;
  flex:1 1 auto;
  display:flex;
  flex-direction:column;
}
.dmcp-item-name{
  font-size:12px;
  font-weight:500;
  color:var(--dsw-alias-label-primary);
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}
.dmcp-item-sub{
  font-size:10.5px;
  color:var(--dsw-alias-label-secondary);
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}
.dmcp-status{
  font-size:10.5px;
  padding:1px 6px;
  border:none;
  border-radius:999px;
  font-family:inherit;
  flex:0 0 auto;
  white-space:nowrap;
}
.dmcp-status.is-live{background:rgba(34,197,94,.14);color:#16a34a;cursor:pointer;}
.dmcp-status.is-live:hover{background:rgba(34,197,94,.24);}
.dmcp-status.is-pending{background:rgba(245,158,11,.16);color:#d97706;}
.dmcp-status.is-off{background:rgba(127,127,127,.12);color:var(--dsw-alias-label-secondary);}
.dmcp-tools-drawer{
  padding:7px 9px;
  border:.5px solid var(--dsw-alias-border-l1);
  border-radius:8px;
  background:var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
}
.dmcp-tools-head{
  display:flex;
  align-items:center;
  justify-content:space-between;
  margin-bottom:5px;
  font-size:11.5px;
  font-weight:600;
}
.dmcp-tools-list{
  display:flex;
  flex-wrap:wrap;
  gap:4px;
  max-height:120px;
  overflow:auto;
}
.dmcp-tool-chip{
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  font-size:10.5px;
  padding:1px 6px;
  border-radius:5px;
  background:var(--dsw-alias-bg-layer-1, rgba(127,127,127,.12));
  color:var(--dsw-alias-label-secondary);
}
.dmcp-import-btn{
  height:20px;
  padding:0 7px;
  border:.5px solid rgba(59,130,246,.45);
  border-radius:999px;
  background:rgba(59,130,246,.10);
  color:#2563eb;
  font:inherit;
  font-size:10.5px;
  cursor:pointer;
  flex:0 0 auto;
  white-space:nowrap;
}
.dmcp-import-btn:hover:not(:disabled){background:rgba(59,130,246,.20);}
.dmcp-import-btn:disabled{opacity:.5;cursor:progress;}
.dmcp-divider{
  border-top:1px dashed var(--dsw-alias-border-l1);
  padding-top:7px;
}
.dmcp-foot{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  padding:7px 12px;
  border-top:1px solid var(--dsw-alias-border-l1);
  font-size:11.5px;
  color:var(--dsw-alias-label-secondary);
}
.dmcp-foot.is-warn{color:#d97706;}
.dmcp-foot.is-ok{color:#16a34a;}
`

    function installStyles() {
      let el = document.getElementById(STYLE_ID)
      if (!el) {
        el = document.createElement('style')
        el.id = STYLE_ID
        document.head.appendChild(el)
      }
      el.textContent = CSS
      return () => {
        try { el.remove() } catch { /* ignore */ }
      }
    }

    const store = (() => {
      let state = {
        open: false,
        loading: true,
        busy: false,
        error: '',
        toast: '',
        toastTone: '',
        items: [],
        discovered: [],
        discoveredCount: 0,
        groups: {},
        enabledCount: 0,
        activeCount: 0,
        totalCount: 0,
        totalTools: 0,
        needsRestart: false,
      }
      const listeners = new Set()
      let pollTimer = null
      let refCount = 0

      function emit() {
        for (const fn of listeners) {
          try { fn(state) } catch { /* ignore */ }
        }
      }

      function set(patch) {
        state = { ...state, ...patch }
        emit()
      }

      function applyServerPayload(data, extra = {}) {
        set({
          loading: false,
          busy: false,
          error: '',
          items: Array.isArray(data.items) ? data.items : [],
          discovered: Array.isArray(data.discovered) ? data.discovered : [],
          discoveredCount: data.discoveredCount ?? 0,
          groups: data.groups || {},
          enabledCount: data.enabledCount ?? 0,
          activeCount: data.activeCount ?? 0,
          totalCount: data.totalCount ?? 0,
          totalTools: data.totalTools ?? 0,
          needsRestart: Boolean(data.needsRestart),
          ...extra,
        })
      }

      async function fetchState(forceScan = false) {
        try {
          const endpoint = forceScan ? 'state?scan=1' : 'state'
          const res = await fetch(apiUrl(endpoint), { cache: 'no-store', credentials: 'same-origin' })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          const data = await res.json()
          if (data && data.ok) {
            applyServerPayload(data)
          }
        } catch (err) {
          set({ loading: false, error: String(err?.message ?? err) })
        }
      }

      function schedulePoll() {
        if (pollTimer) clearTimeout(pollTimer)
        if (refCount <= 0) return
        pollTimer = setTimeout(async () => {
          await fetchState(false)
          schedulePoll()
        }, state.open ? 4000 : 10000)
      }

      async function toggleOne(id, enabled) {
        if (state.busy) return
        set({ busy: true, error: '' })
        try {
          const res = await fetch(apiUrl('toggle'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, enabled }),
          })
          const data = await res.json()
          if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          applyServerPayload(data, {
            toast: data.liveReloaded ? t('toastToggleLive') : t('toastToggleRestart'),
            toastTone: data.liveReloaded ? 'ok' : 'warn',
          })
          if (data.liveReloaded && enabled) {
            setTimeout(() => { void fetchState(false) }, 2500)
          }
        } catch (err) {
          set({ busy: false, error: String(err?.message ?? err) })
        }
      }

      async function applyBatch(updates) {
        if (state.busy || updates.length === 0) return
        set({ busy: true, error: '' })
        try {
          const res = await fetch(apiUrl('batch'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ updates }),
          })
          const data = await res.json()
          if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          applyServerPayload(data, {
            toast: data.liveReloaded ? t('toastBatchLive') : t('toastBatchRestart'),
            toastTone: data.liveReloaded ? 'ok' : 'warn',
          })
          if (data.liveReloaded && updates.some(u => u.enabled)) {
            setTimeout(() => { void fetchState(false) }, 2500)
          }
        } catch (err) {
          set({ busy: false, error: String(err?.message ?? err) })
        }
      }

      async function importServers(serverNames) {
        if (state.busy || serverNames.length === 0) return
        set({ busy: true, error: '' })
        try {
          const res = await fetch(apiUrl('import'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ serverNames, enabled: true }),
          })
          const data = await res.json()
          if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          const count = Array.isArray(data.importedIds) ? data.importedIds.length : 0
          applyServerPayload(data, {
            toast: count > 0
              ? (data.liveReloaded ? t('toastImportLive', count) : t('toastImportRestart', count))
              : t('toastImportNone'),
            toastTone: data.liveReloaded ? 'ok' : 'warn',
          })
          if (data.liveReloaded && count > 0) {
            setTimeout(() => { void fetchState(false) }, 2500)
          }
        } catch (err) {
          set({ busy: false, error: String(err?.message ?? err) })
        }
      }

      return {
        get: () => state,
        subscribe(fn) {
          listeners.add(fn)
          refCount++
          if (refCount === 1) {
            void fetchState(false).then(schedulePoll)
          }
          return () => {
            listeners.delete(fn)
            refCount--
            if (refCount <= 0 && pollTimer) {
              clearTimeout(pollTimer)
              pollTimer = null
            }
          }
        },
        toggleOpen() {
          const next = !state.open
          set({ open: next })
          if (next) void fetchState(true)
          schedulePoll()
        },
        close() {
          if (state.open) {
            set({ open: false })
            schedulePoll()
          }
        },
        refresh: () => fetchState(true),
        toggleOne,
        applyBatch,
        importServers,
      }
    })()

    function useMcpStore() {
      const [snap, setSnap] = React.useState(store.get())
      React.useEffect(() => store.subscribe(setSnap), [])
      return snap
    }

    function McpPickerPill() {
      const snap = useMcpStore()
      const enabledItems = snap.items.filter(i => i.enabled)
      let label = 'MCP'
      if (snap.loading) {
        label = 'MCP…'
      } else if (enabledItems.length === 0) {
        label = snap.discoveredCount > 0 ? t('pillFound', snap.discoveredCount) : t('pillOff')
      } else if (enabledItems.length <= 4) {
        label = `MCP(${enabledItems.length}): ${enabledItems.map(i => i.serverName).join(' · ')}`
      } else {
        label = `MCP(${enabledItems.length}/${snap.totalCount}): ${enabledItems.slice(0, 3).map(i => i.serverName).join(' · ')} +${enabledItems.length - 3}`
      }

      const tooltipLines = enabledItems.length > 0
        ? [t('tooltipEnabledHead'), ...enabledItems.map(i => `• ${i.serverName} (${i.label})${i.toolCount ? ` · ${t('toolsUnit', i.toolCount)}` : ''}`)]
        : [t('tooltipEmpty')]
      if (snap.discoveredCount > 0) {
        tooltipLines.push(t('tooltipFound', snap.discoveredCount))
      }
      if (snap.needsRestart) tooltipLines.push(t('tooltipRestart'))

      const cls = [
        'dmcp-pill',
        snap.open ? 'is-open' : '',
        enabledItems.length > 0 ? 'is-active' : '',
        snap.needsRestart ? 'is-pending' : '',
      ].filter(Boolean).join(' ')

      return h('div', { className: 'dmcp-pill-wrap' }, [
        h('button', {
          key: 'btn',
          type: 'button',
          className: cls,
          title: tooltipLines.join('\n'),
          'aria-expanded': snap.open,
          onClick: () => store.toggleOpen(),
        }, [
          h('span', { key: 'dot', className: 'dmcp-dot', 'aria-hidden': 'true' }),
          h('span', { key: 'txt', className: 'dmcp-pill-text' }, label),
        ]),
      ])
    }

    function McpPickerPanel() {
      const snap = useMcpStore()
      const [query, setQuery] = React.useState('')
      const [inspectId, setInspectId] = React.useState('')

      React.useEffect(() => {
        if (!snap.open) return
        const onKeyDown = (ev) => {
          if (ev.key === 'Escape') store.close()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [snap.open])

      if (!snap.open) return null

      const q = query.trim().toLowerCase()
      const matchQuery = (item) => (
        q === ''
        || item.serverName.toLowerCase().includes(q)
        || (item.label || '').toLowerCase().includes(q)
        || (item.id || '').toLowerCase().includes(q)
        || (item.source || '').toLowerCase().includes(q)
      )

      const filtered = snap.items.filter(matchQuery)
      const filteredDiscovered = snap.discovered.filter(matchQuery)

      const extraGroups = [...new Set(snap.items.map(i => i.group))].filter(g => !GROUP_ORDER.includes(g))
      const orderedGroups = [...GROUP_ORDER, ...extraGroups]
      const byGroup = new Map()
      for (const g of orderedGroups) byGroup.set(g, [])
      for (const item of filtered) {
        const g = byGroup.has(item.group) ? item.group : 'other'
        byGroup.get(g).push(item)
      }

      const hasGroup = (g) => snap.items.some(i => i.group === g)
      const inspectedItem = inspectId ? snap.items.find(i => i.id === inspectId) : null

      const groupTitle = (gKey) => {
        const localized = (DICTS[lang()]?.groupLabels || {})[gKey]
        if (lang() === 'en' && localized) return localized
        return snap.groups?.[gKey] || localized || gKey
      }

      const applyPreset = (mode) => {
        const desired = snap.items.map(item => {
          if (mode === 'all') return { id: item.id, enabled: true }
          if (mode === 'none') return { id: item.id, enabled: false }
          if (mode === 'daily') return { id: item.id, enabled: item.group === 'daily' }
          if (mode === 'add-dev') return { id: item.id, enabled: item.enabled || item.group === 'dev' }
          if (mode === 'add-office') return { id: item.id, enabled: item.enabled || item.group === 'office' }
          if (mode === 'add-eng') return { id: item.id, enabled: item.enabled || item.group === 'engineering' }
          return { id: item.id, enabled: item.enabled }
        })
        const diff = desired.filter((u, idx) => u.enabled !== snap.items[idx].enabled)
        if (diff.length > 0) void store.applyBatch(diff)
      }

      const totalEntries = snap.totalCount + snap.discoveredCount

      return h('div', { className: 'dmcp-panel' }, [
        h('div', { key: 'head', className: 'dmcp-head' }, [
          h('span', { key: 't', className: 'dmcp-title' }, t('panelTitle')),
          h('span', { key: 'c', className: 'dmcp-badge' }, t('selectedBadge', snap.enabledCount, snap.totalCount)),
          snap.totalTools > 0
            ? h('span', { key: 'tc', className: 'dmcp-badge' }, t('mountedBadge', snap.totalTools))
            : null,
          snap.discoveredCount > 0
            ? h('span', { key: 'dc', className: 'dmcp-badge is-discover' }, t('discoveredBadge', snap.discoveredCount))
            : null,
          totalEntries > 6
            ? h('input', {
              key: 'search',
              type: 'search',
              className: 'dmcp-search',
              placeholder: t('searchPlaceholder'),
              value: query,
              onChange: (ev) => setQuery(ev.target.value),
            })
            : null,
          h('span', { key: 'sp', className: 'dmcp-spacer' }),
          hasGroup('daily')
            ? h('button', { key: 'p-daily', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('daily') }, t('presetDaily'))
            : null,
          hasGroup('dev')
            ? h('button', { key: 'p-dev', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('add-dev') }, t('presetDev'))
            : null,
          hasGroup('office')
            ? h('button', { key: 'p-off', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('add-office') }, t('presetOffice'))
            : null,
          hasGroup('engineering')
            ? h('button', { key: 'p-eng', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('add-eng') }, t('presetEng'))
            : null,
          snap.totalCount > 0
            ? h('button', { key: 'p-all', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('all') }, t('presetAll'))
            : null,
          snap.totalCount > 0
            ? h('button', { key: 'p-none', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, onClick: () => applyPreset('none') }, t('presetNone'))
            : null,
          h('button', { key: 'ref', type: 'button', className: 'dmcp-qbtn', disabled: snap.busy, title: t('refreshTitle'), onClick: () => store.refresh() }, '↻'),
          h('button', { key: 'cls', type: 'button', className: 'dmcp-qbtn', title: t('closeTitle'), onClick: () => store.close() }, '✕'),
        ]),

        h('div', { key: 'body', className: 'dmcp-body' }, [
          filtered.length === 0 && filteredDiscovered.length === 0
            ? h('div', { key: 'empty', className: 'dmcp-empty' },
              totalEntries === 0 ? t('emptyNone') : t('emptyMatch', query)
            )
            : null,

          ...orderedGroups.map(gKey => {
            const list = byGroup.get(gKey) || []
            if (list.length === 0) return null
            return h('div', { key: gKey }, [
              h('div', { key: 'gt', className: 'dmcp-group-title' }, groupTitle(gKey)),
              h('div', { key: 'gr', className: 'dmcp-grid' },
                list.map(item => {
                  const isMismatch = item.enabled !== item.active
                  let statusText = t('statusOff')
                  let statusCls = 'dmcp-status is-off'
                  const canInspect = !isMismatch && item.active
                  if (isMismatch) {
                    statusText = item.enabled ? t('statusPendingOn') : t('statusPendingOff')
                    statusCls = 'dmcp-status is-pending'
                  } else if (item.active) {
                    statusText = item.toolCount > 0 ? t('statusLiveCount', item.toolCount) : t('statusLive')
                    statusCls = 'dmcp-status is-live'
                  }
                  return h('label', {
                    key: item.id,
                    className: `dmcp-item${item.enabled ? ' is-checked' : ''}`,
                    title: `${item.id} (${item.label})`,
                  }, [
                    h('input', {
                      key: 'cb',
                      type: 'checkbox',
                      checked: item.enabled,
                      disabled: snap.busy,
                      onChange: (ev) => store.toggleOne(item.id, ev.target.checked),
                    }),
                    h('span', { key: 'info', className: 'dmcp-item-info' }, [
                      h('span', { key: 'n', className: 'dmcp-item-name' }, item.serverName),
                      h('span', { key: 's', className: 'dmcp-item-sub' }, item.label),
                    ]),
                    canInspect
                      ? h('button', {
                        key: 'st',
                        type: 'button',
                        className: statusCls,
                        onClick: (ev) => {
                          ev.preventDefault()
                          ev.stopPropagation()
                          setInspectId(cur => cur === item.id ? '' : item.id)
                        },
                      }, statusText)
                      : h('span', { key: 'st', className: statusCls }, statusText),
                  ])
                })
              ),
            ])
          }),

          inspectedItem
            ? h('div', { key: 'tools-drawer', className: 'dmcp-tools-drawer' }, [
              h('div', { key: 'th', className: 'dmcp-tools-head' }, [
                h('span', { key: 'tt' }, t('toolsDrawerTitle', inspectedItem.serverName, inspectedItem.toolCount)),
                h('button', {
                  key: 'tc',
                  type: 'button',
                  className: 'dmcp-qbtn',
                  onClick: () => setInspectId(''),
                }, '✕'),
              ]),
              Array.isArray(inspectedItem.tools) && inspectedItem.tools.length > 0
                ? h('div', { key: 'tl', className: 'dmcp-tools-list' },
                  inspectedItem.tools.map(toolName => h('span', { key: toolName, className: 'dmcp-tool-chip' }, toolName))
                )
                : h('div', { key: 'te', className: 'dmcp-item-sub' }, t('toolsDrawerEmpty')),
            ])
            : null,

          filteredDiscovered.length > 0
            ? h('div', { key: 'discovered', className: filtered.length > 0 ? 'dmcp-divider' : '' }, [
              h('div', { key: 'dh', className: 'dmcp-group-head' }, [
                h('div', { key: 'dt', className: 'dmcp-group-title' }, t('discoveredHead', filteredDiscovered.length)),
                h('button', {
                  key: 'imp-all',
                  type: 'button',
                  className: 'dmcp-qbtn is-accent',
                  disabled: snap.busy,
                  onClick: () => store.importServers(filteredDiscovered.map(d => d.serverName)),
                }, t('importAll', filteredDiscovered.length)),
              ]),
              h('div', { key: 'dg', className: 'dmcp-grid' },
                filteredDiscovered.map(item => h('div', {
                  key: `disc-${item.serverName}`,
                  className: 'dmcp-item is-discovered',
                  title: `${t('sourceLabel', (item.sources || [item.source]).join(' / '))}\n${t('cmdLabel', item.summary)}`,
                }, [
                  h('span', { key: 'info', className: 'dmcp-item-info' }, [
                    h('span', { key: 'n', className: 'dmcp-item-name' }, item.serverName),
                    h('span', { key: 's', className: 'dmcp-item-sub' }, `${item.source} · ${item.label}`),
                  ]),
                  h('button', {
                    key: 'btn',
                    type: 'button',
                    className: 'dmcp-import-btn',
                    disabled: snap.busy,
                    onClick: () => store.importServers([item.serverName]),
                  }, t('importOne')),
                ]))
              ),
            ])
            : null,
        ]),

        h('div', {
          key: 'foot',
          className: `dmcp-foot${snap.error ? ' is-warn' : snap.needsRestart ? ' is-warn' : snap.toastTone === 'ok' ? ' is-ok' : ''}`,
        }, [
          h('span', { key: 'msg' },
            snap.error
              ? t('footError', snap.error)
              : snap.toast
                ? snap.toast
                : snap.needsRestart
                  ? t('footRestart')
                  : t('footDefault')
          ),
        ]),
      ])
    }

    return {
      inject: ['slots'],

      apply(ctx) {
        try {
          ctx.effect(installStyles, 'dsh-mcp-radar: styles')
        } catch (err) {
          try { console.warn('[dsh-mcp-radar] styles failed:', err) } catch { /* ignore */ }
        }
        try {
          ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'mcp-radar-panel',
            order: 12,
          }, McpPickerPanel))
        } catch (err) {
          try { console.warn('[dsh-mcp-radar] panel slot failed:', err) } catch { /* ignore */ }
        }
        try {
          ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
            name: 'conversation.input.right',
            id: 'mcp-radar-pill',
            order: 24,
          }, McpPickerPill))
        } catch (err) {
          try { console.warn('[dsh-mcp-radar] pill slot failed:', err) } catch { /* ignore */ }
        }
      },
    }
  },
})
