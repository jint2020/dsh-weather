#!/usr/bin/env node
/**
 * Build the README artwork from the real plugin client.
 *
 * - docs/assets/banner.png: promo / social preview (1280×640)
 * - PNG previews for the WeatherPanel, WeatherPreview, and WeatherSettings screens, rendered
 *   from the actual client.js with React 18 and stored live-data fixtures.
 *
 * Requirements: Node >= 20, a local Chrome/Chromium (CHROME=/path/to/chrome overrides),
 * and network on the first run to download the React UMD builds (cached in tmpdir).
 * In containers/sandboxed shells set CHROME_NO_SANDBOX=1 if Chrome cannot start.
 * Usage: pnpm run showcase
 */
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir, homedir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const OUT = join(ROOT, 'docs/assets')
const TMP = join(tmpdir(), 'dshw-showcase')
const VENDOR = join(TMP, 'vendor')
const PAGES = join(TMP, 'pages')
const REACT_VERSION = '18.3.1'

// ---------------------------------------------------------------------------
// Browser + vendor runtime
// ---------------------------------------------------------------------------
function findBrowser() {
  const explicit = process.env.CHROME
  const local = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]
  const candidates = [...(explicit ? [explicit] : []), ...local]
  // Playwright's cached headless shells (handy on CI boxes without Chrome installed).
  for (const base of [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')]) {
    try {
      for (const dir of readdirSync(base)) {
        if (dir.startsWith('chromium_headless_shell-')) candidates.push(join(base, dir, `chrome-headless-shell-${process.arch === 'arm64' ? 'mac-arm64' : 'linux64'}`, 'chrome-headless-shell'))
        if (dir.startsWith('chromium-')) candidates.push(join(base, dir, 'chrome-mac-arm64', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
      }
    } catch { /* not installed */ }
  }
  const found = candidates.find((candidate) => existsSync(candidate))
  if (!found) throw new Error('No Chrome/Chromium found. Set CHROME=/path/to/chrome and re-run.')
  return found
}

const BROWSER = findBrowser()
const HEADLESS_SHELL = /chrome-headless-shell($|\.)/.test(BROWSER)

async function ensureVendor() {
  await mkdir(VENDOR, { recursive: true })
  const files = [
    ['react.js', `https://unpkg.com/react@${REACT_VERSION}/umd/react.production.min.js`],
    ['react-dom.js', `https://unpkg.com/react-dom@${REACT_VERSION}/umd/react-dom.production.min.js`],
  ]
  for (const [name, url] of files) {
    const target = join(VENDOR, name)
    if (existsSync(target)) continue
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Could not download ${url}: HTTP ${response.status}`)
    await writeFile(target, Buffer.from(await response.arrayBuffer()))
  }
}

async function chrome(args) {
  const flags = [
    ...(HEADLESS_SHELL ? [] : ['--headless=new']),
    // Inside containers/sandboxed shells Chrome's own sandbox may be unavailable; opt out explicitly.
    ...(process.env.CHROME_NO_SANDBOX ? ['--no-sandbox'] : []),
    '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-crash-reporter', '--disable-breakpad',
    '--disable-extensions', '--disable-background-networking', '--disable-sync',
    '--disable-features=Translate,MediaRouter', '--mute-audio',
    `--user-data-dir=${join(TMP, 'chrome-profile')}`,
  ]
  const { stdout } = await run(BROWSER, [...flags, ...args], { timeout: 120_000, maxBuffer: 128 * 1024 * 1024 })
  return stdout
}

/** Measure the capture target in the page (rendered with a generous viewport). */
async function measure(htmlPath) {
  const url = pathToFileURL(htmlPath).href
  const dom = await chrome(['--window-size=1700,2200', '--virtual-time-budget=2500', '--dump-dom', url])
  const match = dom.match(/<pre id="__metrics"[^>]*>(.*?)<\/pre>/)
  if (!match) throw new Error('Could not read layout metrics for ' + htmlPath)
  return JSON.parse(match[1].replace(/&quot;/g, '"'))
}

async function screenshot(htmlPath, pngPath, width, height, scale = 1) {
  const url = pathToFileURL(htmlPath).href
  await chrome([
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${scale}`,
    '--virtual-time-budget=2500',
    `--screenshot=${pngPath}`,
    url,
  ])
  if (!existsSync(pngPath)) throw new Error('Chrome did not write ' + pngPath)
}

// ---------------------------------------------------------------------------
// Data: fixtures captured from the live OpenWeather endpoint, localised copy
// ---------------------------------------------------------------------------
const CITY_EN = { '深圳市': 'Shenzhen', '上海市': 'Shanghai', '北京市': 'Beijing', '杭州市': 'Hangzhou' }
const TEXT_EN = {
  '晴': 'Clear', '晴，少云': 'Mostly clear', '多云': 'Cloudy', '阴，多云': 'Overcast',
  '小雨': 'Light rain', '中雨': 'Rain', '大雨': 'Heavy rain', '阵雨': 'Showers', '雷阵雨': 'Thunderstorms',
}
const WIND_EN = { '东风': 'East wind', '西风': 'West wind', '南风': 'South wind', '北风': 'North wind', '东北风': 'NE wind', '东南风': 'SE wind', '西北风': 'NW wind', '西南风': 'SW wind' }

async function loadFixtures() {
  const dir = join(HERE, 'fixtures')
  const fixtures = {}
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    fixtures[file.replace(/\.json$/, '')] = JSON.parse(await readFile(join(dir, file), 'utf8'))
  }
  return fixtures
}

