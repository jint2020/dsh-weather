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

// Full client harness with real locale dictionary, real store/ui, and mocked fetch.
function createClientHarness({ lang = 'zh', storage = new Map(), fetchHandler } = {}) {
  const ReactRuntime = {
    createElement: (type, props, ...children) => ({
      type,
      props: props || {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    }),
    Fragment: Symbol('Fragment'),
  }
  const slots = new Map()
  let dictionaries = {}
  const resolveKey = (key) => {
    let value = dictionaries[lang]
    for (const part of key.split('.')) value = value && value[part]
    return typeof value === 'string' ? value : key
  }
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)) },
  }
  const intervals = []
  globalThis.window = {
    __ModuleLoader__: { load: ({ factory }) => { ReactRuntime.factory = factory } },
    localStorage,
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    removeEventListener() {},
  }
  globalThis.document = { baseURI: 'http://127.0.0.1:61047/', activeElement: null, body: {}, addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = fetchHandler ?? (async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) }))
  globalThis.require = (name) => (name === 'react' ? ReactRuntime : undefined)

  // Per-component hook state bucket keyed by mount id.
  let activeBucket = null
  const createBucket = () => ({ states: [], cursor: 0, effects: [], cleanups: [] })
  ReactRuntime.useState = (initial) => {
    const b = activeBucket
    const idx = b.cursor++
    if (!(idx in b.states)) b.states[idx] = typeof initial === 'function' ? initial() : initial
    return [b.states[idx], (next) => { b.states[idx] = typeof next === 'function' ? next(b.states[idx]) : next }]
  }
  ReactRuntime.useEffect = (effect, deps) => {
    const b = activeBucket
    const idx = b.cursor++
    const prev = b.states[idx]
    const changed = !prev || !deps || deps.length !== prev.deps.length || deps.some((v, i) => !Object.is(v, prev.deps[i]))
    if (changed) {
      b.states[idx] = { deps }
      b.effects.push(effect)
    }
  }
  ReactRuntime.useMemo = (factory) => factory()
  ReactRuntime.useCallback = (factory) => factory
  ReactRuntime.useRef = (value) => {
    const b = activeBucket
    const idx = b.cursor++
    if (!(idx in b.states)) b.states[idx] = { current: value }
    return b.states[idx]
  }
  ReactRuntime.useSyncExternalStore = (subscribe, getSnapshot) => {
    const b = activeBucket
    const idx = b.cursor++
    const next = getSnapshot()
    if (!(idx in b.states)) {
      b.states[idx] = next
      const unsub = subscribe(() => { b.states[idx] = getSnapshot() })
      if (typeof unsub === 'function') b.cleanups.push(unsub)
    } else {
      b.states[idx] = next
    }
    return b.states[idx]
  }

  new Function('window', 'require', 'document', 'fetch', 'setInterval', 'clearInterval', src)(
    globalThis.window,
    globalThis.require,
    globalThis.document,
    globalThis.fetch,
    (fn, ms) => { intervals.push(ms); return intervals.length },
    () => {},
  )
  const mod = ReactRuntime.factory(globalThis.require)
  mod.apply({
    locale: {
      bind: () => resolveKey,
      register: (_ns, dict) => { dictionaries = dict; return () => {} },
      snapshot: { active: lang },
    },
    effect: (fn) => { try { fn() } catch {} },
    get: () => undefined,
    slots: {
      inject: (_name, fn) => { try { fn() } catch {} },
      register: (opts, Comp) => { slots.set(opts.name, { opts, Comp }); return () => {} },
    },
    layout: { selectPanel: () => {} },
    configForms: undefined,
  })

  const expand = (node, bucketMap) => {
    if (node === null || node === undefined || node === false) return null
    if (Array.isArray(node)) return node.map((child) => expand(child, bucketMap))
    if (typeof node !== 'object') return node
    if (typeof node.type === 'function') {
      const key = `${node.type.name || 'anon'}:${node.props?.key ?? ''}`
      let b = bucketMap.get(key)
      if (!b) { b = createBucket(); bucketMap.set(key, b) }
      const prev = activeBucket
      activeBucket = b
      b.cursor = 0
      b.effects = []
      const out = node.type(node.props)
      const effects = b.effects.slice()
      activeBucket = prev
      for (const eff of effects) eff()
      return expand(out, bucketMap)
    }
    return { type: typeof node.type === 'symbol' ? 'Fragment' : node.type, props: node.props, children: expand(node.children, bucketMap) }
  }

  function mount(slotName, extraProps = {}) {
    const reg = slots.get(slotName)
    const bucketMap = new Map()
    let tree = null
    const render = (overrides = {}) => {
      tree = expand({ type: reg.Comp, props: { t: resolveKey, lang, ...reg.opts.inject(), ...extraProps, ...overrides } }, bucketMap)
      return tree
    }
    const find = (predicate, node = tree) => {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const c of node) { const hit = find(predicate, c); if (hit) return hit } return null }
      if (predicate(node)) return node
      return find(predicate, node.children)
    }
    const all = (predicate, node = tree, out = []) => {
      if (!node || typeof node !== 'object') return out
      if (Array.isArray(node)) { for (const c of node) all(predicate, c, out); return out }
      if (predicate(node)) out.push(node)
      all(predicate, node.children, out)
      return out
    }
    const textOf = (node = tree) => {
      if (node === null || node === undefined || typeof node === 'boolean') return ''
      if (typeof node === 'string' || typeof node === 'number') return String(node)
      if (Array.isArray(node)) return node.map(textOf).join('')
      return textOf(node.children)
    }
    render()
    return { render, find, all, textOf, reg }
  }

  return { mount, slots, storage, intervals, resolveKey }
}

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 10))

