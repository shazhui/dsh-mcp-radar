import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { discoverLocalMcps, toPublicDiscovered } from '../lib/discover.js'
import { appendMcpEntries, inferMeta, readMcpEntries } from '../lib/patch-store.js'

test('discoverLocalMcps scans multiple AI clients, deduplicates, and redacts secrets', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-mcp-discover-'))
  const home = join(root, 'home')
  const appData = join(root, 'appdata')
  const cwd = join(root, 'workspace')

  try {
    // Cursor config
    mkdirSync(join(home, '.cursor'), { recursive: true })
    writeFileSync(join(home, '.cursor', 'mcp.json'), JSON.stringify({
      mcpServers: {
        supabase: {
          command: 'npx',
          args: ['-y', '@supabase/mcp-server'],
          env: { SUPABASE_TOKEN: 'super-secret-value' },
        },
      },
    }), 'utf8')

    // Antigravity config (overlapping supabase + new playwright)
    mkdirSync(join(home, '.gemini', 'antigravity'), { recursive: true })
    writeFileSync(join(home, '.gemini', 'antigravity', 'mcp_config.json'), JSON.stringify({
      mcpServers: {
        supabase: { command: 'npx', args: ['-y', '@supabase/mcp-server'] },
        playwright: { url: 'http://127.0.0.1:8931/mcp', type: 'streamable-http' },
      },
    }), 'utf8')

    // Workspace .mcp.json
    mkdirSync(cwd, { recursive: true })
    writeFileSync(join(cwd, '.mcp.json'), JSON.stringify({
      servers: {
        'my-kicad': { command: 'kicad-mcp', args: ['--stdio'] },
      },
    }), 'utf8')

    const { discovered, scannedSources } = discoverLocalMcps({ home, appData, cwd, platform: 'win32' })
    assert.equal(scannedSources.length, 3)
    assert.equal(discovered.length, 3)

    const supa = discovered.find(d => d.serverName === 'supabase')
    assert.ok(supa)
    assert.deepEqual(supa.sources, ['Cursor', 'Antigravity'])
    assert.equal(supa.env.SUPABASE_TOKEN, 'super-secret-value')

    const pub = toPublicDiscovered(supa, inferMeta(supa.serverName))
    assert.deepEqual(pub.envKeys, ['SUPABASE_TOKEN'])
    assert.equal('env' in pub, false, 'public payload must never expose secret env values')
    assert.equal(pub.group, 'dev')

    const pw = discovered.find(d => d.serverName === 'playwright')
    assert.equal(pw.transport, 'http')
    assert.equal(pw.url, 'http://127.0.0.1:8931/mcp')

    const kicad = discovered.find(d => d.serverName === 'my-kicad')
    assert.equal(inferMeta(kicad.serverName).group, 'engineering')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('appendMcpEntries imports discovered MCPs idempotently into cordis.patch.yml', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mcp-import-'))
  const patchPath = join(dir, 'cordis.patch.yml')
  try {
    // Importing into a brand-new / missing cordis.patch.yml
    const r1 = appendMcpEntries(patchPath, [
      {
        serverName: 'supabase',
        source: 'Cursor',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@supabase/mcp-server'],
        env: { TOKEN: 'abc' },
      },
      {
        serverName: 'playwright',
        source: 'Antigravity',
        transport: 'http',
        url: 'http://127.0.0.1:8931/mcp',
      },
    ])
    assert.deepEqual(r1.addedIds, ['mcp-supabase', 'mcp-playwright'])
    assert.equal(r1.entries.length, 2)
    assert.equal(r1.entries[0].enabled, true)

    // Importing the same server again is a no-op
    const r2 = appendMcpEntries(patchPath, [
      { serverName: 'supabase', source: 'Cursor', transport: 'stdio', command: 'npx' },
    ])
    assert.deepEqual(r2.addedIds, [])
    assert.equal(readMcpEntries(patchPath).length, 2)

    const raw = readFileSync(patchPath, 'utf8')
    assert.ok(raw.includes('# Imported from Cursor by dsh-mcp-radar'))
    assert.ok(raw.includes("url: 'http://127.0.0.1:8931/mcp'"))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
