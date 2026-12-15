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

// Interactive preview harness with a real hook-backed store and a tiny DOM shim,
// so the size button can be clicked through its actual React props.
function createPreviewFixture({ status = {}, weather = undefined, storage = new Map(), snapshot = undefined } = {}) {
  const ReactRuntime = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) }),
    Fragment: Symbol('Fragment'),
  }
  const states = []
  let cursor = 0
  let pendingEffects = []
  ReactRuntime.useState = (initial) => {
    const index = cursor++
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
    return [states[index], (next) => { states[index] = typeof next === 'function' ? next(states[index]) : next }]
  }
  ReactRuntime.useEffect = (effect) => { pendingEffects.push(effect) }
  ReactRuntime.useMemo = (factory) => factory()
  ReactRuntime.useCallback = (factory) => factory
  ReactRuntime.useRef = (value) => ({ current: value })
  ReactRuntime.useSyncExternalStore = (subscribe, getSnapshot) => {
    const index = cursor++
    if (!(index in states)) {
      states[index] = getSnapshot()
      const unsubscribe = subscribe(() => { states[index] = getSnapshot(); flush() })
      if (typeof unsubscribe === 'function') states.cleanups?.push(unsubscribe)
    }
    return states[index]
  }
  states.cleanups = []

  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)) },
  }
  globalThis.window = { __ModuleLoader__: { load: ({ factory }) => { ReactRuntime.factory = factory } }, localStorage, matchMedia: () => ({ matches: false }) }
  globalThis.document = { baseURI: 'http://127.0.0.1:61047/', activeElement: null, body: {}, addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) })
  globalThis.require = (name) => (name === 'react' ? ReactRuntime : undefined)
  new Function('window', 'require', 'document', 'fetch', 'setInterval', 'clearInterval', src)(globalThis.window, globalThis.require, globalThis.document, globalThis.fetch, () => 0, () => {})
  const mod = ReactRuntime.factory(globalThis.require)
  const regs = []
  mod.apply({
    locale: { bind: () => (k) => k, register: () => () => {}, snapshot: { active: 'zh' } },
    effect: (fn) => { try { fn() } catch {} },
    get: () => undefined,
    slots: { inject: (_name, fn) => { try { fn() } catch {} }, register: (opts, Comp) => { regs.push({ opts, Comp }); return () => {} } },
    layout: { selectPanel: () => {} },
  })
  const preview = regs.find((r) => r.opts.name === 'sidebar.footer.action')
  const fullStatus = { provider: 'openweather', location: '杭州', cities: ['杭州'], appearance: 'light', cardWidth: 260, cardHeight: 200, refreshMinutes: 15, ready: true, missing: [], ...status }
  const sampleWeather = weather === undefined ? {
    provider: 'openweather', locationName: '杭州', observedAt: '2026-12-14T09:00:00.000Z',
    current: { temperature: 5, text: '阴', code: '804', humidity: 70 },
    hourly: [{ time: '23:00', temperature: 5, text: '阴', code: '804' }],
    daily: [{ date: '2026-12-14', textDay: '阴', textNight: '多云', high: 6, low: 3 }],
    attribution: 'OpenWeather',
  } : weather
  const store = { getSnapshot: () => snapshot ?? ({ status: fullStatus, weather: sampleWeather, loading: false }), subscribe: () => () => {}, refresh: () => Promise.resolve(), invalidate: () => {} }
  let lastTree
  function flush() {
    cursor = 0; pendingEffects = []
    lastTree = preview.Comp({ t: (k) => k, lang: 'zh', openDashboard: () => {}, ...preview.opts.inject(), store })
    const effects = pendingEffects
    pendingEffects = []
    for (const effect of effects) { const cleanup = effect(); if (typeof cleanup === 'function') states.cleanups?.push(cleanup) }
    cursor = 0
  }
  flush()
  const expand = (node) => {
    if (node === null || node === undefined || node === false) return null
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node !== 'object') return node
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return { type: typeof node.type === 'symbol' ? 'Fragment' : node.type, props: node.props, children: expand(node.children) }
  }
  const tree = () => expand(lastTree)
  const find = (predicate, node = tree()) => {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) { for (const child of node) { const found = find(predicate, child); if (found) return found } return null }
    if (predicate(node)) return node
    return find(predicate, node.children)
  }
  const all = (predicate, node = tree(), out = []) => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) { for (const child of node) all(predicate, child, out); return out }
    if (predicate(node)) out.push(node)
    all(predicate, node.children, out)
    return out
  }
  return { flush, tree, find, all, storage }
}

