// Execute client.js's loader factory with a tiny React shim and render the preview,
// then inspect the produced element tree (no DOM needed).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const src = readFileSync(join(root, 'client.js'), 'utf8')

const React = {
  createElement: (type, props, ...children) => ({
    type, // keep the function identity so the expander can call it
    props: props || {},
    children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
  }),
  Fragment: Symbol('Fragment'),
  useState: (v) => [v, () => {}],
  useEffect: () => {},
  useMemo: (f) => f(),
  useCallback: (f) => f,
  useRef: (v) => ({ current: v }),
  useSyncExternalStore: (_sub, get) => get(),
}

test('client slots render with the plugin stylesheet', () => {
  let factory
  globalThis.window = {
    __ModuleLoader__: { load: ({ factory: f }) => { factory = f } },
  }
  globalThis.document = { baseURI: 'http://127.0.0.1:61047/', activeElement: null, body: {}, addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) })
  globalThis.require = (name) => (name === 'react' ? React : undefined)

  // Evaluate just the factory body: the file calls window.__ModuleLoader__.load({...}).
  new Function('window', 'require', 'document', 'fetch', 'setInterval', 'clearInterval', src)(globalThis.window, globalThis.require, globalThis.document, globalThis.fetch, () => 0, () => {})
  const mod = factory(globalThis.require)
  assert.ok(typeof mod.apply === 'function')

  // Collect registered slot components.
  const regs = []
  mod.apply({
    locale: { bind: () => (k) => k, register: () => () => {}, snapshot: { active: 'zh' } },
    effect: (fn) => { try { fn() } catch {} },
    get: () => undefined,
    slots: {
      inject: (_name, fn) => { try { fn() } catch {} },
      register: (opts, Comp) => { regs.push({ opts, Comp }); return () => {} },
    },
    layout: { selectPanel: () => {} },
    configForms: undefined,
  })
  

  const preview = regs.find((r) => r.opts.name === 'sidebar.footer.action')
  const props = { t: (k) => k, lang: 'zh', store: {}, openDashboard: () => {}, ui: {}, ...preview.opts.inject() }
  const tree = preview.Comp(props)
  // Expand function components to plain element trees.
  const expand = (node) => {
    if (node === null || node === undefined || node === false) return null
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node !== 'object') return node
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return { type: typeof node.type === 'symbol' ? 'Fragment' : node.type, props: node.props, children: expand(node.children) }
  }
  const flat = JSON.stringify(expand(tree), (k, v) => (typeof v === 'symbol' ? 'Fragment' : v))
  assert.ok(flat.includes('"type":"style"'), 'the sidebar preview must emit its <style> element')
  assert.ok(flat.includes('"className":"dshw-preview"'), 'the preview card must render')
  assert.ok(flat.includes('dshw-preview-hour'), 'the card CSS must reach the tree')


})
