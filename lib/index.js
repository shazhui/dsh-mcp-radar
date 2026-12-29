/**
 * dsh-mcp-radar — Host half.
 *
 * 1. Scans configured `@deepseek-ai/dsh-mcp-client` entries from `cordis.patch.yml`.
 * 2. Auto-discovers MCP servers already installed/configured on this computer across
 *    Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Gemini CLI, VS Code,
 *    Cline/Roo Code, and workspace `.mcp.json` files — so it works on any machine.
 * 3. Inspects live `ctx.tools.schemas()` and Cordis loader state to report which
 *    MCPs are actively running and how many tools each exposes.
 * 4. Exposes `/api/mcp-radar/*` HTTP routes for state, toggle, batch, scan, and
 *    one-click import of discovered MCPs, with diff-only Cordis live hot-reload.
 *
 * @module dsh-mcp-radar
 */
import { dirname } from 'node:path'
import { discoverLocalMcps, toPublicDiscovered } from './discover.js'
import {
  GROUP_LABELS,
  appendMcpEntries,
  inferMeta,
  readMcpEntries,
  resolvePatchPath,
  updateMcpEntries,
} from './patch-store.js'

export const VERSION = '1.3.1'
export const name = 'dsh-mcp-radar'
const ROUTE_BASE = '/api/mcp-radar'
const MAX_BODY_BYTES = 64 * 1024
const DISCOVER_TTL_MS = 15 * 1000

function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  })
  response.end(payload)
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      const err = new Error('body too large')
      err.code = 'TOO_LARGE'
      throw err
    }
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function isLoopback(request) {
  const addr = request?.socket?.remoteAddress ?? ''
  return addr === '::1' || addr.startsWith('127.') || addr.startsWith('::ffff:127.')
}

function writeAllowed(request) {
  const origin = request.headers.origin
  if (typeof origin !== 'string' || origin.trim() === '') return true
  try {
    return new URL(origin).host === request.headers.host
  } catch {
    return false
  }
}

/**
 * Inspect live mounted tools from `ctx.tools.schemas()` and map them to MCP server names.
 */
export function scanLiveMcpTools(ctx, entries) {
  const serverNames = new Set(entries.map(e => e.serverName))
  const byServer = new Map()
  for (const s of serverNames) byServer.set(s, [])

  let schemas = []
  try {
    const toolsSvc = ctx.get?.('tools') ?? ctx.tools
    if (toolsSvc && typeof toolsSvc.schemas === 'function') {
      schemas = toolsSvc.schemas() || []
    }
  } catch {
    schemas = []
  }

  for (const schema of schemas) {
    const toolName = String(schema?.name ?? '')
    if (!toolName) continue

    const m1 = toolName.match(/^mcp[_-]{1,2}([a-zA-Z0-9_-]+?)[_-]{2}(.+)$/)
    if (m1 && serverNames.has(m1[1])) {
      byServer.get(m1[1]).push(toolName)
      continue
    }

    const m2 = toolName.match(/^([a-zA-Z0-9_-]+?)(?:__|:|\/)(.+)$/)
    if (m2 && serverNames.has(m2[1])) {
      byServer.get(m2[1]).push(toolName)
      continue
    }

    const metaServer = schema?.serverName || schema?.meta?.serverName || schema?.mcpServer
    if (typeof metaServer === 'string' && serverNames.has(metaServer)) {
      byServer.get(metaServer).push(toolName)
    }
  }

  return byServer
}

function getLoader(ctx) {
  return ctx.root?.get?.('loader')
    ?? ctx.get?.('loader')
    ?? ctx.root?.loader
    ?? ctx.loader
    ?? null
}

function listLoaderEntries(ctx) {
  try {
    const loader = getLoader(ctx)
    if (!loader) return []
    const raw = typeof loader.entries === 'function' ? loader.entries() : loader.entries
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    if (typeof raw[Symbol.iterator] === 'function') return [...raw]
    if (typeof raw === 'object') return Object.values(raw)
  } catch {
    /* ignore */
  }
  return []
}

