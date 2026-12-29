import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { apply, scanLiveMcpTools } from '../lib/index.js'

const SAMPLE_YML = `- insert:
    - id: mcp-everything
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: everything
        transport: stdio
    - id: mcp-word
      name: '@deepseek-ai/dsh-mcp-client'
      disabled: true
      config:
        serverName: word
        transport: stdio
`

function createMockCtx(patchPath) {
  const routes = new Map()
  const commands = new Map()
  const started = []
  const stopped = []

  const entries = [
    {
      options: { id: 'mcp-everything', disabled: false },
      fiber: { dispose: async () => {} },
      async start() { started.push('mcp-everything'); this.fiber = { dispose: async () => {} } },
      async stop() { stopped.push('mcp-everything'); this.fiber = undefined },
    },
    {
      options: { id: 'mcp-word', disabled: true },
      fiber: undefined,
      async start() { started.push('mcp-word'); this.fiber = { dispose: async () => {} } },
      async stop() { stopped.push('mcp-word'); this.fiber = undefined },
    },
  ]

  const loader = { entries: () => entries }
  const tools = {
    schemas: () => [
      { name: 'mcp__everything__search_files' },
      { name: 'mcp__everything__get_file_info' },
    ],
  }

  const ctx = {
    logger: { info() {}, warn() {} },
    get(key) {
      if (key === 'loader') return loader
      if (key === 'tools') return tools
      return undefined
    },
    inject(deps, cb) {
      if (deps.includes('webServer')) {
        cb({
          webServer: {
            register(def) {
              routes.set(def.path, def.handler)
              return () => routes.delete(def.path)
            },
          },
        })
      }
      if (deps.includes('commands')) {
        cb({
          commands: {
            register(def) {
              commands.set(def.name, def)
              return () => commands.delete(def.name)
            },
          },
        })
      }
    },
  }

  apply(ctx, { patchPath })
  return { ctx, routes, commands, started, stopped }
}

async function invokeRoute(handler, { method = 'GET', body } = {}) {
  let status = 200
  let payload = ''
  const req = {
    method,
    headers: { host: '127.0.0.1:3000' },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body), 'utf8')
    },
  }
  const res = {
    writeHead(code) { status = code },
    end(text) { payload = String(text ?? '') },
  }
  await handler(req, res)
  return { status, json: JSON.parse(payload) }
}

test('scanLiveMcpTools maps mcp__<server>__<tool> schemas', () => {
  const ctx = {
    tools: {
      schemas: () => [
        { name: 'mcp__everything__search_files' },
        { name: 'word__get_document_text' },
        { name: 'unrelated_tool' },
      ],
    },
  }
  const map = scanLiveMcpTools(ctx, [{ serverName: 'everything' }, { serverName: 'word' }])
  assert.deepEqual(map.get('everything'), ['mcp__everything__search_files'])
  assert.deepEqual(map.get('word'), ['word__get_document_text'])
})

test('HTTP /state and /batch only reload changed MCP entries', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mcp-radar-idx-'))
  const file = join(dir, 'cordis.patch.yml')
  writeFileSync(file, SAMPLE_YML, 'utf8')
  try {
    const { routes, started, stopped } = createMockCtx(file)

    const s1 = await invokeRoute(routes.get('/api/mcp-radar/state'))
    assert.equal(s1.status, 200)
    assert.equal(s1.json.enabledCount, 1)
    assert.equal(s1.json.totalTools, 2)

    // Batch enabling both should NOT restart already-enabled mcp-everything
    const b1 = await invokeRoute(routes.get('/api/mcp-radar/batch'), {
      method: 'POST',
      body: {
        updates: [
          { id: 'mcp-everything', enabled: true },
          { id: 'mcp-word', enabled: true },
        ],
      },
    })
    assert.equal(b1.status, 200)
    assert.equal(b1.json.liveReloaded, true)
    assert.equal(b1.json.enabledCount, 2)
    assert.deepEqual(started, ['mcp-word'])
    assert.deepEqual(stopped, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('/mcp slash command reports status and toggles servers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mcp-radar-cmd-'))
  const file = join(dir, 'cordis.patch.yml')
  writeFileSync(file, SAMPLE_YML, 'utf8')
  try {
    const { commands, stopped } = createMockCtx(file)
    const cmd = commands.get('mcp')
    assert.ok(cmd)

    const res1 = await cmd.handler({ rawInput: 'status' })
    assert.equal(res1.kind, 'success')
    assert.ok(res1.text.includes('everything'))

    const res2 = await cmd.handler({ rawInput: 'off everything' })
    assert.equal(res2.kind, 'success')
    assert.deepEqual(stopped, ['mcp-everything'])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