function localize(weather, lang) {
  if (lang === 'zh') return weather
  const text = (value) => TEXT_EN[value] ?? value
  const out = structuredClone(weather)
  out.locationName = CITY_EN[out.locationName] ?? out.locationName
  out.current = { ...out.current, text: text(out.current.text), windDirection: WIND_EN[out.current.windDirection] ?? out.current.windDirection }
  out.hourly = out.hourly.map((hour) => ({ ...hour, text: text(hour.text) }))
  out.daily = out.daily.map((day) => ({ ...day, textDay: text(day.textDay), textNight: text(day.textNight) }))
  return out
}

function statusFor({ location, cities, appearance, cardWidth = 216, cardHeight = 184, refreshMinutes = 15 }) {
  return {
    provider: 'openweather', location, cities, appearance, cardWidth, cardHeight, refreshMinutes,
    seniverseApiVersion: 'v3', amapSignatureEnabled: false, ready: true, missing: [],
    configured: {
      seniverse: { publicKey: true, privateKey: true },
      amap: { key: true, privateKey: true },
      openweather: { key: true },
    },
  }
}

// ---------------------------------------------------------------------------
// UI previews: render the real client.js slots
// ---------------------------------------------------------------------------
function staticStore(snapshot) {
  return { getSnapshot: () => snapshot, subscribe: () => () => {}, refresh: async () => {}, invalidate: () => {} }
}

/** Script shared by every component preview: boots client.js with a tiny slot/locale harness. */
function mountScript(payload) {
  const data = JSON.stringify(payload).replace(/</g, '\\u003c')
  return `
const PAGE = ${data};
(function () {
  const React = window.React;
  const ReactDOM = window.ReactDOM;
  const staticStore = (snapshot) => ({ getSnapshot: () => snapshot, subscribe: () => () => {}, refresh: async () => {}, invalidate() {} });
  const regs = {};
  let dictionaries = {};
  const lang = PAGE.lang;
  window.fetch = async (url) => {
    const target = String(url);
    if (target.includes('dsh-weather/api/status')) return { ok: true, json: async () => ({ ok: true, status: PAGE.status }) };
    return { ok: true, json: async () => ({ ok: true, weather: PAGE.weather || PAGE.widgets && PAGE.widgets[0] || {} }) };
  };
  const ctx = {
    locale: {
      bind() { return (key) => resolveKey(key); },
      register(_ns, value) { dictionaries = value; return () => {}; },
      snapshot: { active: lang },
    },
    effect(fn) { try { fn(); } catch (error) { console.warn(error); } },
    get() { return undefined; },
    slots: {
      inject(_name, fn) { try { fn(); } catch (error) { console.warn(error); } },
      register(opts, Comp) { regs[opts.name] = { opts, Comp }; return () => {}; },
    },
    layout: { selectPanel() {} },
    configForms: PAGE.kind === 'settings' ? { get() { return form; } } : undefined,
  };
  function resolveKey(key) {
    let value = dictionaries[lang];
    for (const part of key.split('.')) value = value && value[part];
    return typeof value === 'string' ? value : key;
  }
  const mod = window.__dshwMod.factory((name) => name === 'react' ? React : name === 'react-dom' ? ReactDOM : undefined);
  mod.apply(ctx);
  const t = (key) => resolveKey(key);

  const formSnapshot = { status: 'ready', revision: 3, value: PAGE.form || {} };
  const form = { subscribe: () => () => {}, getSnapshot: () => formSnapshot, mutate: async () => true };
  const later = (fn) => setTimeout(fn, 120);

  if (PAGE.kind === 'dashboard') {
    const reg = regs['main'];
    const store = staticStore({ status: PAGE.status, weather: PAGE.weather, loading: false, error: undefined });
    const props = { ...reg.opts.inject(), t, lang, store, unit: PAGE.unit || 'c', setUnit() {}, setCity() {}, openSettings() {} };
    ReactDOM.createRoot(document.getElementById('mount')).render(React.createElement(reg.Comp, props));
  } else if (PAGE.kind === 'preview') {
    const reg = regs['sidebar.footer.action'];
    const renderOne = (id, status, weather) => {
      const store = staticStore({ status, weather, loading: false, error: undefined });
      const uiState = { dialog: null, unit: 'c', city: null };
      const ui = { getSnapshot: () => uiState, subscribe: () => () => {}, setUnit() {}, setCity() {}, closeDialog() {}, openDialog() {} };
      const props = { ...reg.opts.inject(), t, lang, store, ui, unit: 'c', setUnit() {}, setCity() {}, openSettings() {}, wide: true };
      ReactDOM.createRoot(document.getElementById(id)).render(React.createElement(reg.Comp, props));
    };
    for (const widget of PAGE.widgets) renderOne(widget.id, widget.status, widget.weather);
  } else if (PAGE.kind === 'settings') {
    const reg = regs['settings.section'];
    const store = staticStore({ status: PAGE.status, weather: PAGE.weather || undefined, loading: false, error: undefined });
    const props = { ...reg.opts.inject(), t, lang, store, configForms: ctx.configForms };
    ReactDOM.createRoot(document.getElementById('mount')).render(React.createElement(reg.Comp, props));
  }

  // Give React a tick to commit, then publish the capture target's size for the screenshot run.
  later(() => {
    const target = document.getElementById('metricsTarget');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const pre = document.createElement('pre');
    pre.id = '__metrics';
    pre.style.display = 'none';
    pre.textContent = JSON.stringify({ w: Math.ceil(rect.width), h: Math.ceil(rect.height) });
    document.body.appendChild(pre);
  });
})();
`
}