test('weather card shrink button toggles compact and restores the configured size', () => {
  const view = createPreviewFixture()
  const toggleNode = () => view.find((node) => node.props?.className === 'dshw-card-toggle')
  const cardNode = () => view.find((node) => typeof node.props?.className === 'string' && node.props.className.split(' ').includes('dshw-preview'))
  assert.ok(toggleNode(), 'the card must render its top-right size toggle')
  assert.equal(toggleNode().props['aria-label'], 'collapseCard')
  assert.equal(toggleNode().props['aria-expanded'], true)
  assert.equal(cardNode().props.style.height, '200px')
  assert.ok(view.find((node) => node.props?.className === 'dshw-preview-hours'), 'the hourly strip is visible by default')

  toggleNode().props.onClick()
  view.flush()
  assert.ok(cardNode().props.className.includes('dshw-preview-compact'))
  assert.equal(cardNode().props.style.height, '84px')
  assert.equal(toggleNode().props['aria-label'], 'expandCard')
  assert.equal(toggleNode().props['aria-expanded'], false)
  assert.equal(view.find((node) => node.props?.className === 'dshw-preview-hours'), null, 'the hourly strip is hidden when compact')
  assert.ok(view.all((node) => node.props?.className === 'dshw-preview-compact-top').length)
  assert.ok(view.all((node) => node.props?.className === 'dshw-preview-compact-bottom').length)
  assert.equal(view.storage.get('dsh-weather:sidebar-card-compact'), '1', 'compact state is remembered')

  toggleNode().props.onClick()
  view.flush()
  assert.ok(!cardNode().props.className.includes('dshw-preview-compact'))
  assert.equal(cardNode().props.style.height, '200px')
  assert.equal(toggleNode().props['aria-label'], 'collapseCard')
  assert.equal(view.storage.get('dsh-weather:sidebar-card-compact'), '0')
})

test('compact state can be restored on a fresh mount and never exceeds a small configured card', () => {
  const persisted = createPreviewFixture({ storage: new Map([['dsh-weather:sidebar-card-compact', '1']]) })
  assert.equal(persisted.find((node) => node.props?.className === 'dshw-card-toggle').props['aria-expanded'], false)
  assert.equal(persisted.find((node) => typeof node.props?.className === 'string' && node.props.className.split(' ').includes('dshw-preview')).props.style.height, '84px')
  persisted.find((node) => node.props?.className === 'dshw-card-toggle').props.onClick()
  persisted.flush()
  assert.equal(persisted.find((node) => typeof node.props?.className === 'string' && node.props.className.split(' ').includes('dshw-preview')).props.style.height, '200px')

  const small = createPreviewFixture({ status: { cardHeight: 70 } })
  small.find((node) => node.props?.className === 'dshw-card-toggle').props.onClick()
  small.flush()
  assert.equal(small.find((node) => typeof node.props?.className === 'string' && node.props.className.split(' ').includes('dshw-preview')).props.style.height, '70px')
})

test('compact layout works for loading and unconfigured cards and survives blocked storage', () => {
  const unconfigured = createPreviewFixture({
    snapshot: { status: { ready: false, missing: ['openweatherKey'] }, weather: undefined, error: { notConfigured: true, missing: ['openweatherKey'] }, loading: false },
    storage: { has: () => false, get: () => { throw new Error('blocked') }, set: () => { throw new Error('blocked') } },
  })
  assert.equal(unconfigured.find((node) => node.props?.className?.includes('dshw-preview-top')).children.length, 2, 'the loading card starts in the default layout')
  unconfigured.find((node) => node.props?.className === 'dshw-card-toggle').props.onClick()
  unconfigured.flush()
  assert.ok(unconfigured.find((node) => node.props?.className?.includes('dshw-preview-compact-hint')), 'a compact unconfigured card keeps its hint')
  unconfigured.find((node) => node.props?.className === 'dshw-card-toggle').props.onClick()
  unconfigured.flush()
  assert.equal(unconfigured.find((node) => node.props?.className === 'dshw-card-toggle').props['aria-expanded'], true)
})
