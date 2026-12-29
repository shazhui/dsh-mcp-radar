/**
 * Line-preserving reader, updater, and importer for MCP entries in `cordis.patch.yml`.
 *
 * Preserves all comments, indentation, and line endings when toggling `disabled`
 * or importing newly discovered MCP servers from other local AI clients.
 *
 * @module dsh-mcp-radar/patch-store
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Friendly defaults for well-known public MCP servers (overrideable via plugin config). */
export const DEFAULT_GROUP_META = Object.freeze({
  everything: { group: 'daily', label: 'File Search (Everything)' },
  filesystem: { group: 'daily', label: 'Filesystem' },
  fetch: { group: 'daily', label: 'Web Fetch' },
  word: { group: 'office', label: 'Word' },
  excel: { group: 'office', label: 'Excel' },
  powerpoint: { group: 'office', label: 'PowerPoint' },
  notion: { group: 'office', label: 'Notion' },
  obsidian: { group: 'office', label: 'Obsidian' },
  github: { group: 'dev', label: 'GitHub' },
  git: { group: 'dev', label: 'Git' },
  chrome_devtools: { group: 'dev', label: 'Chrome DevTools' },
  playwright: { group: 'dev', label: 'Playwright' },
  puppeteer: { group: 'dev', label: 'Puppeteer' },
  context7: { group: 'dev', label: 'Context7 Docs' },
  postgres: { group: 'dev', label: 'PostgreSQL' },
  sqlite: { group: 'dev', label: 'SQLite' },
  docker: { group: 'dev', label: 'Docker' },
  figma: { group: 'dev', label: 'Figma' },
  supabase: { group: 'dev', label: 'Supabase' },
  matlab: { group: 'engineering', label: 'MATLAB' },
  kicad: { group: 'engineering', label: 'KiCad EDA' },
  memory: { group: 'other', label: 'Memory Graph' },
  whisper: { group: 'other', label: 'Whisper Audio' },
})

export const GROUP_LABELS = Object.freeze({
  daily: '日常高频',
  dev: '开发 / 浏览器',
  office: 'Office / 文档',
  engineering: 'EDA / 工程仿真',
  other: '其他 / 辅助',
})

const GROUP_HEURISTICS = [
  { group: 'office', re: /\b(word|excel|ppt|powerpoint|docx|xlsx|pdf|docs|sheets|slides|notion|obsidian|feishu|lark|dingtalk)\b/i },
  { group: 'engineering', re: /\b(matlab|kicad|cad|spice|fpga|verilog|arduino|serial|oscilloscope|eda|engineering)\b/i },
  { group: 'dev', re: /\b(github|gitlab|git|linear|jira|sentry|postgres|mysql|sqlite|redis|mongo|docker|k8s|kubernetes|playwright|puppeteer|chrome|browser|devtools|figma|supabase|cloudflare|vercel|context7|stripe|vscode)\b/i },
  { group: 'daily', re: /\b(everything|filesystem|files|search|fetch|web|time|calendar|mail|gmail|windows|macos|clipboard|desktop|shell|terminal|weather)\b/i },
]

function prettifyName(name) {
  return String(name || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
    .trim()
}

/**
 * Infer group & display label for any MCP server across any computer.
 * @param {string} serverName
 * @param {string} [id]
 * @param {string} [hint]
 * @param {Record<string, { group?: string, label?: string }>} [customMeta]
 */
export function inferMeta(serverName, id = '', hint = '', customMeta = {}) {
  const key = String(serverName || '').trim()
  const low = key.toLowerCase()
  const override = customMeta?.[key] || customMeta?.[low] || customMeta?.[id] || {}
  const preset = DEFAULT_GROUP_META[low]

  let group = 'other'
  if (typeof override.group === 'string' && override.group.trim()) {
    group = override.group.trim()
  } else if (preset) {
    group = preset.group
  } else {
    const haystack = `${key} ${hint}`.replace(/[_-]+/g, ' ')
    for (const rule of GROUP_HEURISTICS) {
      if (rule.re.test(haystack)) {
        group = rule.group
        break
      }
    }
  }

  let label = prettifyName(key) || key
  if (typeof override.label === 'string' && override.label.trim()) {
    label = override.label.trim()
  } else if (preset) {
    label = preset.label
  }

  return { group, label }
}

/**
 * Resolve the active `cordis.patch.yml` path.
 * @param {string} [configuredPath]
 */
export function resolvePatchPath(configuredPath) {
  if (typeof configuredPath === 'string' && configuredPath.trim() !== '') {
    return configuredPath.trim()
  }
  const envProfile = process.env.DSH_PROFILE_DIR || process.env.DSH_PROFILE_PATH
  if (envProfile) {
    const candidate = join(envProfile, 'cordis.patch.yml')
    if (existsSync(candidate)) return candidate
  }
  const cwdCandidate = join(process.cwd(), 'cordis.patch.yml')
  if (existsSync(cwdCandidate)) return cwdCandidate

  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(dshHome, 'profiles', 'desktop', 'cordis.patch.yml')
}

/**
 * Strip surrounding YAML quotes and trailing unquoted comments.
 * @param {string} val
 */
function parseYamlScalar(val) {
  const s = String(val ?? '').trim()
  if (s.startsWith("'")) {
    const end = s.indexOf("'", 1)
    return end > 0 ? s.slice(1, end) : s.slice(1)
  }
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1)
    return end > 0 ? s.slice(1, end) : s.slice(1)
  }
  const commentIdx = s.search(/\s+#/)
  return (commentIdx >= 0 ? s.slice(0, commentIdx) : s).trim()
}