const THEME_CSS = `
body.theme-light {
  --dsw-alias-bg-base: #ffffff;
  --dsw-alias-bg-layer-1: #f6f8fc;
  --dsw-alias-bg-layer-3: #e3e9f2;
  --dsw-alias-border-l1: rgba(15, 23, 42, .07);
  --dsw-alias-border-l2: rgba(15, 23, 42, .14);
  --dsw-alias-border-l3: rgba(15, 23, 42, .24);
  --dsw-alias-brand-primary: #2f6fd1;
  --dsw-alias-brand-primary-invert: #ffffff;
  --dsw-alias-label-primary: #0f1115;
  --dsw-alias-label-secondary: #5f6672;
  --dsw-alias-label-tertiary: #858c98;
  --dsw-alias-label-danger: #c4453d;
  --dsw-alias-interactive-bg-hover: rgba(15, 23, 42, .05);
  --dsw-alias-interactive-bg-active: rgba(38, 49, 72, .1);
  --canvas-bg: radial-gradient(900px 520px at 84% -12%, rgba(122, 167, 235, .4), transparent 64%), radial-gradient(720px 420px at 8% 112%, rgba(255, 207, 138, .26), transparent 62%), linear-gradient(135deg, #eef3fb 0%, #e2eaf6 100%);
  --window-shadow: 0 36px 90px rgba(38, 65, 116, .22), 0 4px 12px rgba(38, 65, 116, .08), 0 0 0 1px rgba(255, 255, 255, .8);
  --side-shadow: 0 28px 70px rgba(38, 65, 116, .2), 0 3px 8px rgba(38, 65, 116, .08), 0 0 0 1px rgba(255, 255, 255, .8);
}
body.theme-dark {
  --dsw-alias-bg-base: #17181c;
  --dsw-alias-bg-layer-1: #22242a;
  --dsw-alias-bg-layer-3: #34373f;
  --dsw-alias-border-l1: rgba(255, 255, 255, .07);
  --dsw-alias-border-l2: rgba(255, 255, 255, .14);
  --dsw-alias-border-l3: rgba(255, 255, 255, .24);
  --dsw-alias-brand-primary: #7aa9ee;
  --dsw-alias-brand-primary-invert: #0f1625;
  --dsw-alias-label-primary: #f6f7f9;
  --dsw-alias-label-secondary: #c8ccd4;
  --dsw-alias-label-tertiary: #9aa1ad;
  --dsw-alias-label-danger: #ff857a;
  --dsw-alias-interactive-bg-hover: rgba(255, 255, 255, .07);
  --dsw-alias-interactive-bg-active: rgba(255, 255, 255, .14);
  --canvas-bg: radial-gradient(900px 520px at 82% -12%, rgba(74, 119, 204, .4), transparent 64%), radial-gradient(720px 420px at 10% 112%, rgba(255, 190, 110, .1), transparent 62%), linear-gradient(135deg, #090c13 0%, #0e1421 100%);
  --window-shadow: 0 40px 100px rgba(0, 0, 0, .62), 0 0 0 1px rgba(255, 255, 255, .08);
  --side-shadow: 0 30px 80px rgba(0, 0, 0, .55), 0 0 0 1px rgba(255, 255, 255, .08);
}
`