function scanLoaderActiveIds(ctx, knownIds) {
  const active = new Set()
  for (const entry of listLoaderEntries(ctx)) {
    const id = entry?.options?.id || entry?.id
    if (typeof id === 'string' && (knownIds.has(id) || id.startsWith('mcp-'))) {
      const hasFiber = entry?.fiber != null || entry?.fork != null
      const isRunning = entry?.options?.disabled !== true && hasFiber
      if (isRunning) active.add(id)
    }
  }
  return active
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function tryLiveReload(ctx, updates) {
  if (updates.length === 0) return { liveReloaded: true, detail: 'no-op' }

  const loader = getLoader(ctx)
  if (!loader) return { liveReloaded: false, detail: 'loader-not-found' }

  const entryMap = new Map()
  for (const entry of listLoaderEntries(ctx)) {
    const id = entry?.options?.id || entry?.id
    if (typeof id === 'string') entryMap.set(id, entry)
  }

  let applied = 0
  let usedMethod = ''

  for (const { id, enabled } of updates) {
    const entry = entryMap.get(id)
    if (!entry) continue
    try {
      if (enabled) {
        if (entry.options && typeof entry.options === 'object') {
          entry.options.disabled = false
        }
        if (typeof entry.start === 'function') {
          await entry.start()
          usedMethod = 'entry.start'
          applied++
        } else if (typeof entry.update === 'function') {
          await entry.update({ ...entry.options, disabled: false })
          usedMethod = 'entry.update'
          applied++
        } else if (typeof entry.refresh === 'function') {
          await entry.refresh()
          usedMethod = 'entry.refresh'
          applied++
        }
      } else {
        if (entry.options && typeof entry.options === 'object') {
          entry.options.disabled = true
        }
        if (typeof entry.stop === 'function') {
          await entry.stop()
          usedMethod = 'entry.stop'
          applied++
        } else if (typeof entry.fiber?.dispose === 'function') {
          await entry.fiber.dispose()
          entry.fiber = undefined
          usedMethod = 'fiber.dispose'
          applied++
        } else if (typeof entry.update === 'function') {
          await entry.update({ ...entry.options, disabled: true })
          usedMethod = 'entry.update'
          applied++
        } else if (typeof entry.refresh === 'function') {
          await entry.refresh()
          usedMethod = 'entry.refresh'
          applied++
        }
      }
    } catch (err) {
      ctx.logger?.warn?.(`dsh-mcp-radar: live toggle failed for ${id}: ${err?.message ?? err}`)
    }
  }

  if (applied < updates.length) {
    try {
      if (typeof loader.read === 'function') {
        await loader.read()
        usedMethod = 'loader.read'
        applied = updates.length
      } else if (typeof loader.reload === 'function') {
        await loader.reload()
        usedMethod = 'loader.reload'
        applied = updates.length
      }
    } catch (err) {
      ctx.logger?.warn?.(`dsh-mcp-radar: loader reload failed: ${err?.message ?? err}`)
    }
  }

  if (applied > 0) {
    if (updates.some(u => u.enabled)) {
      await sleep(900)
    }
    return { liveReloaded: true, detail: usedMethod }
  }

  return { liveReloaded: false, detail: `matched=${entryMap.size}` }
}

export function apply(ctx, config) {
  const patchPath = resolvePatchPath(config?.patchPath)
  const storeOptions = {
    meta: config?.meta && typeof config.meta === 'object' ? config.meta : undefined,
  }
  const groupLabels = {
    ...GROUP_LABELS,
    ...(config?.groups && typeof config.groups === 'object' ? config.groups : {}),
  }
  const discoverEnv = {
    extraPaths: Array.isArray(config?.discoverPaths) ? config.discoverPaths : undefined,
    ...(config?.discoverEnv && typeof config.discoverEnv === 'object' ? config.discoverEnv : {}),
  }
  const autoDiscover = config?.autoDiscover !== false

  let pendingRestart = false
  let discoverCache = { at: 0, discovered: [], scannedSources: [] }

  function getDiscovery(force = false) {
    if (!autoDiscover) return { discovered: [], scannedSources: [] }
    const now = Date.now()
    if (!force && now - discoverCache.at < DISCOVER_TTL_MS) {
      return discoverCache
    }
    const res = discoverLocalMcps(discoverEnv)
    discoverCache = { at: now, ...res }
    return discoverCache
  }

  function buildState(options = {}) {
    const entries = readMcpEntries(patchPath, storeOptions)
    const knownIds = new Set(entries.map(e => e.id))
    const configuredNames = new Set(entries.map(e => e.serverName.toLowerCase()))
    const toolsByServer = scanLiveMcpTools(ctx, entries)
    const loaderActiveIds = scanLoaderActiveIds(ctx, knownIds)

    const items = entries.map((e) => {
      const tools = toolsByServer.get(e.serverName) || []
      const active = loaderActiveIds.size > 0
        ? loaderActiveIds.has(e.id) || tools.length > 0
        : (tools.length > 0 || (e.enabled && !pendingRestart))

      return {
        id: e.id,
        serverName: e.serverName,
        label: e.label,
        group: e.group,
        enabled: e.enabled,
        active,
        toolCount: tools.length,
        tools: tools.slice(0, 60),
      }
    })

    const scan = getDiscovery(options.forceScan === true)
    const discovered = scan.discovered
      .filter(d => !configuredNames.has(d.serverName.toLowerCase()))
      .map((d) => {
        const meta = inferMeta(d.serverName, '', `${d.command} ${d.url}`, storeOptions.meta)
        return toPublicDiscovered(d, meta)
      })

    const enabledCount = items.filter(i => i.enabled).length
    const activeCount = items.filter(i => i.active).length
    const totalTools = items.reduce((sum, i) => sum + i.toolCount, 0)
    const anyMismatch = items.some(i => i.enabled !== i.active)

    return {
      ok: true,
      version: VERSION,
      profileDir: dirname(patchPath),
      patchPath,
      groups: groupLabels,
      items,
      discovered,
      discoveredCount: discovered.length,
      scannedSources: scan.scannedSources.map(s => s.source),
      enabledCount,
      activeCount,
      totalCount: items.length,
      totalTools,
      needsRestart: pendingRestart || anyMismatch,
    }
  }

  function diffUpdates(requested) {
    const current = new Map(readMcpEntries(patchPath, storeOptions).map(e => [e.id, e.enabled]))
    return requested.filter(u => current.has(u.id) && current.get(u.id) !== u.enabled)
  }

  async function importDiscoveredByNames(serverNames, enabled = true) {
    const scan = getDiscovery(true)
    const wantSet = new Set(serverNames.map(s => String(s).trim().toLowerCase()).filter(Boolean))
    const matched = scan.discovered.filter(d => wantSet.has(d.serverName.toLowerCase()))
    if (matched.length === 0) {
      return { addedIds: [], reloadRes: { liveReloaded: true, detail: 'none-matched' } }
    }
    const { addedIds } = appendMcpEntries(patchPath, matched, { enabled, meta: storeOptions.meta })
    const reloadUpdates = addedIds.map(id => ({ id, enabled }))
    const reloadRes = await tryLiveReload(ctx, reloadUpdates)
    pendingRestart = !reloadRes.liveReloaded
    return { addedIds, reloadRes }
  }

  function allowed(request, response) {
    let rejection
    let service
    try {
      service = ctx.get?.('connection')
      rejection = service?.requestRejection?.(request)
    } catch {
      rejection = 403
    }
    const fenced = typeof rejection === 'number'
    const hasBrowserCred = Boolean(request?.headers?.cookie || request?.headers?.origin)
    const localScript = isLoopback(request) && !hasBrowserCred
    if (fenced && !localScript) {
      sendJson(response, rejection, { ok: false, error: 'request refused by host connection fence' })
      return false
    }
    if (!fenced && !service && !isLoopback(request)) {
      sendJson(response, 403, { ok: false, error: 'only loopback requests are accepted' })
      return false
    }
    return true
  }

  ctx.inject(['webServer'], (webCtx) => {
    const routes = [
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/state`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          const url = new URL(req.url ?? '/', 'http://localhost')
          const forceScan = url.searchParams.get('scan') === '1'
          sendJson(res, 200, buildState({ forceScan }))
        },
      },
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/scan`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          sendJson(res, 200, buildState({ forceScan: true }))
        },
      },
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/toggle`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          if (req.method !== 'POST' || !writeAllowed(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          try {
            const body = await readJsonBody(req)
            const id = typeof body?.id === 'string' ? body.id.trim() : ''
            if (!id || typeof body?.enabled !== 'boolean') {
              sendJson(res, 400, { ok: false, error: 'invalid payload: need { id, enabled }' })
              return
            }
            const changed = diffUpdates([{ id, enabled: body.enabled }])
            if (changed.length > 0) {
              updateMcpEntries(patchPath, changed, storeOptions)
            }
            const reloadRes = await tryLiveReload(ctx, changed)
            pendingRestart = !reloadRes.liveReloaded
            sendJson(res, 200, { ...buildState(), liveReloaded: reloadRes.liveReloaded, reloadDetail: reloadRes.detail })
          } catch (err) {
            const status = err?.code === 'TOO_LARGE' ? 413 : 500
            sendJson(res, status, { ok: false, error: String(err?.message ?? err) })
          }
        },
      },
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/batch`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          if (req.method !== 'POST' || !writeAllowed(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          try {
            const body = await readJsonBody(req)
            const updates = Array.isArray(body?.updates)
              ? body.updates.filter(u => typeof u?.id === 'string' && typeof u?.enabled === 'boolean')
              : []
            if (updates.length === 0) {
              sendJson(res, 400, { ok: false, error: 'invalid payload: need { updates: [{ id, enabled }] }' })
              return
            }
            const changed = diffUpdates(updates)
            if (changed.length > 0) {
              updateMcpEntries(patchPath, changed, storeOptions)
            }
            const reloadRes = await tryLiveReload(ctx, changed)
            pendingRestart = !reloadRes.liveReloaded
            sendJson(res, 200, { ...buildState(), liveReloaded: reloadRes.liveReloaded, reloadDetail: reloadRes.detail })
          } catch (err) {
            const status = err?.code === 'TOO_LARGE' ? 413 : 500
            sendJson(res, status, { ok: false, error: String(err?.message ?? err) })
          }
        },
      },
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/import`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          if (req.method !== 'POST' || !writeAllowed(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          try {
            const body = await readJsonBody(req)
            const names = Array.isArray(body?.serverNames)
              ? body.serverNames.filter(s => typeof s === 'string' && s.trim() !== '')
              : (typeof body?.serverName === 'string' && body.serverName.trim() !== '' ? [body.serverName.trim()] : [])
            if (names.length === 0) {
              sendJson(res, 400, { ok: false, error: 'invalid payload: need { serverName } or { serverNames: [...] }' })
              return
            }
            const enabled = body?.enabled !== false
            const { addedIds, reloadRes } = await importDiscoveredByNames(names, enabled)
            sendJson(res, 200, {
              ...buildState({ forceScan: true }),
              importedIds: addedIds,
              liveReloaded: reloadRes.liveReloaded,
              reloadDetail: reloadRes.detail,
            })
          } catch (err) {
            const status = err?.code === 'TOO_LARGE' ? 413 : 500
            sendJson(res, status, { ok: false, error: String(err?.message ?? err) })
          }
        },
      },
      {
        kind: 'exact',
        path: `${ROUTE_BASE}/health`,
        handler: async (req, res) => {
          if (!allowed(req, res)) return
          const loader = getLoader(ctx)
          const knownIds = new Set(readMcpEntries(patchPath, storeOptions).map(e => e.id))
          const mcpEntries = listLoaderEntries(ctx).filter((e) => {
            const id = String(e?.options?.id || e?.id || '')
            return knownIds.has(id) || id.startsWith('mcp-')
          })
          const scan = getDiscovery(false)
          sendJson(res, 200, {
            ok: true,
            version: VERSION,
            patchPath,
            autoDiscover,
            scannedSources: scan.scannedSources,
            hasLoader: Boolean(loader),
            loaderMethods: loader ? Object.getOwnPropertyNames(Object.getPrototypeOf(loader)).filter(k => k !== 'constructor') : [],
            mcpEntryCount: mcpEntries.length,
            sampleEntryMethods: mcpEntries[0] ? Object.getOwnPropertyNames(Object.getPrototypeOf(mcpEntries[0])).filter(k => k !== 'constructor') : [],
          })
        },
      },
    ]

    const disposers = routes.map(r => webCtx.webServer.register(r))
    return () => {
      for (const d of disposers) {
        try { d?.() } catch { /* ignore */ }
      }
    }
  })

  ctx.inject(['commands'], (cmdCtx) => {
    const dispose = cmdCtx.commands.register({
      name: 'mcp',
      description: '查看、扫描导入或热启停本机 MCP 服务',
      input: { hint: '[status | scan | import <name|all> | on <name> | off <name> | group <group> on|off]' },
      handler: async ({ rawInput }) => {
        const parts = String(rawInput ?? '').trim().split(/\s+/).filter(Boolean)
        const sub = (parts[0] || 'status').toLowerCase()
        const state = buildState({ forceScan: sub === 'scan' || sub === 'import' })

        if (sub === 'status' || sub === 'list') {
          const lines = state.items.map(i =>
            `${i.enabled ? '☑' : '☐'} ${i.serverName} (${i.label})${i.toolCount > 0 ? ` · ${i.toolCount} 工具` : ''}`
          )
          const tail = state.discoveredCount > 0
            ? `\n\n🔍 本机另发现 ${state.discoveredCount} 个可导入 MCP（来源：${[...new Set(state.discovered.map(d => d.source))].join('、')}），可用 /mcp scan 查看或 /mcp import <name|all> 导入。`
            : ''
          const head = state.items.length === 0
            ? `当前 cordis.patch.yml 中暂无已配置 MCP。`
            : `当前启用 ${state.enabledCount}/${state.totalCount} 个 MCP：\n` + lines.join('\n')
          return { kind: 'success', text: head + tail }
        }
        if (sub === 'scan') {
          if (state.discoveredCount === 0) {
            return { kind: 'success', text: '未在本机其他客户端（Claude / Cursor / VS Code / Windsurf / Antigravity 等）发现未导入的 MCP 服务。' }
          }
          const lines = state.discovered.map(d =>
            `• ${d.serverName} (${d.label}) · 来源: ${d.sources.join('/')} · ${d.transport}`
          )
          return {
            kind: 'success',
            text: `在本机发现 ${state.discoveredCount} 个可导入 MCP：\n${lines.join('\n')}\n\n执行 /mcp import <name> 或 /mcp import all 一键导入到 DSH。`,
          }
        }
        if (sub === 'import' && parts[1]) {
          const targetArg = parts[1].toLowerCase()
          const names = targetArg === 'all'
            ? state.discovered.map(d => d.serverName)
            : [parts[1]]
          if (names.length === 0) {
            return { kind: 'success', text: '没有可导入的新 MCP 服务。' }
          }
          const { addedIds, reloadRes } = await importDiscoveredByNames(names, true)
          if (addedIds.length === 0) {
            return { kind: 'error', text: `未找到可导入的 MCP: ${parts[1]}（可能已在配置中或未扫描到）` }
          }
          return {
            kind: 'success',
            text: `已导入并启用 ${addedIds.length} 个 MCP（${addedIds.join(', ')}）${reloadRes.liveReloaded ? '，已实时生效。' : '，已写入配置，重启 DSH 生效。'}`,
          }
        }
        if ((sub === 'on' || sub === 'off') && parts[1]) {
          const targetName = parts[1].toLowerCase()
          const target = state.items.find(i => i.serverName.toLowerCase() === targetName || i.id.toLowerCase() === targetName)
          if (!target) return { kind: 'error', text: `未找到 MCP: ${parts[1]}` }
          const want = sub === 'on'
          const changed = diffUpdates([{ id: target.id, enabled: want }])
          if (changed.length > 0) updateMcpEntries(patchPath, changed, storeOptions)
          const reloadRes = await tryLiveReload(ctx, changed)
          pendingRestart = !reloadRes.liveReloaded
          return {
            kind: 'success',
            text: `已${want ? '启用' : '禁用'} ${target.serverName}${reloadRes.liveReloaded ? '（已实时生效，可直接对话使用）' : '（已写入配置，重启 DSH 生效）'}。`,
          }
        }
        if (sub === 'group' && parts[1] && (parts[2] === 'on' || parts[2] === 'off')) {
          const gKey = parts[1].toLowerCase()
          const want = parts[2] === 'on'
          const matched = state.items.filter(i => i.group.toLowerCase() === gKey)
          if (matched.length === 0) return { kind: 'error', text: `未找到分组: ${parts[1]}` }
          const changed = diffUpdates(matched.map(i => ({ id: i.id, enabled: want })))
          if (changed.length > 0) updateMcpEntries(patchPath, changed, storeOptions)
          const reloadRes = await tryLiveReload(ctx, changed)
          pendingRestart = !reloadRes.liveReloaded
          return {
            kind: 'success',
            text: `分组 ${gKey} 已${want ? '启用' : '禁用'} ${matched.length} 个 MCP${reloadRes.liveReloaded ? '（已实时生效）' : '（已写入配置，重启 DSH 生效）'}。`,
          }
        }
        return { kind: 'error', text: '用法：/mcp [status | scan | import <name|all> | on <name> | off <name> | group <group> on|off]' }
      },
    })
    return () => { try { dispose?.() } catch { /* ignore */ } }
  })

  ctx.logger?.info?.(`dsh-mcp-radar v${VERSION} 已挂载 (patch=${patchPath}, autoDiscover=${autoDiscover})`)
}

export default { name, apply }