function yamlSingleQuote(value) {
  return `'${String(value ?? '').replace(/'/g, "''")}'`
}

function slugId(serverName) {
  const clean = String(serverName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `mcp-${clean || 'server'}`
}

/**
 * Parse all `@deepseek-ai/dsh-mcp-client` rows from `cordis.patch.yml`.
 * @param {string} patchPath
 * @param {{ meta?: Record<string, { group?: string, label?: string }> }} [options]
 */
export function readMcpEntries(patchPath, options = {}) {
  if (!existsSync(patchPath)) return []
  const customMeta = options?.meta && typeof options.meta === 'object' ? options.meta : {}
  const text = readFileSync(patchPath, 'utf8')
  const lines = text.split(/\r?\n/)
  const entries = []

  for (let i = 0; i < lines.length; i++) {
    const idMatch = lines[i].match(/^(\s*)-\s+id:\s*(.+?)\s*$/)
    if (!idMatch) continue
    const baseIndent = idMatch[1].length
    const id = parseYamlScalar(idMatch[2])

    let end = i + 1
    while (end < lines.length) {
      const line = lines[end]
      if (line.trim() !== '' && !line.trimStart().startsWith('#')) {
        const ind = line.match(/^(\s*)/)[1].length
        if (ind <= baseIndent) break
      }
      end++
    }

    let isMcp = false
    let disabled = false
    let serverName = ''
    let command = ''
    let url = ''
    let transport = 'stdio'

    for (let j = i + 1; j < end; j++) {
      const line = lines[j]
      const trimmed = line.trim()
      if (trimmed.startsWith('#') || trimmed === '') continue
      const ind = line.match(/^(\s*)/)[1].length
      if (ind === baseIndent + 2) {
        const nameMatch = trimmed.match(/^name:\s*(.+)$/)
        if (nameMatch && parseYamlScalar(nameMatch[1]) === '@deepseek-ai/dsh-mcp-client') {
          isMcp = true
        }
        const disMatch = trimmed.match(/^disabled:\s*(true|false)(?:\s+#.*)?$/i)
        if (disMatch) {
          disabled = disMatch[1].toLowerCase() === 'true'
        }
      } else if (ind >= baseIndent + 4) {
        const snMatch = trimmed.match(/^serverName:\s*(.+)$/)
        if (snMatch) serverName = parseYamlScalar(snMatch[1])
        const cmdMatch = trimmed.match(/^command:\s*(.+)$/)
        if (cmdMatch) command = parseYamlScalar(cmdMatch[1])
        const urlMatch = trimmed.match(/^url:\s*(.+)$/)
        if (urlMatch) url = parseYamlScalar(urlMatch[1])
        const trMatch = trimmed.match(/^transport:\s*(.+)$/)
        if (trMatch) transport = parseYamlScalar(trMatch[1])
      }
    }

    if (isMcp) {
      const key = serverName || id.replace(/^mcp-/, '')
      const meta = inferMeta(key, id, `${command} ${url}`, customMeta)
      entries.push({
        id,
        serverName: key,
        label: meta.label,
        group: meta.group,
        enabled: !disabled,
        command,
        url,
        transport,
        startLine: i,
        endLine: end,
      })
    }
    i = end - 1
  }

  return entries
}

function atomicWrite(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.mcp-radar.tmp`
  writeFileSync(tmpPath, content, 'utf8')
  renameSync(tmpPath, filePath)
}

/**
 * Atomically update `disabled` flags for one or more MCP entry ids in `cordis.patch.yml`.
 * @param {string} patchPath
 * @param {Array<{ id: string, enabled: boolean }>} updates
 * @param {{ meta?: Record<string, { group?: string, label?: string }> }} [options]
 */
export function updateMcpEntries(patchPath, updates, options = {}) {
  if (!existsSync(patchPath)) {
    throw new Error(`找不到配置文件: ${patchPath}`)
  }
  const updateMap = new Map(updates.map(u => [String(u.id), Boolean(u.enabled)]))
  const raw = readFileSync(patchPath, 'utf8')
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const lines = raw.split(/\r?\n/)
  const out = []

  for (let i = 0; i < lines.length; i++) {
    const idMatch = lines[i].match(/^(\s*)-\s+id:\s*(.+?)\s*$/)
    if (!idMatch) {
      out.push(lines[i])
      continue
    }

    const baseIndent = idMatch[1].length
    const id = parseYamlScalar(idMatch[2])
    if (!updateMap.has(id)) {
      out.push(lines[i])
      continue
    }

    const wantEnabled = updateMap.get(id)
    let end = i + 1
    while (end < lines.length) {
      const line = lines[end]
      if (line.trim() !== '' && !line.trimStart().startsWith('#')) {
        const ind = line.match(/^(\s*)/)[1].length
        if (ind <= baseIndent) break
      }
      end++
    }

    const fieldIndent = ' '.repeat(baseIndent + 2)
    out.push(lines[i])

    let handledDisabled = false
    let insertedAfterName = false
    for (let j = i + 1; j < end; j++) {
      const line = lines[j]
      const trimmed = line.trim()
      const ind = line.match(/^(\s*)/)[1].length

      if (ind === baseIndent + 2 && /^disabled:\s*(true|false)(?:\s+#.*)?$/i.test(trimmed)) {
        handledDisabled = true
        if (!wantEnabled) {
          out.push(`${fieldIndent}disabled: true`)
        }
        continue
      }

      out.push(line)

      if (ind === baseIndent + 2 && /^name:\s*/.test(trimmed) && !wantEnabled && !handledDisabled) {
        let hasLaterDisabled = false
        for (let k = j + 1; k < end; k++) {
          const kt = lines[k].trim()
          const ki = lines[k].match(/^(\s*)/)[1].length
          if (ki === baseIndent + 2 && /^disabled:\s*(true|false)(?:\s+#.*)?$/i.test(kt)) {
            hasLaterDisabled = true
            break
          }
        }
        if (!hasLaterDisabled) {
          out.push(`${fieldIndent}disabled: true`)
          handledDisabled = true
          insertedAfterName = true
        }
      }
    }

    if (!wantEnabled && !handledDisabled && !insertedAfterName) {
      out.push(`${fieldIndent}disabled: true`)
    }

    i = end - 1
  }

  atomicWrite(patchPath, out.join(eol))
  return readMcpEntries(patchPath, options)
}

/**
 * Format one discovered MCP server as a `@deepseek-ai/dsh-mcp-client` YAML block.
 */
function formatMcpBlock(def, indentSpaces, enabled) {
  const p = ' '.repeat(indentSpaces)
  const id = def.id || slugId(def.serverName)
  const lines = []
  if (def.source) {
    lines.push(`${p}# Imported from ${def.source} by dsh-mcp-radar`)
  }
  lines.push(`${p}- id: ${id}`)
  lines.push(`${p}  name: '@deepseek-ai/dsh-mcp-client'`)
  if (!enabled) {
    lines.push(`${p}  disabled: true`)
  }
  lines.push(`${p}  config:`)
  lines.push(`${p}    serverName: ${yamlSingleQuote(def.serverName)}`)
  lines.push(`${p}    transport: ${def.transport || (def.command ? 'stdio' : 'http')}`)
  if (def.command) {
    lines.push(`${p}    command: ${yamlSingleQuote(def.command)}`)
    if (Array.isArray(def.args) && def.args.length > 0) {
      lines.push(`${p}    args:`)
      for (const a of def.args) {
        lines.push(`${p}      - ${yamlSingleQuote(a)}`)
      }
    } else {
      lines.push(`${p}    args: []`)
    }
    if (def.cwd) {
      lines.push(`${p}    cwd: ${yamlSingleQuote(def.cwd)}`)
    }
  } else if (def.url) {
    lines.push(`${p}    url: ${yamlSingleQuote(def.url)}`)
    const headerEntries = Object.entries(def.headers || {})
    if (headerEntries.length > 0) {
      lines.push(`${p}    headers:`)
      for (const [k, v] of headerEntries) {
        lines.push(`${p}      ${yamlSingleQuote(k)}: ${yamlSingleQuote(v)}`)
      }
    }
  }
  const envEntries = Object.entries(def.env || {})
  if (envEntries.length > 0) {
    lines.push(`${p}    env:`)
    for (const [k, v] of envEntries) {
      lines.push(`${p}      ${k}: ${yamlSingleQuote(v)}`)
    }
  }
  lines.push(`${p}    startupTimeoutMs: 30000`)
  lines.push(`${p}    failOnStartupError: false`)
  return { id, lines }
}

/**
 * Import one or more discovered MCP servers into `cordis.patch.yml` (idempotent by serverName).
 *
 * @param {string} patchPath
 * @param {Array<{ serverName: string, source?: string, transport?: string, command?: string, args?: string[], cwd?: string, url?: string, env?: Record<string, string>, headers?: Record<string, string> }>} defs
 * @param {{ enabled?: boolean, meta?: Record<string, { group?: string, label?: string }> }} [options]
 */
export function appendMcpEntries(patchPath, defs, options = {}) {
  const wantEnabled = options.enabled !== false
  const existing = readMcpEntries(patchPath, options)
  const existingNames = new Set(existing.map(e => e.serverName.toLowerCase()))
  const existingIds = new Set(existing.map(e => e.id.toLowerCase()))

  const toAdd = []
  for (const def of defs) {
    const nameKey = String(def?.serverName || '').trim().toLowerCase()
    if (!nameKey || existingNames.has(nameKey)) continue
    let id = slugId(def.serverName)
    let suffix = 2
    while (existingIds.has(id.toLowerCase())) {
      id = `${slugId(def.serverName)}-${suffix++}`
    }
    existingNames.add(nameKey)
    existingIds.add(id.toLowerCase())
    toAdd.push({ ...def, id })
  }

  if (toAdd.length === 0) {
    return { addedIds: [], entries: existing }
  }

  const hasFile = existsSync(patchPath)
  const raw = hasFile ? readFileSync(patchPath, 'utf8') : ''
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const lines = raw === '' ? [] : raw.split(/\r?\n/)

  // Detect if the last `- insert:` block exists so we can append cleanly inside it
  let lastInsertIdx = -1
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^-\s+insert:\s*$/.test(lines[i])) {
      lastInsertIdx = i
      break
    }
  }

  const addedIds = []
  if (lastInsertIdx >= 0) {
    // Find end of that insert block (next top-level `- ` item or EOF)
    let insertEnd = lines.length
    for (let i = lastInsertIdx + 1; i < lines.length; i++) {
      const line = lines[i]
      if (line.trim() !== '' && !line.trimStart().startsWith('#') && !line.startsWith(' ')) {
        insertEnd = i
        break
      }
    }
    // Trim trailing blank lines inside block before inserting
    while (insertEnd > lastInsertIdx + 1 && lines[insertEnd - 1].trim() === '') {
      insertEnd--
    }
    const blockLines = []
    for (const def of toAdd) {
      const formatted = formatMcpBlock(def, 4, wantEnabled)
      addedIds.push(formatted.id)
      blockLines.push(...formatted.lines)
    }
    lines.splice(insertEnd, 0, ...blockLines)
  } else {
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
      lines.pop()
    }
    if (lines.length > 0) lines.push('')
    lines.push('- insert:')
    for (const def of toAdd) {
      const formatted = formatMcpBlock(def, 4, wantEnabled)
      addedIds.push(formatted.id)
      lines.push(...formatted.lines)
    }
  }

  const finalText = lines.join(eol) + eol
  atomicWrite(patchPath, finalText)
  return {
    addedIds,
    entries: readMcpEntries(patchPath, options),
  }
}
