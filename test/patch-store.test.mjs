import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { readMcpEntries, updateMcpEntries } from '../lib/patch-store.js'

const SAMPLE_YML = `# header comment
- id: other-plugin
  name: some-other-plugin
  config:
    enabled: true
- insert:
    # daily tool
    - id: mcp-everything
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: everything # inline comment
        transport: stdio
        command: 'everything.exe'
    - id: custom-github
      name: '@deepseek-ai/dsh-mcp-client'
      disabled: true # disabled by default
      config:
        serverName: github
        transport: stdio
        command: 'gh-mcp.exe'
`

function withTempPatch(content, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mcp-radar-'))
  const file = join(dir, 'cordis.patch.yml')
  writeFileSync(file, content, 'utf8')
  try {
    return fn(file)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('readMcpEntries parses MCP entries with inline comments and non-mcp- ids', () => {
  withTempPatch(SAMPLE_YML, (file) => {
    const entries = readMcpEntries(file)
    assert.equal(entries.length, 2)
    assert.equal(entries[0].id, 'mcp-everything')
    assert.equal(entries[0].serverName, 'everything')
    assert.equal(entries[0].enabled, true)
    assert.equal(entries[0].group, 'daily')

    assert.equal(entries[1].id, 'custom-github')
    assert.equal(entries[1].serverName, 'github')
    assert.equal(entries[1].enabled, false)
    assert.equal(entries[1].group, 'dev')
  })
})

test('readMcpEntries supports custom meta overrides', () => {
  withTempPatch(SAMPLE_YML, (file) => {
    const entries = readMcpEntries(file, {
      meta: {
        github: { group: 'devops', label: 'My GitHub' },
      },
    })
    assert.equal(entries[1].group, 'devops')
    assert.equal(entries[1].label, 'My GitHub')
  })
})

test('updateMcpEntries preserves comments, formatting, and line endings', () => {
  const crlf = SAMPLE_YML.replace(/\n/g, '\r\n')
  withTempPatch(crlf, (file) => {
    const after = updateMcpEntries(file, [
      { id: 'mcp-everything', enabled: false },
      { id: 'custom-github', enabled: true },
    ])
    assert.equal(after[0].enabled, false)
    assert.equal(after[1].enabled, true)

    const raw = readFileSync(file, 'utf8')
    assert.ok(raw.includes('\r\n'), 'should preserve CRLF line endings')
    assert.ok(raw.includes('# header comment'), 'should preserve top comments')
    assert.ok(raw.includes('# daily tool'), 'should preserve inline block comments')
    assert.ok(raw.includes('serverName: everything # inline comment'), 'should preserve untouched config lines')
    assert.ok(!raw.includes('disabled: true # disabled by default'), 'enabling should remove disabled line')
  })
})