test('sidebar stays pinned to default city while dashboard switches/refreshes cities and preserves stale data on error', async () => {
  const requests = []
  let failShanghai = false
  const statusPayload = {
    provider: 'openweather',
    location: '杭州',
    cities: ['杭州', '上海'],
    appearance: 'light',
    cardWidth: 216,
    cardHeight: 184,
    refreshMinutes: 120,
    ready: true,
    missing: [],
    configured: { openweather: { key: true } },
  }
  const makeWeather = (city, temp) => ({
    provider: 'openweather',
    locationName: city,
    observedAt: '2026-12-14T09:00:00.000Z',
    current: { temperature: temp, feelsLike: temp - 1, text: '小雨', code: '500', humidity: 70, windDirection: '北风', windScale: 3, windSpeed: 16 },
    hourly: [{ time: '14:00', temperature: temp, text: '小雨', code: '500' }],
    daily: [{ date: '2026-12-14', code: '500', textDay: '小雨', textNight: '阴', high: temp + 2, low: temp - 2 }],
    attribution: 'OpenWeather',
  })

  const harness = createClientHarness({
    lang: 'zh',
    fetchHandler: async (url) => {
      const target = String(url)
      requests.push(target)
      if (target.includes('dsh-weather/api/status')) return { ok: true, json: async () => ({ ok: true, status: statusPayload }) }
      const u = new URL(target)
      const loc = u.searchParams.get('location') || '杭州'
      if (loc === '上海' && failShanghai) {
        return { ok: true, json: async () => ({ ok: false, error: { provider: 'openweather', code: 'TIMEOUT', params: { provider: 'openweather' }, message: 'timeout' } }) }
      }
      return { ok: true, json: async () => ({ ok: true, weather: makeWeather(loc, loc === '上海' ? 20 : 10) }) }
    },
  })

  // Polling interval honors refreshMinutes > 60 (120 min = 7_200_000 ms)
  await flushMicrotasks()
  assert.ok(harness.intervals.includes(120 * 60_000), 'polling interval should honor refreshMinutes up to 180')

  const preview = harness.mount('sidebar.footer.action')
  const panel = harness.mount('main')
  await flushMicrotasks()
  preview.render()
  panel.render()

  // Initial load: both show 杭州 (10°)
  assert.ok(preview.textOf().includes('杭州'))
  assert.ok(panel.textOf().includes('杭州'))

  // Switch dashboard to 上海: cache-first (no refresh=1), sidebar stays on 杭州!
  requests.length = 0
  const shTab = panel.all((n) => n.props?.role === 'tab').find((n) => panel.textOf(n) === '上海')
  assert.ok(shTab, 'dashboard should show 上海 tab')
  shTab.props.onClick()
  await flushMicrotasks()
  preview.render()
  panel.render()

  assert.ok(requests.some((r) => r.includes('location=%E4%B8%8A%E6%B5%B7') && !r.includes('refresh=1') && r.includes('lang=zh')), 'tab switch should use Host cache and pass lang')
  assert.ok(panel.textOf().includes('上海') && panel.textOf().includes('20°'), 'dashboard switches to 上海')
  assert.ok(preview.textOf().includes('杭州') && preview.textOf().includes('10°'), 'sidebar preview stays pinned to default city 杭州')

  // Clicking Refresh on 上海 refreshes 上海 (with refresh=1), and on failure keeps stale weather + localized error banner
  requests.length = 0
  failShanghai = true
  const refreshBtn = panel.all((n) => n.type === 'button').find((n) => panel.textOf(n).includes('刷新'))
  refreshBtn.props.onClick()
  await flushMicrotasks()
  panel.render()
  assert.ok(requests.some((r) => r.includes('location=%E4%B8%8A%E6%B5%B7') && r.includes('refresh=1')), 'manual refresh forces active city')
  assert.ok(panel.textOf().includes('20°'), 'stale weather stays visible on refresh failure')
  assert.ok(panel.textOf().includes('OpenWeather 请求超时'), 'stale banner renders localized message from error.code')
})