function previewCss(kind) {
  const page = `
html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; box-sizing: border-box; }
body.shot {
  background: var(--canvas-bg);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", "Noto Sans SC", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  color: var(--dsw-alias-label-primary);
  display: flex; align-items: center; justify-content: center;
}
` + THEME_CSS
  if (kind === 'dashboard') {
    return page + `
body.shot { padding: 52px 58px; }
.window { width: 1000px; border-radius: 28px; overflow: hidden; background: var(--dsw-alias-bg-base); box-shadow: var(--window-shadow); }
#mount { width: 100%; }
`
  }
  if (kind === 'settings') {
    return page + `
body.shot { padding: 52px 58px; background: radial-gradient(1000px 600px at 85% -10%, rgba(122, 167, 235, .3), transparent 64%), linear-gradient(135deg, #eef3fb 0%, #e4ebf6 100%); }
body.theme-dark.shot { background: radial-gradient(1000px 600px at 85% -10%, rgba(74, 119, 204, .34), transparent 64%), linear-gradient(135deg, #090c13 0%, #0e1421 100%); }
.window-settings { width: 1020px; box-sizing: border-box; padding: 34px 40px 38px; border-radius: 28px; background: var(--dsw-alias-bg-base); box-shadow: var(--window-shadow); }
.window-settings .dshw-card { background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-border-l1); }
`
  }
  // preview card(s)
  return page + `
body.shot { padding: 48px 52px; }
.sidebar-demo { width: 388px; box-sizing: border-box; padding: 32px 30px; border-radius: 28px; background: var(--dsw-alias-bg-base); box-shadow: var(--side-shadow); display: flex; flex-direction: column; }
.sidebar-slot { width: 100%; }
`
}

function bootScripts(vendorReact, vendorReactDom, clientSource) {
  return [
    '<script>window.__ModuleLoader__ = { load(mod) { window.__dshwMod = mod } }</script>',
    '<script>' + vendorReact + '</script>',
    '<script>' + vendorReactDom + '</script>',
    '<script>' + clientSource + '</script>',
  ].join('\n')
}

function previewHtml({ kind, theme, lang, title, payload, wrapper, vendorReact, vendorReactDom, clientSource }) {
  return [
    '<!doctype html>',
    '<html lang="' + (lang === 'zh' ? 'zh-CN' : 'en') + '">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + title + '</title>',
    '<style>' + previewCss(kind) + '</style></head>',
    '<body class="shot theme-' + theme + '">',
    wrapper,
    bootScripts(vendorReact, vendorReactDom, clientSource),
    '<script>' + mountScript(payload) + '</script>',
    '</body></html>',
  ].join('\n')
}

