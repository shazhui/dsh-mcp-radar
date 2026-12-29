import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const __dirname = dirname(fileURLToPath(import.meta.url))
const clientSource = readFileSync(join(__dirname, '..', 'lib', 'client.js'), 'utf8')

test('client bundle registers styles, dock panel, and composer pill slots', () => {
  let loadedModule = null
  const styles = new Map()
  const registeredSlots = []

  const fakeDocument = {
    baseURI: 'http://127.0.0.1:3000/',
    documentElement: { lang: 'en' },
    head: {
      appendChild(el) { styles.set(el.id, el) },
    },
    getElementById(id) { return styles.get(id) ?? null },
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        id: '',
        textContent: '',
        remove() { styles.delete(this.id) },
      }
    },
  }

  const fakeWindow = {
    __ModuleLoader__: {
      load(mod) { loadedModule = mod },
    },
    addEventListener() {},
    removeEventListener() {},
  }

  const fakeReact = {
    createElement(type, props, children) { return { type, props, children } },
    useState(init) { return [init, () => {}] },
    useEffect() {},
  }

  const sandbox = {
    window: fakeWindow,
    document: fakeDocument,
    navigator: { language: 'en-US' },
    URL,
    setTimeout,
    clearTimeout,
    console,
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, items: [], discovered: [] }) }),
  }

  vm.runInNewContext(clientSource, sandbox, { filename: 'lib/client.js' })
  assert.ok(loadedModule, 'client bundle must call window.__ModuleLoader__.load')
  assert.equal(loadedModule.id, 'dsh-mcp-radar')

  const plugin = loadedModule.factory((id) => {
    if (id === 'react') return fakeReact
    throw new Error(`Unexpected require: ${id}`)
  })

  assert.deepEqual([...plugin.inject], ['slots'])

  const disposers = []
  const ctx = {
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    },
    slots: {
      inject(_name, cb) { cb() },
      register(meta, component) {
        registeredSlots.push({ meta, component })
        return () => {}
      },
    },
  }

  plugin.apply(ctx)

  assert.ok(styles.has('dsh-mcp-radar-css'), 'stylesheet should be installed')
  assert.equal(registeredSlots.length, 2)
  assert.deepEqual(
    registeredSlots.map(s => s.meta.name).sort(),
    ['conversation.input.dock', 'conversation.input.right'],
  )

  // Verify cleanup removes injected style tag
  for (const d of disposers) d()
  assert.equal(styles.has('dsh-mcp-radar-css'), false)
})