test('unit toggle persists to localStorage, syncs WeatherPanel & preview, converts wind speed to mph, and renders daily rain icons & local today/tomorrow', async () => {
  const storage = new Map()
  const now = new Date()
  const localIso = (offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const weather = {
    provider: 'openweather',
    locationName: 'Hangzhou',
    observedAt: '2026-12-14T09:00:00.000Z',
    current: { temperature: 20, feelsLike: 20, text: 'Light rain', code: '500', humidity: 65, windDirection: 'East wind', windScale: 3, windSpeed: 16 },
    hourly: [{ time: '14:00', temperature: 20, text: 'Light rain', code: '500' }],
    daily: [
      { date: localIso(0), code: '500', textDay: 'Light rain', textNight: 'Overcast', high: undefined, low: undefined },
      { date: localIso(1), code: '800', textDay: 'Clear', textNight: 'Clear', high: 22, low: 12 },
    ],
    attribution: 'OpenWeather',
  }
  const status = {
    provider: 'openweather', location: 'Hangzhou', cities: ['Hangzhou'],
    appearance: 'light', cardWidth: 216, cardHeight: 184, refreshMinutes: 15, ready: true, missing: [],
    configured: { openweather: { key: true } },
  }
  const harness = createClientHarness({
    lang: 'en',
    storage,
    fetchHandler: async (url) => {
      if (String(url).includes('status')) return { ok: true, json: async () => ({ ok: true, status }) }
      return { ok: true, json: async () => ({ ok: true, weather }) }
    },
  })
  await flushMicrotasks()
  const preview = harness.mount('sidebar.footer.action')
  const panel = harness.mount('main')
  await flushMicrotasks()
  preview.render()
  panel.render()

  const textEn = panel.textOf()
  assert.ok(textEn.includes('16 km/h'), 'metric mode displays km/h')
  assert.ok(textEn.includes('Data source: OpenWeather'), 'English attribution uses ASCII colon')
  assert.ok(!textEn.includes('NaN'), 'missing today high/low must never render NaN')
  assert.ok(textEn.includes('Today') && textEn.includes('Tomorrow'), 'local dates render Today and Tomorrow')

  // Daily row 0 has OpenWeather code 500 -> rain icon (renders 3 drop rects with fill #5B9BD5 onSurface)
  const dayRows = panel.all((n) => n.props?.className === 'dshw-day')
  assert.equal(dayRows.length, 2)
  assert.ok(JSON.stringify(dayRows[0]).includes('#5B9BD5'), 'daily rain code 500 must render rain drops icon')
  assert.ok(JSON.stringify(dayRows[1]).includes('#E8A33D'), 'daily clear code 800 must render sun icon')

  // Toggle to °F in WeatherPanel -> immediately updates WeatherPanel AND WeatherPreview AND persists to storage
  const unitBtn = panel.find((n) => n.props?.className === 'dshw-hero-unit')
  unitBtn.props.onClick()
  panel.render()
  preview.render()
  assert.equal(storage.get('dsh-weather:temperature-unit'), 'f')
  assert.ok(panel.textOf().includes('68°'), '20°C becomes 68°F in WeatherPanel')
  assert.ok(panel.textOf().includes('10 mph'), '16 km/h converts to 10 mph in °F mode')
  assert.ok(preview.textOf().includes('68°'), 'sidebar preview stays in sync with °F')

  // Fresh harness restores persisted °F unit
  const restored = createClientHarness({
    lang: 'en',
    storage,
    fetchHandler: async (url) => {
      if (String(url).includes('status')) return { ok: true, json: async () => ({ ok: true, status }) }
      return { ok: true, json: async () => ({ ok: true, weather }) }
    },
  })
  await flushMicrotasks()
  const restoredPanel = restored.mount('main')
  await flushMicrotasks()
  restoredPanel.render()
  assert.ok(restoredPanel.textOf().includes('68°') && restoredPanel.textOf().includes('10 mph'))
})

test('settings page localizes provider names, blocks save when clearing a required key, clamps numeric inputs on blur, and supports appearance keyboard nav', async () => {
  const formState = {
    status: 'ready',
    revision: 1,
    value: {
      provider: 'openweather',
      location: 'Hangzhou',
      refreshMinutes: 15,
      appearance: 'light',
      cardWidth: 216,
      cardHeight: 184,
      seniverseApiVersion: 'v3',
      amapSignatureEnabled: false,
    },
  }
  const mutated = []
  const configForms = {
    get: () => ({
      subscribe: () => () => {},
      getSnapshot: () => formState,
      mutate: async (ops) => { mutated.push(ops); return true },
    }),
  }
  const harness = createClientHarness({
    lang: 'en',
    fetchHandler: async (url) => {
      if (String(url).includes('status')) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            status: {
              ...formState.value,
              cities: ['Hangzhou'],
              ready: true,
              missing: [],
              configured: { seniverse: { publicKey: false, privateKey: false }, amap: { key: false, privateKey: false }, openweather: { key: true } },
            },
          }),
        }
      }
      return { ok: true, json: async () => ({ ok: false, error: { message: 'noop' } }) }
    },
  })
  await flushMicrotasks()
  const settings = harness.mount('settings.section', { configForms })
  await flushMicrotasks()
  settings.render()

  // Provider radio labels are localized in English
  const radioTexts = settings.all((n) => n.props?.role === 'radio').map((n) => settings.textOf(n))
  assert.ok(radioTexts.includes('Seniverse') && radioTexts.includes('Amap') && radioTexts.includes('OpenWeather'))

  // Clearing a required saved secret marks it missing and disables Save
  const clearBtn = settings.all((n) => n.type === 'button').find((n) => settings.textOf(n) === 'Clear')
  assert.ok(clearBtn)
  clearBtn.props.onClick()
  settings.render()
  const saveBtn = () => settings.all((n) => n.type === 'button').find((n) => settings.textOf(n) === 'Save')
  assert.equal(saveBtn().props.disabled, true, 'clearing required OpenWeather key must disable Save')
  assert.ok(settings.textOf().includes('Missing: OpenWeather key'))

  // Typing a new key re-enables Save; numeric input allows intermediate value without clamping until blur
  const keyInput = settings.find((n) => n.props?.id === 'dshw-openweatherKey')
  keyInput.props.onChange({ target: { value: 'NEW_KEY' } })
  settings.render()
  assert.equal(saveBtn().props.disabled, false)

  const widthInput = () => settings.find((n) => n.props?.id === 'dshw-card-w')
  widthInput().props.onChange({ target: { value: '2' } })
  settings.render()
  assert.equal(widthInput().props.value, '2', 'typing intermediate digit must not clamp immediately')
  widthInput().props.onBlur()
  settings.render()
  assert.equal(widthInput().props.value, 120, 'blur clamps out-of-range numeric input to min')

  // Appearance radiogroup supports ArrowRight keyboard navigation
  const appearanceGroup = settings.all((n) => n.props?.role === 'radiogroup')[1]
  const firstMode = appearanceGroup.children[0]
  let prevented = false
  firstMode.props.onKeyDown({ key: 'ArrowRight', preventDefault: () => { prevented = true }, currentTarget: { parentElement: null } })
  settings.render()
  assert.equal(prevented, true)
  const updatedGroup = settings.all((n) => n.props?.role === 'radiogroup')[1]
  assert.equal(updatedGroup.children[1].props['aria-checked'], true, 'ArrowRight moves appearance selection to Dark')
})