// ---------------------------------------------------------------------------
// Promo banner: 1280×640, same sky palette and icon art as the plugin
// ---------------------------------------------------------------------------
function weatherSvg(kind, size = 24, tone = 'onColor') {
  const p = {
    onColor: { sun: '#FFD86B', cloud: '#FFFFFF', cloudDim: '#DDE7F3', drop: '#A7D8FF' },
    onBanner: { sun: '#FFD86B', cloud: '#FFFFFF', cloudDim: '#DCE9F8', drop: '#B9E0FF' },
  }[tone]
  const cloud = (fill) => `<path d="M20 48a7 7 0 0 1 .6-13.98A10 10 0 0 1 39.5 30a8 8 0 0 1 4.5 14.7V48H20z" fill="${fill}"/>`
  let body = ''
  if (kind === 'sunny') {
    let rays = ''
    for (let deg = 0; deg < 360; deg += 45) rays += `<rect x="30.5" y="8" width="3" height="6" rx="1.5" fill="${p.sun}" transform="rotate(${deg} 32 26)"/>`
    body = `<circle cx="32" cy="26" r="10" fill="${p.sun}"/>` + rays
  } else if (kind === 'cloudy') {
    body = `<circle cx="24" cy="22" r="7" fill="${p.sun}" opacity=".92"/>` + cloud(p.cloud)
  } else if (kind === 'rain') {
    let drops = ''
    for (const x of [24, 32, 40]) drops += `<rect x="${x - 1.5}" y="50" width="3" height="7" rx="1.5" fill="${p.drop}"/>`
    body = cloud(p.cloud) + drops
  } else {
    body = cloud(p.cloudDim)
  }
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`
}

function bannerHtml(iconBase64, lang = 'zh') {
  const en = lang === 'en'
  const hours = [
    [en ? 'Now' : '现在', 'sunny', '22°'], ['20:00', 'sunny', '20°'], ['23:00', 'cloudy', '19°'], ['02:00', 'overcast', '20°'], ['05:00', 'overcast', '20°'],
  ]
  const hourCells = hours.map(([label, kind, temp]) => `<div class="hc-hour"><em>${label}</em>${weatherSvg(kind, 26, 'onBanner')}<span>${temp}</span></div>`).join('')
  return `<!doctype html>
<html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><title>dsh-weather — promo</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1280px; height: 640px; overflow: hidden; }
  body { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", "Noto Sans SC", sans-serif; -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  .banner { position: relative; width: 1280px; height: 640px; overflow: hidden; color: #fff;
    background: radial-gradient(760px 560px at 83% 10%, rgba(114, 170, 255, .55), transparent 64%), radial-gradient(620px 500px at 80% 108%, rgba(255, 183, 94, .34), transparent 66%), linear-gradient(125deg, #081221 0%, #0c1d38 42%, #12315b 100%); }
  .banner::before { content: ""; position: absolute; inset: 0;
    background-image: linear-gradient(rgba(255, 255, 255, .04) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, .04) 1px, transparent 1px);
    background-size: 56px 56px; mask-image: linear-gradient(115deg, rgba(0, 0, 0, .8), transparent 52%); }
  .grain { position: absolute; inset: 0; opacity: .35; background-image: radial-gradient(rgba(255, 255, 255, .22) .7px, transparent .7px); background-size: 19px 23px; mask-image: radial-gradient(700px 500px at 82% 30%, #000, transparent 74%); }
  .copy { position: absolute; left: 76px; top: 58px; width: 690px; }
  .brand { display: flex; align-items: center; gap: 16px; }
  .logo { width: 56px; height: 56px; border-radius: 16px; box-shadow: 0 12px 30px rgba(50, 120, 230, .45), 0 0 0 1px rgba(255, 255, 255, .2); }
  .brand-name { font-family: "SF Pro Display", "Avenir Next", -apple-system, "PingFang SC", sans-serif; font-size: 31px; font-weight: 700; letter-spacing: -.02em; line-height: 1; }
  .brand-pill { display: inline-flex; margin-left: 12px; padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, .22); background: rgba(255, 255, 255, .08); font-size: 14px; font-weight: 500; letter-spacing: .04em; color: #cfe2ff; vertical-align: middle; }
  h1 { margin: 47px 0 0; font-size: 76px; line-height: 1.12; font-weight: 800; letter-spacing: -.03em; text-shadow: 0 8px 36px rgba(0, 12, 40, .35); }
  h1 .hl { background: linear-gradient(100deg, #9fd3ff 8%, #ffe08a 88%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .sub { margin: 24px 0 0; font-size: 21px; line-height: 1.72; color: rgba(223, 235, 255, .82); font-weight: 400; letter-spacing: .01em; max-width: 640px; }
  .sub b { color: #fff; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 32px; }
  .chip { display: inline-flex; align-items: center; gap: 8px; padding: 8px 15px; border-radius: 12px; border: 1px solid rgba(173, 209, 255, .22); background: rgba(139, 184, 255, .1); color: #e5f0ff; font-size: 16px; font-weight: 500; letter-spacing: .01em; }
  .chip i { width: 6px; height: 6px; border-radius: 50%; background: #ffd86b; box-shadow: 0 0 12px rgba(255, 216, 107, .8); }
  .sources { position: absolute; left: 76px; bottom: 46px; display: flex; align-items: center; gap: 12px; font-size: 15px; color: rgba(190, 210, 240, .7); }
  .sources .src { padding: 6px 13px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, .16); background: rgba(255, 255, 255, .06); color: rgba(236, 244, 255, .95); font-size: 15px; font-weight: 500; letter-spacing: .01em; }
  .sources .dot { width: 3px; height: 3px; border-radius: 50%; background: rgba(255, 255, 255, .3); }
  .art { position: absolute; right: 0; top: 0; width: 560px; height: 640px; }
  .halo { position: absolute; right: -90px; top: -160px; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle at 50% 50%, rgba(255, 216, 107, .62) 0%, rgba(255, 205, 108, .22) 38%, rgba(255, 205, 108, 0) 70%); filter: blur(2px); }
  .sun { position: absolute; right: 155px; top: 18px; width: 138px; height: 138px; border-radius: 50%; background: radial-gradient(circle at 36% 32%, #fff4c4 0%, #ffd86b 42%, #f5b44a 100%); box-shadow: 0 0 90px 26px rgba(255, 204, 100, .42); }
  .cloud-bg { position: absolute; right: 16px; top: 330px; opacity: .14; transform: scale(2.4); transform-origin: right bottom; }
  .back-card { position: absolute; width: 318px; height: 388px; left: 122px; top: 96px; border-radius: 34px; background: linear-gradient(150deg, #22365b 0%, #2b4472 52%, #36548b 100%); border: 1px solid rgba(255, 255, 255, .14); box-shadow: 0 34px 70px rgba(0, 8, 28, .55); transform: rotate(7deg); }
  .back-card::after { content: ""; position: absolute; left: 30px; top: 32px; width: 58px; height: 58px; border-radius: 50%; background: radial-gradient(circle at 38% 34%, #fff2bb, #ffd163); opacity: .9; box-shadow: 0 0 40px rgba(255, 209, 99, .45); }
  .hero-card { position: absolute; width: 350px; left: 112px; top: 122px; padding: 26px 26px 22px; border-radius: 32px; color: #fff; border: 1px solid rgba(255, 255, 255, .34); background: linear-gradient(142deg, #6796d8 0%, #709fd9 46%, #8bb5e8 100%); box-shadow: 0 36px 70px rgba(0, 16, 48, .5), inset 0 1px 0 rgba(255, 255, 255, .35); transform: rotate(-2.2deg); overflow: hidden; }
  .hero-card::before { content: ""; position: absolute; right: -70px; top: -80px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, .3), transparent 68%); }
  .hc-top { position: relative; display: flex; align-items: center; gap: 8px; font-size: 21px; font-weight: 600; letter-spacing: .01em; }
  .hc-arrow { margin-left: auto; width: 30px; height: 30px; border-radius: 10px; background: rgba(255, 255, 255, .16); display: grid; place-items: center; font-size: 16px; font-weight: 400; opacity: .9; }
  .hc-temp { position: relative; margin-top: 12px; font-family: "SF Pro Display", "Avenir Next", -apple-system, sans-serif; font-size: 112px; font-weight: 300; line-height: .98; letter-spacing: -.05em; text-shadow: 0 8px 24px rgba(20, 52, 104, .24); }
  .hc-cond { position: relative; display: flex; align-items: baseline; gap: 12px; margin-top: 10px; font-size: 19px; font-weight: 600; }
  .hc-range { font-size: 14px; font-weight: 400; opacity: .82; }
  .hc-hours { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-top: 22px; padding-top: 16px; border-top: 1px solid rgba(255, 255, 255, .3); }
  .hc-hour { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .hc-hour em { font-style: normal; font-size: 12px; opacity: .8; }
  .hc-hour span { font-size: 15px; font-weight: 500; }
  .chip-float { position: absolute; display: inline-flex; align-items: center; gap: 9px; padding: 11px 17px; border-radius: 15px; font-size: 15px; font-weight: 500; color: #eaf3ff; border: 1px solid rgba(255, 255, 255, .22); background: rgba(14, 32, 60, .62); box-shadow: 0 18px 40px rgba(0, 8, 30, .4), inset 0 1px 0 rgba(255, 255, 255, .12); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .chip-float i { width: 7px; height: 7px; border-radius: 50%; background: #8fd0ff; box-shadow: 0 0 10px #8fd0ff; }
  .chip-a { right: 26px; top: 66px; transform: rotate(3deg); }
  .chip-b { right: 36px; bottom: 132px; transform: rotate(2deg); }
  .chip-b i { background: #ffd86b; box-shadow: 0 0 10px #ffd86b; }
  .chip-c { left: 42px; top: 46px; transform: rotate(-4deg); }
  .chip-c i { background: #a7f0c6; box-shadow: 0 0 10px #a7f0c6; }
  /* English copy runs longer than the Chinese original. */
  .banner.en .copy { width: 700px; }
  .banner.en h1 { font-size: 68px; line-height: 1.06; letter-spacing: -.035em; margin-top: 40px; }
  .banner.en .sub { margin-top: 22px; font-size: 20px; line-height: 1.6; max-width: 660px; }
  .banner.en .chips { margin-top: 26px; gap: 8px; }
  .banner.en .chip { font-size: 15px; padding: 8px 13px; }
  .banner.en .brand-pill { letter-spacing: .015em; }
  .banner.en .hc-range { font-size: 13px; }
</style></head>
<body>
<div class="banner${en ? ' en' : ''}">
  <div class="grain"></div>
  <div class="copy">
    <div class="brand">
      <img class="logo" src="data:image/svg+xml;base64,${iconBase64}" alt="">
      <span class="brand-name">dsh-weather</span><span class="brand-pill">${en ? 'DeepSeek Harness plugin' : 'DeepSeek Harness 插件'}</span>
    </div>
    ${en
      ? '<h1>Good weather,<br><span class="hl">at a glance.</span></h1>'
      : '<h1>抬眼，就是<span class="hl">好天气</span>。</h1>'}
    <p class="sub">${en
      ? 'Live weather in your DeepSeek Harness sidebar.<br><b>One card</b> for right now. <b>One dashboard</b> for the hours and days ahead.'
      : '把实时天气卡片和完整的天气看板，放进 DeepSeek Harness 侧栏。<br><b>一张卡片</b>看当下，<b>一块看板</b>读出接下来几小时和未来五天。'}</p>
    <div class="chips">
      ${en
        ? '<span class="chip"><i></i>Live sidebar card</span><span class="chip"><i></i>Hourly + 5-day forecast</span><span class="chip"><i></i>Light / dark / system</span><span class="chip"><i></i>Resizable &amp; responsive</span>'
        : '<span class="chip"><i></i>实时天气卡片</span><span class="chip"><i></i>逐小时 + 5 日预报</span><span class="chip"><i></i>白天 / 夜间外观</span><span class="chip"><i></i>可调尺寸 · 响应式</span>'}
    </div>
  </div>
  <div class="sources"><span>${en ? 'Sources' : '数据源'}</span><span class="src">${en ? 'Seniverse' : '心知天气'}</span><span class="dot"></span><span class="src">${en ? 'Amap' : '高德'}</span><span class="dot"></span><span class="src">OpenWeather</span><span class="dot"></span><span>${en ? 'No npm install' : '零 npm 依赖'}</span></div>
  <div class="art">
    <div class="halo"></div><div class="sun"></div>
    <div class="cloud-bg">${weatherSvg('cloudy', 64, 'onBanner')}</div>
    <div class="back-card"></div>
    <div class="hero-card">
      <div class="hc-top">${weatherSvg('cloudy', 24, 'onBanner')}<span>${en ? 'Shenzhen' : '深圳'}</span><span class="hc-arrow">↗</span></div>
      <div class="hc-temp">23°</div>
      <div class="hc-cond"><span>${en ? 'Mostly clear' : '晴，少云'}</span><span class="hc-range">${en ? 'High 22° · Low 19°' : '最高 22° · 最低 19°'}</span></div>
      <div class="hc-hours">${hourCells}</div>
    </div>
    <div class="chip-float chip-a"><i></i>${en ? 'Hourly dashboard' : '天气看板 · 逐小时'}</div>
    <div class="chip-float chip-b"><i></i>${en ? '°C / °F switch' : '°C / °F 一键切换'}</div>
    <div class="chip-float chip-c"><i></i>${en ? 'Dark theme' : '深色主题'}</div>
  </div>
</div>
</body></html>`
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  await ensureVendor()
  await rm(PAGES, { recursive: true, force: true })
  await mkdir(PAGES, { recursive: true })
  await mkdir(OUT, { recursive: true })
  await mkdir(join(OUT, 'en'), { recursive: true })

  const react = await readFile(join(VENDOR, 'react.js'), 'utf8')
  const reactDom = await readFile(join(VENDOR, 'react-dom.js'), 'utf8')
  const clientSource = (await readFile(join(ROOT, 'client.js'), 'utf8')).replace(/<\/script/gi, '<\\/script')
  const fixtures = await loadFixtures()
  // Store preview timestamps in mid-November 2026 on purpose: the component derives Today/Tomorrow
  // from the real clock, so anchoring to November keeps weekday labels stable (今天/明天 + weekdays).
  for (const weather of Object.values(fixtures)) {
    weather.observedAt = weather.observedAt.replace(/^2026-12-15T(\d\d):\d\d:\d\d/, '2026-11-15T$1:18:00')
    weather.daily.forEach((day, index) => {
      const date = new Date(Date.UTC(2026, 10, 15 + index))
      day.date = date.toISOString().slice(0, 10)
    })
  }

  // 1. Banner
  const iconBase64 = Buffer.from(await readFile(join(ROOT, 'icon.svg'))).toString('base64')
  for (const lang of ['zh', 'en']) {
    const bannerPath = join(PAGES, `banner-${lang}.html`)
    await writeFile(bannerPath, bannerHtml(iconBase64, lang))
    const bannerOut = join(OUT, lang === 'en' ? 'en/banner.png' : 'banner.png')
    await rm(bannerOut, { force: true })
    await screenshot(bannerPath, bannerOut, 1280, 640, 1)
    console.log(`wrote docs/assets/${lang === 'en' ? 'en/' : ''}banner.png (1280×640)`)
  }

  // 2. Component previews, Chinese under docs/assets and English under docs/assets/en
  const targets = []
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en'
    const dir = en ? join(OUT, 'en') : OUT
    const city = (key) => en ? CITY_EN[fixtures[key].locationName] : { shenzhen: '深圳', shanghai: '上海', beijing: '北京', hangzhou: '杭州' }[key]
    const cities = (keys) => keys.map(city)

    const lightWeather = localize(fixtures.shenzhen, lang)
    const darkWeather = localize(fixtures.beijing, lang)
    const rainWeather = localize(fixtures.hangzhou, lang)
    const lightStatus = statusFor({ location: city('shenzhen'), cities: cities(['shenzhen', 'shanghai', 'beijing']), appearance: 'light' })
    const darkStatus = statusFor({ location: city('beijing'), cities: cities(['beijing', 'shanghai', 'shenzhen']), appearance: 'dark' })
    const cardLightStatus = statusFor({ location: city('shenzhen'), cities: cities(['shenzhen', 'shanghai', 'beijing']), appearance: 'light', cardWidth: 300, cardHeight: 196 })
    const cardDarkStatus = statusFor({ location: city('hangzhou'), cities: cities(['hangzhou', 'shanghai', 'shenzhen']), appearance: 'dark', cardWidth: 300, cardHeight: 196 })

    const suffix = en ? '.en' : ''
    const add = (name, params, wrapper = '<div id="metricsTarget" class="window"><div id="mount"></div></div>', kind = 'dashboard') => targets.push({ name: `${name}${suffix}`, lang, kind, dir, params, wrapper })

    add('dashboard-light', { kind: 'dashboard', lang, status: lightStatus, weather: lightWeather, unit: 'c' }, '<div id="metricsTarget" class="window"><div id="mount"></div></div>', 'dashboard')
    add('dashboard-dark', { kind: 'dashboard', lang, status: darkStatus, weather: darkWeather, unit: 'c' }, '<div id="metricsTarget" class="window"><div id="mount"></div></div>', 'dashboard')
    add('settings', {
      kind: 'settings', lang, status: { ...lightStatus, location: en ? 'Shenzhen' : '深圳', cities: cities(['shenzhen', 'shanghai', 'beijing']) },
      form: { provider: 'openweather', location: en ? 'Shenzhen,Shanghai,Beijing' : '深圳,上海,北京', refreshMinutes: 15, appearance: 'auto', cardWidth: 216, cardHeight: 184, seniverseApiVersion: 'v3', amapSignatureEnabled: false },
    }, '<div id="metricsTarget" class="window-settings"><div id="mount"></div></div>', 'settings')
    add('sidebar-light', {
      kind: 'preview', lang,
      widgets: [{ id: 'mount', status: cardLightStatus, weather: lightWeather }],
    }, '<div id="metricsTarget" class="sidebar-demo"><div id="mount" class="sidebar-slot"></div></div>', 'preview')
    add('sidebar-dark', {
      kind: 'preview', lang,
      widgets: [{ id: 'mount', status: cardDarkStatus, weather: rainWeather }],
    }, '<div id="metricsTarget" class="sidebar-demo"><div id="mount" class="sidebar-slot"></div></div>', 'preview')
  }

  for (const target of targets) {
    const theme = target.name.includes('dark') ? 'dark' : 'light'
    const html = previewHtml({
      kind: target.kind, theme, lang: target.lang, title: 'dsh-weather · ' + target.name,
      payload: target.params, wrapper: target.wrapper, vendorReact: react, vendorReactDom: reactDom, clientSource,
    })
    const htmlPath = join(PAGES, target.name + '.html')
    await writeFile(htmlPath, html)
    const size = await measure(htmlPath)
    const padding = target.kind === 'preview' ? 48 * 2 : target.kind === 'settings' ? 58 * 2 : 58 * 2
    const out = join(target.dir, target.name.replace(/\.en$/, '') + '.png')
    await rm(out, { force: true })
    await screenshot(htmlPath, out, size.w + padding, size.h + (target.kind === 'preview' ? 96 : 104), 2)
    console.log(`wrote ${out.slice(ROOT.length + 1)} (${size.w}×${size.h} css px)`)
  }
  console.log('done. README artwork is in docs/assets/.')
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
