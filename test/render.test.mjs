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
  

  // A configured status so appearance/card-size/city settings are exercised.
  const status = {
    provider: 'openweather', location: '杭州', cities: ['杭州', '上海'], appearance: 'dark',
    cardWidth: 260, cardHeight: 200, refreshMinutes: 15, ready: true, missing: [],
  }
  const weather = {
    provider: 'openweather', locationName: '杭州', observedAt: '2026-12-14T09:00:00.000Z',
    current: { temperature: 5, text: '阴', code: '804', humidity: 70 },
    hourly: [{ time: '23:00', temperature: 5, text: '阴', code: '804' }],
    daily: [{ date: '2026-12-14', textDay: '阴', textNight: '多云', high: 6, low: 3 }],
    attribution: 'OpenWeather',
  }
  const store = { getSnapshot: () => ({ status, weather, loading: false }), subscribe: () => () => {}, refresh: () => Promise.resolve(), invalidate: () => {} }
  const ui = { getSnapshot: () => ({ dialog: null, unit: 'c', city: null }), subscribe: () => () => {}, setUnit: () => {}, setCity: () => {}, closeDialog: () => {} }
  const preview = regs.find((r) => r.opts.name === 'sidebar.footer.action')
  // inject() provides its own store/ui; override them with the fixtures above.
  const props = { t: (k) => k, lang: 'zh', openDashboard: () => {}, ...preview.opts.inject(), store, ui }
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
  assert.ok(/dshw-preview\b/.test(flat), 'the preview card must render')
  assert.ok(flat.includes('dshw-preview-hour'), 'the card CSS must reach the tree')

  // Appearance: the `dark` preference must reach the card.
  assert.ok(flat.includes('dshw-scheme-dark'), 'a dark appearance must apply the night style class')
  assert.ok(/data-scheme"?:"?dark/.test(flat), 'the resolved scheme must be exposed on the card')
  // Responsive layout: the card is a size container and its type scales with it.
  assert.ok(/container-type:\s*size/.test(flat), 'the card must be a size container')
  assert.ok(/container-name:\s*dshw-card/.test(flat), 'the container must be named for @container rules')
  assert.ok(/@container dshw-card/.test(flat), 'card container queries must ship')
  assert.ok(/cqi/.test(flat), 'card typography must scale with container inline size')
  assert.ok(/@media \(max-width: 720px\)/.test(flat), 'the dashboard must keep a narrow-viewport tier')
  assert.ok(/repeat\(auto-fit, minmax/.test(flat), 'the detail grid must reflow by available width')
  // Custom card size from settings.
  assert.ok(flat.includes('"width":"260px"'), 'the configured card width must apply')
  assert.ok(flat.includes('"height":"200px"'), 'the configured card height must apply')


})
