/**
 * Cross-platform MCP auto-discovery engine.
 *
 * Scans standard MCP configuration files from popular AI clients and editors
 * on Windows, macOS, and Linux, plus workspace-level `.mcp.json` files, so
 * `dsh-mcp-radar` works out of the box on any computer.
 *
 * Security: secret env/header values are kept server-side for import only;
 * `toPublicDiscovered()` strips values before sending anything over HTTP.
 *
 * @module dsh-mcp-radar/discover
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/**
 * Known MCP configuration locations across Windows / macOS / Linux.
 * @param {{ home?: string, appData?: string, cwd?: string, platform?: string, extraPaths?: Array<string | { path: string, source?: string }> }} [env]
 */
export function getDiscoverySources(env = {}) {
  const home = env.home || homedir()
  const platform = env.platform || process.platform
  const appData = env.appData || process.env.APPDATA || join(home, 'AppData', 'Roaming')
  const cwd = env.cwd || process.cwd()

  const sources = []
  const add = (source, filePath) => {
    if (filePath) sources.push({ source, path: resolve(filePath) })
  }

  // 1. Claude Desktop
  if (platform === 'win32') {
    add('Claude Desktop', join(appData, 'Claude', 'claude_desktop_config.json'))
  } else if (platform === 'darwin') {
    add('Claude Desktop', join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'))
  } else {
    add('Claude Desktop', join(home, '.config', 'Claude', 'claude_desktop_config.json'))
  }

  // 2. Claude Code
  add('Claude Code', join(home, '.claude.json'))
  add('Claude Code', join(home, '.claude', 'settings.json'))

  // 3. Cursor
  add('Cursor', join(home, '.cursor', 'mcp.json'))

  // 4. Windsurf
  add('Windsurf', join(home, '.codeium', 'windsurf', 'mcp_config.json'))

  // 5. Antigravity / Gemini CLI
  add('Antigravity', join(home, '.gemini', 'antigravity', 'mcp_config.json'))
  add('Gemini CLI', join(home, '.gemini', 'settings.json'))

  // 6. VS Code & Cline / Roo Code
  const vscodeUserDir = platform === 'win32'
    ? join(appData, 'Code', 'User')
    : platform === 'darwin'
      ? join(home, 'Library', 'Application Support', 'Code', 'User')
      : join(home, '.config', 'Code', 'User')
  add('VS Code', join(vscodeUserDir, 'mcp.json'))
  add('Cline', join(vscodeUserDir, 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'))
  add('Roo Code', join(vscodeUserDir, 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings', 'mcp_settings.json'))

  // 7. Workspace-level MCP configs
  add('Workspace', join(cwd, '.mcp.json'))
  add('Workspace Cursor', join(cwd, '.cursor', 'mcp.json'))
  add('Workspace VS Code', join(cwd, '.vscode', 'mcp.json'))

  // 8. User-configured extra paths
  if (Array.isArray(env.extraPaths)) {
    for (const item of env.extraPaths) {
      if (typeof item === 'string' && item.trim()) {
        add('Custom', item.trim())
      } else if (item && typeof item === 'object' && typeof item.path === 'string' && item.path.trim()) {
        add(typeof item.source === 'string' && item.source.trim() ? item.source.trim() : 'Custom', item.path.trim())
      }
    }
  }

  // Deduplicate by resolved path
  const seen = new Set()
  return sources.filter((s) => {
    const key = platform === 'win32' ? s.path.toLowerCase() : s.path
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * Normalize one MCP server definition from JSON (`mcpServers` / `servers` / `mcp.servers`).
 * @param {string} rawName
 * @param {unknown} rawCfg
 * @param {string} source
 * @param {string} sourcePath
 */
function normalizeServerDef(rawName, rawCfg, source, sourcePath) {
  if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) return null
  const cfg = /** @type {Record<string, any>} */ (rawCfg)
  const serverName = String(rawName || '').trim()
  if (!serverName) return null

  const command = typeof cfg.command === 'string' ? cfg.command.trim() : ''
  const url = typeof cfg.url === 'string'
    ? cfg.url.trim()
    : (typeof cfg.serverUrl === 'string' ? cfg.serverUrl.trim() : (typeof cfg.httpUrl === 'string' ? cfg.httpUrl.trim() : ''))

  if (!command && !url) return null

  let transport = typeof cfg.transport === 'string'
    ? cfg.transport.trim().toLowerCase()
    : (typeof cfg.type === 'string' ? cfg.type.trim().toLowerCase() : '')

  if (!transport) {
    transport = command ? 'stdio' : 'http'
  }
  if (transport === 'streamablehttp' || transport === 'streamable-http' || transport === 'streamable_http') {
    transport = 'http'
  }

  const args = Array.isArray(cfg.args) ? cfg.args.map(String) : []
  const cwd = typeof cfg.cwd === 'string' ? cfg.cwd.trim() : ''

  const env = {}
  if (cfg.env && typeof cfg.env === 'object' && !Array.isArray(cfg.env)) {
    for (const [k, v] of Object.entries(cfg.env)) {
      if (v !== undefined && v !== null) env[String(k)] = String(v)
    }
  }

  const headers = {}
  if (cfg.headers && typeof cfg.headers === 'object' && !Array.isArray(cfg.headers)) {
    for (const [k, v] of Object.entries(cfg.headers)) {
      if (v !== undefined && v !== null) headers[String(k)] = String(v)
    }
  }

  return {
    serverName,
    source,
    sourcePath,
    transport,
    command,
    args,
    cwd,
    url,
    env,
    headers,
    disabledInSource: cfg.disabled === true,
  }
}

/**
 * Extract `mcpServers` / `servers` map from a parsed JSON config file.
 * @param {unknown} parsed
 * @returns {Record<string, unknown>}
 */
function extractServerMap(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const doc = /** @type {Record<string, any>} */ (parsed)
  const merged = {}
  const candidates = [
    doc.mcpServers,
    doc.servers,
    doc.mcp?.servers,
  ]
  for (const map of candidates) {
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      Object.assign(merged, map)
    }
  }
  return merged
}

/**
 * Scan all known local MCP config files and return discovered MCP servers
 * (deduplicated by lowercase serverName; first match wins, while keeping all sources).
 *
 * @param {{ home?: string, appData?: string, cwd?: string, platform?: string, extraPaths?: Array<string | { path: string, source?: string }> }} [env]
 */
export function discoverLocalMcps(env = {}) {
  const sources = getDiscoverySources(env)
  /** @type {Map<string, any>} */
  const found = new Map()
  const scannedSources = []

  for (const { source, path: filePath } of sources) {
    if (!existsSync(filePath)) continue
    let parsed
    try {
      const text = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')
      parsed = JSON.parse(text)
    } catch {
      continue
    }
    scannedSources.push({ source, path: filePath })
    const map = extractServerMap(parsed)
    for (const [rawName, rawCfg] of Object.entries(map)) {
      const def = normalizeServerDef(rawName, rawCfg, source, filePath)
      if (!def) continue
      const key = def.serverName.toLowerCase()
      if (!found.has(key)) {
        found.set(key, { ...def, sources: [source] })
      } else {
        const existing = found.get(key)
        if (!existing.sources.includes(source)) existing.sources.push(source)
      }
    }
  }

  return {
    discovered: [...found.values()],
    scannedSources,
  }
}

/**
 * Strip secret env/header values before exposing discovered MCPs to the browser UI.
 * @param {ReturnType<typeof discoverLocalMcps>['discovered'][number]} item
 * @param {{ group: string, label: string }} meta
 */
export function toPublicDiscovered(item, meta) {
  return {
    serverName: item.serverName,
    label: meta.label,
    group: meta.group,
    source: item.source,
    sources: item.sources || [item.source],
    transport: item.transport,
    summary: item.command
      ? `${item.command}${item.args.length ? ` ${item.args[0]}` : ''}`
      : item.url,
    envKeys: Object.keys(item.env || {}),
  }
}
