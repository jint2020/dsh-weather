/**
 * @jint2020/dsh-weather — Client half (Web module loader factory).
 *
 * Registers three UI pieces:
 * - `sidebar.footer.action`: 左下角即时天气预览，点击进入天气看板。
 * - `main` (key `dsh-weather`): 天气看板。
 * - `settings.section` (id `dsh-weather`): 「天气配置」页，只能配置心知天气 / 高德 / OpenWeather。
 *
 * All text goes through the Client locale service (namespace `dsh-weather`).
 * Styles use `--dsw-alias-*` theme tokens for chrome; the sky gradient is artwork.
 */
window.__ModuleLoader__.load({
  id: '@jint2020/dsh-weather',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    // react-dom is optional: when the module table lacks it, the fixed-position scrim still covers the viewport.
    const createPortal = (() => {
      try { const dom = require('react-dom'); return typeof dom?.createPortal === 'function' ? dom.createPortal : null } catch { return null }
    })()
    const portalTo = (tree, container) => (createPortal ? createPortal(tree, container) : tree)
    const { useEffect, useMemo, useState, useSyncExternalStore, useCallback } = React

    const NS = 'dsh-weather'
    const PACKAGE = '@jint2020/dsh-weather'
    const PANEL_ID = 'dsh-weather'
    const SECTION_ID = 'dsh-weather'
    const ENTRY_ID = 'dsh-weather'
    const API_BASE = 'dsh-weather/api/'

    /** Appearance modes for the sidebar card; `auto` follows the OS scheme. */
    const APPEARANCES = [
      { id: 'light', label: 'appearanceLight' },
      { id: 'dark', label: 'appearanceDark' },
      { id: 'auto', label: 'appearanceAuto' },
    ]

    const PROVIDERS = [
      { id: 'seniverse', name: '心知天气', nameEn: 'Seniverse' },
      { id: 'amap', name: '高德', nameEn: 'Amap' },
      { id: 'openweather', name: 'OpenWeather', nameEn: 'OpenWeather' },
    ]

    // ---------------------------------------------------------------------------
    // Locale
    // ---------------------------------------------------------------------------
    const zh = {
      title: '天气',
      panel: '天气看板',
      settingsNav: '天气配置',
      settingsTitle: '天气配置',
      settingsDescription: '选择天气数据服务商并填写对应的 API Key。仅支持心知天气、高德与 OpenWeather。',
      provider: '数据服务商',
      location: '城市',
      locationPlaceholder: '例如：杭州,上海,北京（逗号分隔，第一个为默认）',
      appearance: '外观',
      appearanceLight: '白天',
      appearanceDark: '夜间',
      appearanceAuto: '跟随系统',
      appearanceHint: '控制左下角天气卡片的外观；「跟随系统」会随操作系统在白天与夜间之间切换。',
      cardSize: '卡片尺寸',
      cardWidth: '卡片宽度（px）',
      cardHeight: '卡片高度（px）',
      cardSizeHint: '当前 {w} × {h} px，仅影响左下角预览卡片。',
      cityHint: '用逗号分隔多个城市，第一个作为默认城市，并会同步到天气看板左上角的城市标签。',
      refreshMinutes: '自动刷新间隔（分钟）',
      seniversePublicKey: '心知天气公钥',
      seniversePrivateKey: '心知天气私钥',
      seniverseVersion: '心知天气接口版本',
      amapKey: '高德 Web 服务 Key',
      amapPrivateKey: '高德数字签名私钥',
      amapSignature: '已在高德控制台开启数字签名',
      openweatherKey: 'OpenWeather API Key',
      required: '必填',
      optional: '选填',
      requiredWhen: '选择 v4 时必填',
      requiredWhenSignature: '开启数字签名后必填',
      set: '已设置',
      notSet: '未设置',
      keepHint: '已保存的密钥不会显示；留空则保持不变',
      clear: '清除',
      willClear: '保存后将清除已保存的密钥',
      save: '保存',
      saving: '保存中…',
      discard: '放弃',
      saved: '已保存',
      saveFailed: '保存失败：{reason}',
      formUnavailable: '当前运行环境不提供配置表单，请直接编辑插件的 cordis 配置。',
      missingKeys: '尚未填写：{fields}',
      notConfigured: '尚未配置天气服务',
      configureHint: '请到「设置 → 天气配置」选择服务商并填写 API Key。',
      openSettings: '打开设置',
      windScaleValue: '{value} 级',
      listSeparator: '、',
      staleError: '刷新失败：{message}',
      now: '现在',
      city: '城市',
      justUpdated: '刚刚更新',
      unitToggle: '切换摄氏 / 华氏',
      collapseCard: '缩小天气卡片',
      expandCard: '恢复卡片大小',
      close: '关闭天气看板',
      highLowFull: '最高 {high}°   最低 {low}°',
      details: '详细信息',
      summaryDayNight: '{day}转{night}',
      summaryWind: '{dir} {scale}级',
      summarySeparator: '，',
      tomorrow: '明天',
      loading: '正在获取天气…',
      retry: '重试',
      refresh: '刷新',
      error: '获取天气失败',
      feelsLike: '体感',
      humidity: '湿度',
      windDirection: '风向',
      windScale: '风力',
      windSpeed: '风速',
      highLow: '{high}° / {low}°',
      hourly: '逐小时',
      daily: '未来几天',
      today: '今天',
      noHourly: '当前服务商不提供逐小时数据',
      attribution: '数据来源',
      updatedLabel: '更新时间',
      providerLabel: '服务商',
      updated: '更新于 {time}',
      degrees: '{value}°',
      noLocation: '未设置城市',
      secretFieldNames: {
        location: '城市',
        seniversePublicKey: '心知天气公钥',
        seniversePrivateKey: '心知天气私钥',
        amapKey: '高德 Key',
        amapPrivateKey: '高德数字签名私钥',
        openweatherKey: 'OpenWeather Key',
      },
    }
    const en = {
      title: 'Weather',
      panel: 'Weather dashboard',
      settingsNav: 'Weather',
      settingsTitle: 'Weather settings',
      settingsDescription: 'Choose a weather provider and enter its API key. Only Seniverse, Amap, and OpenWeather are supported.',
      provider: 'Provider',
      location: 'City',
      locationPlaceholder: 'e.g. Hangzhou,Shanghai,Beijing (comma separated, first is default)',
      appearance: 'Appearance',
      appearanceLight: 'Light',
      appearanceDark: 'Dark',
      appearanceAuto: 'Follow system',
      appearanceHint: 'Controls the sidebar weather card. Follow system switches between light and dark with the OS.',
      cardSize: 'Card size',
      cardWidth: 'Card width (px)',
      cardHeight: 'Card height (px)',
      cardSizeHint: 'Currently {w} × {h} px; affects the sidebar preview card only.',
      cityHint: 'Separate cities with commas; the first is the default and becomes the dashboard city tabs.',
      refreshMinutes: 'Refresh interval (minutes)',
      seniversePublicKey: 'Seniverse public key',
      seniversePrivateKey: 'Seniverse private key',
      seniverseVersion: 'Seniverse API version',
      amapKey: 'Amap web service key',
      amapPrivateKey: 'Amap digital signature key',
      amapSignature: 'Digital signature enabled in the Amap console',
      openweatherKey: 'OpenWeather API key',
      required: 'required',
      optional: 'optional',
      requiredWhen: 'required for v4',
      requiredWhenSignature: 'required when signature is enabled',
      set: 'set',
      notSet: 'not set',
      keepHint: 'Saved keys are never shown; leave blank to keep the current value',
      clear: 'Clear',
      willClear: 'The saved key will be removed on save',
      save: 'Save',
      saving: 'Saving…',
      discard: 'Discard',
      saved: 'Saved',
      saveFailed: 'Save failed: {reason}',
      formUnavailable: 'This deployment does not expose a configuration form; edit the plugin config directly.',
      missingKeys: 'Missing: {fields}',
      notConfigured: 'Weather is not configured',
      configureHint: 'Open Settings → Weather, choose a provider and enter its API key.',
      openSettings: 'Open settings',
      windScaleValue: 'Beaufort {value}',
      listSeparator: ', ',
      staleError: 'Refresh failed: {message}',
      now: 'Now',
      city: 'City',
      justUpdated: 'Just updated',
      unitToggle: 'Switch °C / °F',
      collapseCard: 'Shrink weather card',
      expandCard: 'Restore weather card size',
      close: 'Close weather dashboard',
      highLowFull: 'High {high}°   Low {low}°',
      details: 'Details',
      summaryDayNight: '{day}, turning {night}',
      summaryWind: '{dir}, force {scale}',
      summarySeparator: ', ',
      tomorrow: 'Tomorrow',
      loading: 'Loading weather…',
      retry: 'Retry',
      refresh: 'Refresh',
      error: 'Could not load weather',
      feelsLike: 'Feels like',
      humidity: 'Humidity',
      windDirection: 'Wind',
      windScale: 'Wind force',
      windSpeed: 'Wind speed',
      highLow: '{high}° / {low}°',
      hourly: 'Hourly',
      daily: 'Daily',
      today: 'Today',
      noHourly: 'This provider does not provide hourly data',
      attribution: 'Data source',
      updatedLabel: 'Updated',
      providerLabel: 'Provider',
      updated: 'Updated {time}',
      degrees: '{value}°',
      noLocation: 'No city set',
      secretFieldNames: {
        location: 'City',
        seniversePublicKey: 'Seniverse public key',
        seniversePrivateKey: 'Seniverse private key',
        amapKey: 'Amap key',
        amapPrivateKey: 'Amap signature key',
        openweatherKey: 'OpenWeather key',
      },
    }

    const format = (text, params) => text.replace(/\{(\w+)\}/g, (_, key) => String(params?.[key] ?? ''))
    const joinList = (items, t) => items.join(t('listSeparator'))

    // ---------------------------------------------------------------------------
    // Host API
    // ---------------------------------------------------------------------------
    function apiUrl(route) {
      // Resolve against the page base so reverse-proxy prefixes and the desktop
      // shell's forwarded origin keep working.
      return new URL(API_BASE + route, document.baseURI).href
    }

    async function fetchJson(route) {
      const response = await fetch(apiUrl(route), { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    }

    const api = {
      status: async () => {
        const body = await fetchJson('status')
        if (!body.ok) throw new Error(body.error?.message ?? 'status failed')
        return body.status
      },
      weather: async (force = false, location) => {
        const params = new URLSearchParams()
        if (force) params.set('refresh', '1')
        if (location) params.set('location', location)
        const query = params.toString()
        const body = await fetchJson(`weather${query ? `?${query}` : ''}`)
        if (!body.ok) { const error = new Error(body.error?.message ?? 'weather failed'); error.provider = body.error?.provider; throw error }
        return body.weather
      },
    }

    // ---------------------------------------------------------------------------
    // Weather store (shared by preview + dashboard)
    // ---------------------------------------------------------------------------
    function createWeatherStore() {
      let state = { status: undefined, weather: undefined, error: undefined, loading: false, city: null }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      const patch = (partial) => { state = { ...state, ...partial }; emit() }
      let inflight = null
      let lastFetch = new Map() // location -> ms
      let forceQueued = false

      async function refresh({ force = false, location } = {}) {
        if (inflight) { if (force) forceQueued = true; return inflight }
        const requested = location || null
        patch({ loading: true })
        inflight = (async () => {
          try {
            if (state.status === undefined || state.statusStale) { const status = await api.status(); patch({ status, statusStale: false }) }
            const status = state.status
            if (!status.ready && !requested) { lastFetch.clear(); patch({ weather: undefined, error: { notConfigured: true, message: '', missing: status.missing } }); return }
            if (requested && requested !== state.city) patch({ city: requested, weather: undefined, error: undefined })
            const key = requested ?? 'default'
            const ttl = Math.max(1, Number(status.refreshMinutes) || 15) * 60_000
            const weather = await api.weather(force || Date.now() - (lastFetch.get(key) ?? 0) > Math.min(ttl, 60_000), requested ?? undefined)
            lastFetch.set(key, Date.now())
            patch({ weather, error: undefined })
          } catch (error) {
            patch({ error: { message: error.message ?? String(error), provider: error.provider } })
          } finally {
            patch({ loading: false })
            inflight = null
            if (forceQueued) { forceQueued = false; void refresh({ force: true }) }
          }
        })()
        return inflight
      }

      return {
        getSnapshot: () => state,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        refresh,
        invalidate: () => { lastFetch.clear(); state = { ...state, statusStale: true }; emit() },
      }
    }

    const useWeather = (store) => useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
    /** Remember whether the sidebar card is compact across remounts and reloads (best effort). */
    const COMPACT_STORAGE_KEY = `${NS}:sidebar-card-compact`
    function readCompactPreference() {
      try { return typeof window !== 'undefined' && window.localStorage?.getItem(COMPACT_STORAGE_KEY) === '1' } catch { return false }
    }
    function writeCompactPreference(compact) {
      try { if (typeof window !== 'undefined') window.localStorage?.setItem(COMPACT_STORAGE_KEY, compact ? '1' : '0') } catch { /* storage unavailable */ }
    }
    /** Shared UI state: dashboard dialog (with anchor origin), temperature unit, selected city tab, compact card. */
    function createUiStore() {
      let state = { dialog: null, unit: 'c', city: null, compact: readCompactPreference() }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => state,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        openDialog: (origin) => { state = { ...state, dialog: { origin } }; emit() },
        closeDialog: () => { if (state.dialog) { state = { ...state, dialog: null }; emit() } },
        setUnit: (unit) => { state = { ...state, unit }; emit() },
        setCity: (city) => { state = { ...state, city }; emit() },
        toggleCompact: () => { const compact = !state.compact; state = { ...state, compact }; writeCompactPreference(compact); emit() },
      }
    }
    const useUi = (ui) => useSyncExternalStore(ui.subscribe, ui.getSnapshot, ui.getSnapshot)

    /**
     * Resolve the plugin's own appearance preference to a concrete scheme.
     * `auto` follows the OS preference, so the card matches the desktop rather than
     * the Harness theme; `light`/`dark` pin it.
     * @param preference 'auto' | 'light' | 'dark'
     * @param systemDark whether the OS currently prefers dark
     * @returns 'light' | 'dark'
     */
    function resolveScheme(preference, systemDark) {
      if (preference === 'light' || preference === 'dark') return preference
      return systemDark ? 'dark' : 'light'
    }

    /** Track `prefers-color-scheme` so `auto` follows live OS changes. */
    function useSystemDark() {
      const query = '(prefers-color-scheme: dark)'
      const subscribe = useCallback((listener) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {}
        const media = window.matchMedia(query)
        media.addEventListener?.('change', listener)
        return () => media.removeEventListener?.('change', listener)
      }, [])
      const get = useCallback(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false), [])
      return useSyncExternalStore(subscribe, get, () => false)
    }
    const missingLabel = (missing, t) => joinList((missing ?? []).map((field) => t(`secretFieldNames.${field}`)), t)

    // ---------------------------------------------------------------------------
    // Styles (component-local; removed when the components unmount)
    // ---------------------------------------------------------------------------
    const CSS = `
.dshw-style-host { display: none; }
/* ---------- Sidebar preview card (design: blue gradient card at sidebar foot) ---------- */
.dshw-preview { position: relative; container-type: size; container-name: dshw-card; display: flex; flex-direction: column; width: 100%; box-sizing: border-box; margin: 0 0 6px; padding: clamp(8px, 6cqi, 14px) clamp(8px, 6cqi, 14px) clamp(6px, 5cqi, 12px); border-radius: 16px; border: 1px solid rgba(255,255,255,.22); overflow: hidden; cursor: pointer; color: #fff; text-align: left; font: inherit; background: linear-gradient(135deg, #5c89c6 0%, #6a93cb 50%, #779bd2 100%); box-shadow: 0 8px 20px rgba(60, 90, 150, .22); transition: transform .18s cubic-bezier(.2,.8,.2,1), box-shadow .18s, height .2s cubic-bezier(.23,1,.32,1); }
.dshw-preview-shell { position: relative; width: 100%; max-width: 100%; min-width: 0; }
.dshw-preview.dshw-preview-compact { justify-content: center; padding-top: clamp(6px, 4cqi, 10px); padding-bottom: clamp(6px, 4cqi, 10px); }
/* Night appearance: the same card on a deep-blue sky, with brighter accents. */
.dshw-preview.dshw-scheme-dark { border-color: rgba(255,255,255,.14); background: linear-gradient(135deg, #1d2b47 0%, #24365a 55%, #2f4670 100%); box-shadow: 0 8px 20px rgba(0, 0, 0, .38); }
/* Height tiers: a short card drops the hourly strip, a tall one gives the hours more room. */
@container dshw-card (max-height: 132px) { .dshw-preview-hours { display: none; } }
@container dshw-card (min-height: 230px) { .dshw-preview-hour { gap: 3px; } .dshw-preview-hours { padding-top: 10px; } }
/* Narrow tiers: fewer hour columns so each cell stays legible. */
@container dshw-card (max-width: 178px) { .dshw-preview-hours { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@container dshw-card (max-width: 132px) { .dshw-preview-hours { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.dshw-rail.dshw-scheme-dark { border-color: rgba(255,255,255,.14); background: linear-gradient(180deg, #24365a, #2f4670); }
.dshw-preview:hover { transform: translateY(-1px) scale(1.01); box-shadow: 0 12px 26px rgba(60, 90, 150, .3); }
.dshw-preview:active { transform: scale(.985); }
.dshw-preview:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshw-card-toggle { position: absolute; top: 8px; right: 8px; z-index: 2; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 1px solid rgba(255,255,255,.28); border-radius: 9px; color: #fff; background: rgba(255,255,255,.16); box-shadow: 0 1px 3px rgba(20, 40, 80, .14); cursor: pointer; font: inherit; transition: background .14s ease, transform .12s cubic-bezier(.2,.8,.2,1); }
.dshw-card-toggle:hover { background: rgba(255,255,255,.3); }
.dshw-card-toggle:active { transform: scale(.93); }
.dshw-card-toggle:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.dshw-card-toggle svg { display: block; }
.dshw-preview-compact-top { display: flex; align-items: center; gap: clamp(3px, 2.5cqi, 7px); min-width: 0; padding-right: 30px; font-size: clamp(11px, min(6.4cqi, 22cqh), 15px); font-weight: 600; line-height: 1.3; }
.dshw-preview-compact-top .dshw-preview-place { flex: 0 1 auto; }
.dshw-preview-compact-cond { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; font-size: clamp(10px, 5.4cqi, 13px); opacity: .88; }
.dshw-preview-compact-bottom { display: flex; align-items: baseline; gap: clamp(3px, 2cqi, 8px); margin-top: clamp(1px, 1cqi, 4px); min-width: 0; }
.dshw-preview-compact-bottom .dshw-preview-temp { margin: 0; font-size: clamp(22px, min(13cqi, 38cqh), 34px); }
.dshw-preview-compact-bottom .dshw-preview-range { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@container dshw-card (max-width: 170px) { .dshw-preview-compact-cond { display: none; } }
.dshw-preview-top { display: flex; align-items: center; gap: clamp(3px, 2.5cqi, 7px); padding-right: 30px; font-size: clamp(11px, 6.4cqi, 15px); font-weight: 600; letter-spacing: .01em; min-width: 0; }
.dshw-preview-place { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1 1 auto; }
.dshw-preview-temp { margin: clamp(2px, 2cqi, 6px) 0 0 clamp(0px, 2cqi, 8px); font-size: clamp(22px, 17cqi, 44px); line-height: 1; font-weight: 300; letter-spacing: -.02em; }
.dshw-preview-text { margin-top: clamp(2px, 1.6cqi, 6px); font-size: clamp(10px, 5.4cqi, 13px); opacity: .9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshw-preview-range { margin-top: 2px; font-size: clamp(10px, 5.4cqi, 13px); opacity: .8; font-variant-numeric: tabular-nums; }
.dshw-preview-hours { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2px; margin-top: auto; padding-top: clamp(4px, 3cqi, 8px); border-top: 1px solid rgba(255,255,255,.28); min-height: 0; }
.dshw-preview-hour { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 1px; font-size: clamp(8px, 4.4cqi, 11px); line-height: 1.15; opacity: .95; font-variant-numeric: tabular-nums; min-width: 0; overflow: hidden; }
.dshw-preview-hour small { font-size: inherit; opacity: .8; white-space: nowrap; }
.dshw-preview-dim { color: rgba(255,255,255,.82); font-size: clamp(10px, 5.4cqi, 13px); line-height: 1.45; margin: 4px 0 0 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
.dshw-preview-dim.dshw-preview-compact-hint { display: block; margin-top: 2px; white-space: nowrap; text-overflow: ellipsis; -webkit-line-clamp: unset; }
.dshw-preview-missing { margin-top: auto; font-size: clamp(9px, 4.6cqi, 11px); font-weight: 600; background: rgba(255,255,255,.22); border-radius: 999px; padding: 2px 8px; display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshw-rail { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; width: 40px; margin: 0 auto 8px; padding: 6px 0 4px; border-radius: 12px; border: 1px solid rgba(255,255,255,.2); cursor: pointer; color: #fff; font: inherit; background: linear-gradient(180deg, #5c89c6, #779bd2); }
.dshw-rail:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshw-rail-alert { position: absolute; top: 4px; right: 4px; width: 8px; height: 8px; border-radius: 50%; background: #ffd86b; box-shadow: 0 0 0 2px rgba(47,111,209,.6); }
.dshw-rail-temp { font-size: 12px; font-weight: 600; }
/* ---------- Dashboard (design: anchored dialog with scrim) ---------- */
.dshw-scrim { position: fixed; inset: 0; z-index: 60; background: rgba(20, 22, 28, .32); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; padding: clamp(8px, 2.5vw, 24px); animation: dshw-fade .18s ease-out; }
.dshw-dialog { position: relative; width: min(842px, 100%); max-height: min(880px, calc(100dvh - 32px)); display: flex; flex-direction: column; border-radius: 22px; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); box-shadow: 0 24px 64px rgba(20, 30, 60, .28); animation: dshw-pop .32s cubic-bezier(.2,.9,.25,1.15); transform-origin: var(--dshw-origin, 12% 92%); }
@keyframes dshw-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes dshw-pop { from { opacity: 0; transform: scale(.86) translateY(14px) } to { opacity: 1; transform: none } }
.dshw-close { position: absolute; top: 12px; right: 12px; z-index: 2; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 999px; border: none; cursor: pointer; color: #fff; background: rgba(255,255,255,.18); font: inherit; font-size: 16px; }
.dshw-close:hover { background: rgba(255,255,255,.3); }
.dshw-close:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.dshw-hero { position: relative; color: #fff; padding: clamp(10px, 2vw, 14px) clamp(12px, 2.4vw, 18px) clamp(12px, 2.6vw, 18px); background: linear-gradient(135deg, #5c89c6 0%, #6a93cb 50%, #779bd2 100%); }
.dshw-tabs { display: flex; align-items: center; gap: 6px; padding-right: 40px; overflow-x: auto; scrollbar-width: none; }
.dshw-tabs::-webkit-scrollbar { display: none; }
.dshw-tab { flex: none; height: 28px; padding: 0 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,.35); background: transparent; color: #fff; font: inherit; font-size: 12px; cursor: pointer; }
.dshw-tab[aria-selected="true"] { background: rgba(255,255,255,.92); color: #3a5f9e; border-color: transparent; font-weight: 600; }
.dshw-hero-meta-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 11px; opacity: .85; }
.dshw-hero-config { margin-left: auto; height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.35); background: rgba(255,255,255,.14); color: #fff; font: inherit; font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.dshw-hero-config:hover { background: rgba(255,255,255,.26); }
.dshw-hero-unit { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.35); background: rgba(255,255,255,.14); color: #fff; font: inherit; font-size: 12px; cursor: pointer; font-variant-numeric: tabular-nums; }
.dshw-hero-main { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 12px; margin-top: 8px; }
.dshw-hero-city { font-size: 15px; font-weight: 600; opacity: .95; }
.dshw-hero-deg { font-size: clamp(44px, 9vw, 72px); line-height: 1; font-weight: 200; letter-spacing: -.03em; margin-top: 2px; }
.dshw-hero-cond { margin-top: 4px; font-size: 14px; }
.dshw-hero-range { margin-top: 2px; font-size: 12px; opacity: .85; font-variant-numeric: tabular-nums; }
.dshw-hero-summary { margin-top: 10px; font-size: 12px; opacity: .9; }
.dshw-hero-icon { filter: drop-shadow(0 6px 14px rgba(0, 30, 80, .25)); }
.dshw-body { flex: 1; min-height: 0; overflow: auto; padding: clamp(12px, 2.2vw, 16px) clamp(12px, 2.4vw, 18px) clamp(14px, 2.6vw, 20px); scrollbar-gutter: stable; }
.dshw-section { margin-top: 18px; }
.dshw-section:first-child { margin-top: 0; }
.dshw-section h2 { margin: 0; font-size: 13px; line-height: 18px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dshw-section-sub { margin: 2px 0 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dshw-hours { display: flex; gap: 6px; margin-top: 10px; overflow-x: auto; padding-bottom: 4px; scroll-snap-type: x mandatory; scrollbar-width: thin; }
.dshw-hour { flex: none; width: clamp(52px, 7vw, 66px); display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 0; border-radius: 12px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-size: 12px; color: var(--dsw-alias-label-primary); scroll-snap-align: start; font-variant-numeric: tabular-nums; }
.dshw-hour small { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dshw-hour-now { background: var(--dsw-alias-interactive-bg-active); }
.dshw-days { display: flex; flex-direction: column; margin-top: 10px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.dshw-day { display: grid; grid-template-columns: 44px 26px 34px minmax(48px, 1fr) minmax(60px, 140px) 34px; align-items: center; gap: clamp(6px, 1.2vw, 10px); padding: 9px 14px; font-size: 12px; font-variant-numeric: tabular-nums; }
.dshw-day + .dshw-day { border-top: 1px solid var(--dsw-alias-border-l1); }
.dshw-day-date { color: var(--dsw-alias-label-secondary); }
.dshw-day-cond { color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dshw-day-bar { position: relative; height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-3); overflow: hidden; }
.dshw-day-bar i { position: absolute; top: 0; bottom: 0; border-radius: 999px; background: linear-gradient(90deg, #7fb0e8, #f0a86b); }
.dshw-day-hi { text-align: right; font-weight: 600; }
.dshw-day-lo { text-align: left; color: var(--dsw-alias-label-secondary); }
.dshw-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: clamp(8px, 1.4vw, 10px); margin-top: 10px; }
.dshw-tile { padding: 12px 14px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); min-height: 84px; }
.dshw-tile label { display: block; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dshw-tile b { display: block; margin-top: 6px; font-size: 20px; line-height: 1.3; font-weight: 600; font-variant-numeric: tabular-nums; }
.dshw-tile small { display: block; margin-top: 4px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dshw-foot { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dshw-notice { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 20px 22px; border-radius: 16px; border: 1px dashed var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); }
.dshw-notice h2 { margin: 0; font-size: 15px; color: var(--dsw-alias-label-primary); }
.dshw-notice p { margin: 0; }
.dshw-stale { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-label-danger, #d9534f); color: var(--dsw-alias-label-danger, #d9534f); background: var(--dsw-alias-bg-layer-1); font-size: 13px; }
.dshw-btn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; cursor: pointer; }
.dshw-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dshw-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshw-btn:disabled { opacity: .6; cursor: default; }
.dshw-btn-primary { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary-invert); }
.dshw-spin { animation: dshw-spin 1s linear infinite; }
@keyframes dshw-spin { to { transform: rotate(360deg); } }
/* ---------- Main panel (sidebar entry): hosts the dialog or a notice ---------- */
.dshw-page { display: flex; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 14px; line-height: 1.6; }
.dshw-content { width: min(842px, 100%); margin: 0 auto; padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(14px, 4vw, 48px) clamp(24px, 4vw, 48px); box-sizing: border-box; display: flex; flex-direction: column; }
.dshw-page .dshw-hero, .dshw-page .dshw-body { border-radius: 22px; }
.dshw-page .dshw-hero { border: 1px solid var(--dsw-alias-border-l1); border-bottom: none; border-radius: 22px 22px 0 0; }
.dshw-page .dshw-body { border: 1px solid var(--dsw-alias-border-l1); border-top: none; border-radius: 0 0 22px 22px; overflow: visible; }
/* ---------- Settings section ---------- */
.dshw-settings { display: flex; flex-direction: column; gap: 18px; padding: 4px 0 8px; color: var(--dsw-alias-label-primary); font-size: 14px; }
.dshw-settings h2 { margin: 0 0 10px; font-size: 15px; line-height: 22px; font-weight: 600; }
.dshw-settings p { margin: 0; color: var(--dsw-alias-label-secondary); }
.dshw-card { padding: 16px 18px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.dshw-providers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dshw-provider { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer; text-align: left; }
.dshw-provider[aria-checked="true"] { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary) inset; }
.dshw-provider:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshw-provider b { display: block; font-weight: 600; }
.dshw-provider small { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dshw-field { display: flex; flex-direction: column; gap: 6px; margin-top: 14px; }
.dshw-field:first-child, .dshw-card > .dshw-field:first-child { margin-top: 0; }
.dshw-label { display: flex; align-items: baseline; gap: 8px; font-size: 13px; color: var(--dsw-alias-label-primary); }
.dshw-label small { color: var(--dsw-alias-label-tertiary); }
.dshw-tag { font-size: 11px; line-height: 18px; padding: 0 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.dshw-tag-required { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dshw-tag-missing { border-color: var(--dsw-alias-label-danger, #d9534f); color: var(--dsw-alias-label-danger, #d9534f); }
.dshw-tag-set { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.dshw-input { height: 34px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; box-sizing: border-box; width: 100%; }
.dshw-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent); }
.dshw-input-row { display: flex; gap: 8px; align-items: center; }
.dshw-check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
.dshw-actions { display: flex; align-items: center; gap: 10px; padding-top: 6px; }
.dshw-status { font-size: 13px; color: var(--dsw-alias-label-secondary); }
.dshw-status-error { color: var(--dsw-alias-label-danger, #d9534f); }
/* Narrow viewports: the dashboard's two-column rows and the settings grids stack. */
@media (max-width: 720px) {
  .dshw-providers { grid-template-columns: 1fr; }
  .dshw-day { grid-template-columns: 40px 24px 1fr auto; }
  .dshw-day-bar, .dshw-day-lo, .dshw-day-cond { display: none; }
  .dshw-hero-main { gap: 8px; }
  .dshw-tabs { gap: 4px; }
}
@media (max-width: 520px) {
  .dshw-dialog { border-radius: 16px; }
  .dshw-hero-icon { display: none; }
  .dshw-hero-main { grid-template-columns: 1fr; }
  .dshw-day { grid-template-columns: 36px 22px 1fr auto; gap: 6px; padding: 8px 10px; }
  .dshw-tile { min-height: 68px; padding: 10px 12px; }
  .dshw-foot { flex-direction: column; gap: 6px; }
  .dshw-actions { flex-wrap: wrap; }
}
/* Short viewports: keep the dashboard usable on small laptop screens. */
@media (max-height: 640px) {
  .dshw-hero-deg { font-size: clamp(36px, 7vw, 52px); }
  .dshw-dialog { max-height: calc(100dvh - 16px); }
}
@media (prefers-reduced-motion: reduce) { .dshw-preview, .dshw-card-toggle, .dshw-scrim, .dshw-dialog, .dshw-spin { transition: none; animation: none; } }
`

    /**
     * The plugin stylesheet. The preview, rail, panel, dialog and settings page can
     * each be mounted independently, so every one of them renders this element;
     * identical blocks are harmless and React dedupes by `key` within one list.
     */
    const Styles = () => h('style', { key: 'dshw-styles', 'data-dshw': 'styles' }, CSS)

    // ---------------------------------------------------------------------------
    // Icons
    // ---------------------------------------------------------------------------
    // Icon palette per surface: `onColor` for the blue hero/preview card, `onSurface` for panels and rows.
    const PALETTE = {
      onColor: { sun: '#FFD86B', cloud: '#FFFFFF', cloudDim: '#DDE7F3', drop: '#A7D8FF', bolt: '#FFE27A', detail: '#C9DCF0' },
      onSurface: { sun: '#E8A33D', cloud: '#9BB1C9', cloudDim: '#C3D2E2', drop: '#5B9BD5', bolt: '#E0A93B', detail: '#AFC2D4' },
    }
    function WeatherIcon({ kind, size = 28, className, tone = 'onColor' }) {
      const p = PALETTE[tone] ?? PALETTE.onColor
      const sun = h('g', { key: 'sun' }, h('circle', { cx: 32, cy: 26, r: 10, fill: p.sun }),
        ...[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => h('rect', {
          key: deg, x: 30.5, y: 8, width: 3, height: 6, rx: 1.5, fill: p.sun, transform: `rotate(${deg} 32 26)`,
        })))
      const cloud = (fill = p.cloud) => h('path', {
        d: 'M20 48a7 7 0 0 1 .6-13.98A10 10 0 0 1 39.5 30a8 8 0 0 1 4.5 14.7V48H20z', fill,
      })
      const drops = [24, 32, 40].map((x, i) => h('rect', { key: i, x: x - 1.5, y: 50, width: 3, height: 7, rx: 1.5, fill: p.drop }))
      const flakes = [24, 32, 40].map((x, i) => h('circle', { key: i, cx: x, cy: 53, r: 2.2, fill: p.detail }))
      const bolt = h('path', { d: 'M31 48l-4 8h4l-2 6 7-9h-4l3-5z', fill: p.bolt })
      const fogLines = [50, 55, 60].map((y, i) => h('rect', { key: i, x: 18, y, width: 28 - i * 4, height: 2.5, rx: 1.25, fill: p.cloudDim }))
      let content
      switch (kind) {
        case 'sunny': content = sun; break
        case 'clear': content = h('path', { d: 'M40 14a16 16 0 1 0 10 28A16 16 0 0 1 40 14z', fill: p.sun }); break
        case 'cloudy': content = [h('g', { key: 's', opacity: .9 }, h('circle', { cx: 24, cy: 22, r: 7, fill: p.sun })), h('path', { key: 'c', d: 'M18 46a7 7 0 0 1 .6-13.98A10 10 0 0 1 37.5 28a8 8 0 0 1 4.5 14.7V46H18z', fill: p.cloud })]; break
        case 'rain': content = [cloud(), drops]; break
        case 'snow': content = [cloud(), flakes]; break
        case 'thunder': content = [cloud(), bolt]; break
        case 'fog': content = [cloud(p.cloudDim), fogLines]; break
        default: content = cloud(p.cloudDim)
      }
      return h('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': true, className, style: { flex: 'none' } }, content)
    }

    const KIND_OF_CODE = (provider, code, text) => {
      if (provider === 'openweather') {
        const id = Number(code)
        if (id >= 200 && id < 300) return 'thunder'
        if (id >= 300 && id < 600) return 'rain'
        if (id >= 600 && id < 700) return 'snow'
        if (id >= 700 && id < 800) return 'fog'
        if (id === 800) return 'sunny'
        if (id === 801 || id === 802) return 'cloudy'
        return 'overcast'
      }
      if (provider === 'seniverse') {
        const n = Number(code)
        if ([0, 1, 2, 3].includes(n)) return 'sunny'
        if ([4, 5, 6, 7, 8].includes(n)) return 'cloudy'
        if ([9, 10].includes(n)) return 'overcast'
        if ([11, 12].includes(n)) return 'fog'
        if (n >= 19 && n <= 24) return 'snow'
        if (n >= 29 && n <= 32) return 'thunder'
        if (n >= 13) return 'rain'
        return 'cloudy'
      }
      if (/雪/.test(text)) return 'snow'
      if (/雷/.test(text)) return 'thunder'
      if (/雨/.test(text)) return 'rain'
      if (/雾|霾|尘|沙/.test(text)) return 'fog'
      if (/阴/.test(text)) return 'overcast'
      if (/云/.test(text)) return 'cloudy'
      return 'sunny'
    }

    const providerName = (id, lang) => PROVIDERS.find((provider) => provider.id === id)?.[lang === 'zh' ? 'name' : 'nameEn'] ?? id
    const fmtTemp = (value) => (typeof value === 'number' ? `${Math.round(value)}°` : '—')
    const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    function dayLabel(date, lang, t) {
      if (!date) return ''
      const today = new Date()
      const tomorrow = new Date(today.getTime() + 86_400_000)
      if (date === today.toISOString().slice(0, 10)) return t('today')
      if (date === tomorrow.toISOString().slice(0, 10)) return t('tomorrow')
      const parsed = new Date(`${date}T00:00:00Z`)
      return Number.isNaN(parsed.getTime()) ? date : (lang === 'zh' ? WEEKDAYS : WEEKDAYS_EN)[parsed.getUTCDay()]
    }
    const timeLabel = (iso) => {
      if (!iso) return ''
      const date = new Date(iso)
      return Number.isNaN(date.getTime()) ? iso : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    // ---------------------------------------------------------------------------
    // Sidebar preview (design: blue gradient card, place + temp + condition + range,
    // then a 5-column strip of upcoming hours)
    // ---------------------------------------------------------------------------
    function unitLabel(t, unit) { return unit === 'f' ? '°F' : '°C' }
    function toUnit(celsius, unit) {
      if (typeof celsius !== 'number') return undefined
      return unit === 'f' ? celsius * 9 / 5 + 32 : celsius
    }
    const fmtUnit = (celsius, unit) => (typeof celsius === 'number' ? `${Math.round(toUnit(celsius, unit))}°` : '—')

    /** Compact sidebar card height (px); a configured height below this stays untouched. */
    const COMPACT_CARD_HEIGHT = 84

    /** Diagonal arrows point inward when the card can shrink, outward when it can be restored. */
    function CardSizeIcon({ compact }) {
      const paths = compact
        ? ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7']
        : ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M3 21l7-7']
      return h('svg', { viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        paths.map((d) => h('path', { key: d, d })))
    }

    function WeatherPreview({ wide, t, lang, store, openDashboard, ui, openSettings, unit, setUnit, city, setCity }) {
      const snapshot = useWeather(store)
      useEffect(() => { void store.refresh() }, [store])
      const uiState = useUi(ui)
      const dialog = uiState.dialog
      const compact = uiState.compact === true
      const weather = snapshot.weather
      const hours = (weather?.hourly ?? []).filter((entry) => entry.time).slice(0, 5)
      const today = weather?.daily?.[0]
      const kindOf = (entry) => KIND_OF_CODE(weather.provider, entry.code, entry.text)
      const label = weather ? `${t('title')}：${weather.locationName} ${fmtUnit(weather.current.temperature, unit)} ${weather.current.text}` : `${t('title')}：${snapshot.error?.notConfigured ? t('notConfigured') : (snapshot.error ? t('error') : t('loading'))}`
      // Appearance and card size are Host settings; `auto` follows the OS scheme live.
      const systemDark = useSystemDark()
      const scheme = resolveScheme(snapshot.status?.appearance ?? 'auto', systemDark)
      const cardWidth = snapshot.status?.cardWidth ?? 216
      const cardHeight = snapshot.status?.cardHeight ?? 184
      // The size toggle is a local, remembered preference; restoring always uses the current Host size.
      const visibleHeight = compact ? Math.min(cardHeight, COMPACT_CARD_HEIGHT) : cardHeight
      const toggleLabel = compact ? t('expandCard') : t('collapseCard')

      if (wide === false) {
        return h(React.Fragment, null,
          h(Styles, { key: 'styles' }),
          h('button', { type: 'button', className: scheme === 'dark' ? 'dshw-rail dshw-scheme-dark' : 'dshw-rail', 'data-scheme': scheme, title: label, onClick: openDashboard, 'aria-label': label },
            weather ? null : h('span', { className: 'dshw-rail-alert', 'aria-hidden': true }),
            h(WeatherIcon, { kind: weather ? kindOf(weather.current) : 'cloudy', size: 22 }),
            weather ? h('span', { className: 'dshw-rail-temp' }, fmtUnit(weather.current.temperature, unit)) : null))
      }

      const top = weather
        ? h('div', { className: 'dshw-preview-top', key: 'top' },
            h(WeatherIcon, { kind: kindOf(weather.current), size: 18 }),
            h('span', { className: 'dshw-preview-place' }, weather.locationName || snapshot.status?.location || ''))
        : h('div', { className: 'dshw-preview-top', key: 'top' },
            h(WeatherIcon, { kind: snapshot.error?.notConfigured ? 'cloudy' : 'fog', size: 18 }),
            h('span', { className: 'dshw-preview-place' }, snapshot.error?.notConfigured ? t('notConfigured') : (snapshot.error ? t('error') : t('loading'))))

      let body
      if (weather) {
        const high = typeof today?.high === 'number' ? today.high : weather.current.temperature
        const low = typeof today?.low === 'number' ? today.low : weather.current.temperature
        const temp = h('div', { className: 'dshw-preview-temp', key: 'temp' }, fmtUnit(weather.current.temperature, unit))
        const range = h('div', { className: 'dshw-preview-range', key: 'range' }, format(t('highLow'), { high: Math.round(toUnit(high, unit)), low: Math.round(toUnit(low, unit)) }))
        body = compact
          ? [
              h('div', { className: 'dshw-preview-compact-top', key: 'top' },
                h(WeatherIcon, { kind: kindOf(weather.current), size: 18 }),
                h('span', { className: 'dshw-preview-place' }, weather.locationName || snapshot.status?.location || ''),
                weather.current.text ? h('span', { className: 'dshw-preview-compact-cond' }, weather.current.text) : null),
              h('div', { className: 'dshw-preview-compact-bottom', key: 'summary' }, temp, range),
            ]
          : [
              top,
              temp,
              h('div', { className: 'dshw-preview-text', key: 'text' }, weather.current.text || ''),
              range,
              hours.length ? h('div', { className: 'dshw-preview-hours', key: 'hours' },
                hours.map((entry, index) => h('div', { className: 'dshw-preview-hour', key: `${entry.time}-${index}` },
                  h('small', null, index === 0 ? t('now') : entry.time),
                  h(WeatherIcon, { kind: kindOf(entry), size: 16 }),
                  h('span', null, fmtUnit(entry.temperature, unit))))) : null,
            ]
      } else {
        const missing = snapshot.error?.missing ?? snapshot.status?.missing ?? []
        const hint = snapshot.error?.notConfigured ? t('configureHint') : (snapshot.error?.message ?? '')
        body = compact
          ? [
              top,
              hint ? h('p', { className: 'dshw-preview-dim dshw-preview-compact-hint', key: 'hint' }, hint) : null,
            ]
          : [
              top,
              h('p', { className: 'dshw-preview-dim', key: 'hint' }, hint),
              missing.length ? h('span', { className: 'dshw-preview-missing', key: 'missing' }, format(t('missingKeys'), { fields: missingLabel(missing, t) })) : null,
            ]
      }

      return h(React.Fragment, null,
        h(Styles, { key: 'styles' }),
        h('div', { className: 'dshw-preview-shell', style: { width: `${cardWidth}px` }, 'data-compact': compact ? 'true' : 'false' },
          h('button', {
            type: 'button',
            className: ['dshw-preview', scheme === 'dark' ? 'dshw-scheme-dark' : '', compact ? 'dshw-preview-compact' : ''].filter(Boolean).join(' '),
            style: { height: `${visibleHeight}px` },
            'data-scheme': scheme,
            onClick: openDashboard,
            'aria-label': label,
          }, body),
          h('button', {
            type: 'button',
            className: 'dshw-card-toggle',
            title: toggleLabel,
            'aria-label': toggleLabel,
            'aria-expanded': !compact,
            onClick: () => ui.toggleCompact(),
          }, h(CardSizeIcon, { compact }))),
        dialog ? h(DashboardDialog, { key: 'dialog', t, lang, store, origin: dialog.origin, onClose: () => ui.closeDialog(), openSettings, unit, setUnit, city, setCity }) : null)
    }

    // ---------------------------------------------------------------------------
    // Dashboard (design: dialog anchored at the sidebar-foot card, city tabs,
    // °C/°F toggle, hourly scroller, 10-day list, detail tiles)
    // ---------------------------------------------------------------------------
    /**
     * City tabs for the dashboard, from the Host `location` setting (comma separated).
     * The first entry is the default the preview shows; the list falls back to the
     * configured location when the setting is empty.
     */
    function cityListOf(status, weather) {
      const configured = Array.isArray(status?.cities) ? status.cities.filter((name) => typeof name === 'string' && name.trim() !== '') : []
      if (configured.length > 0) return configured
      const fallback = weather?.locationName || status?.location
      return fallback ? [fallback] : []
    }

    /** One detail tile; a provider that omits a field shows the same em dash as an unrenderable value. */
    function DetailTile({ label, value, note }) {
      const text = value === undefined || value === null || value === '' ? '—' : value
      return h('div', { className: 'dshw-tile' },
        h('label', null, label),
        h('b', null, text),
        note ? h('small', null, note) : null)
    }

    /** Day condition text: one phrase when both halves agree, `day → night` only when they differ. */
    function dayCondition(day) {
      const dayText = (day.textDay || '').trim()
      const nightText = (day.textNight || '').trim()
      if (dayText && nightText && dayText !== nightText) return `${dayText} → ${nightText}`
      return dayText || nightText || '—'
    }

    function DashboardView({ t, lang, store, unit, setUnit, city, setCity, openSettings, onClose }) {
      const snapshot = useWeather(store)
      const weather = snapshot.weather
      const current = weather?.current
      const days = weather?.daily ?? []
      const lows = days.map((day) => day.low).filter((value) => typeof value === 'number')
      const highs = days.map((day) => day.high).filter((value) => typeof value === 'number')
      const min = lows.length ? Math.min(...lows) : 0
      const max = highs.length ? Math.max(...highs) : 1
      const hours = weather?.hourly ?? []
      const refresh = () => { void store.refresh({ force: true }) }
      const summary = weather ? weatherSummary(weather, t) : ''

      const hero = weather ? h('div', { className: 'dshw-hero' },
        h('div', { className: 'dshw-tabs', role: 'tablist', 'aria-label': t('city') },
          cityListOf(snapshot.status, weather).map((name) => h('button', {
            key: name, type: 'button', role: 'tab', className: 'dshw-tab',
            'aria-selected': (snapshot.city ?? snapshot.status?.location ?? weather.locationName ?? '') === name,
            onClick: () => { setCity(name); void store.refresh({ force: true, location: name }) },
          }, name)),
          h('button', { type: 'button', className: 'dshw-hero-unit', onClick: () => setUnit(unit === 'c' ? 'f' : 'c'), title: t('unitToggle'), 'aria-label': t('unitToggle') }, unitLabel(t, unit)),
          h('button', { type: 'button', className: 'dshw-hero-config', onClick: openSettings }, '⚙ ', t('settingsNav'))),
        h('div', { className: 'dshw-hero-meta-row' },
          h('span', null, weather.observedAt ? format(t('updated'), { time: timeLabel(weather.observedAt) }) : t('justUpdated')),
          h('span', { 'aria-hidden': true }, '·', ), h('span', null, providerName(weather.provider, lang))),
        h('div', { className: 'dshw-hero-main' },
          h('div', null,
            h('div', { className: 'dshw-hero-city' }, weather.locationName),
            h('div', { className: 'dshw-hero-deg' }, fmtUnit(current.temperature, unit)),
            h('div', { className: 'dshw-hero-cond' }, current.text || ''),
            h('div', { className: 'dshw-hero-range' }, days.length ? format(t('highLowFull'), { high: Math.round(toUnit(days[0].high, unit)), low: Math.round(toUnit(days[0].low, unit)) }) : ''),
            summary ? h('div', { className: 'dshw-hero-summary' }, summary) : null),
          h(WeatherIcon, { kind: KIND_OF_CODE(weather.provider, current.code, current.text), size: 132, className: 'dshw-hero-icon' }))) : null

      const hourly = weather ? h('div', { className: 'dshw-section' },
        h('h2', null, t('hourly')),
        hours.length
          ? h('div', { className: 'dshw-hours' }, hours.map((entry, index) => h('div', { className: index === 0 ? 'dshw-hour dshw-hour-now' : 'dshw-hour', key: `${entry.time}-${index}` },
              h('small', null, index === 0 ? t('now') : entry.time),
              h(WeatherIcon, { kind: KIND_OF_CODE(weather.provider, entry.code, entry.text), size: 26, tone: 'onSurface' }),
              h('span', null, fmtUnit(entry.temperature, unit)),
              h('small', null, entry.text || ''))))
          : h('p', { className: 'dshw-section-sub' }, t('noHourly'))) : null

      const daily = weather && days.length ? h('div', { className: 'dshw-section' },
        h('h2', null, t('daily')),
        h('div', { className: 'dshw-days' }, days.map((day) => {
          const high = typeof day.high === 'number' ? day.high : current.temperature
          const low = typeof day.low === 'number' ? day.low : current.temperature
          const left = max > min ? ((low - min) / (max - min)) * 100 : 0
          const width = max > min ? (Math.max(1, high - low) / (max - min)) * 100 : 100
          return h('div', { className: 'dshw-day', key: day.date || day.textDay },
            h('span', { className: 'dshw-day-date' }, dayLabel(day.date, lang, t)),
            h(WeatherIcon, { kind: KIND_OF_CODE(weather.provider, '', day.textDay || day.text), size: 22, tone: 'onSurface' }),
            h('span', { className: 'dshw-day-lo' }, fmtUnit(low, unit)),
            h('span', { className: 'dshw-day-bar', 'aria-hidden': true }, h('i', { style: { left: `${left}%`, width: `${Math.min(100 - left, width)}%` } })),
            h('span', { className: 'dshw-day-cond' }, dayCondition(day)),
            h('span', { className: 'dshw-day-hi' }, fmtUnit(high, unit)))
        }))) : null

      // Only render a tile for a value the provider actually returned: Amap omits feels-like and
      // wind speed entirely, and a grid of em dashes reads as a defect rather than a data gap.
      const tiles = weather ? [
        current.feelsLike !== undefined ? { key: 'feels', label: t('feelsLike'), value: fmtUnit(current.feelsLike, unit) } : null,
        current.windScale !== undefined || current.windDirection
          ? {
              key: 'wind',
              label: t('windDirection'),
              value: current.windScale !== undefined ? format(t('windScaleValue'), { value: current.windScale }) : '—',
              note: current.windDirection || undefined,
            }
          : null,
        current.humidity !== undefined ? { key: 'humidity', label: t('humidity'), value: `${Math.round(current.humidity)}%` } : null,
        current.windSpeed !== undefined ? { key: 'speed', label: t('windSpeed'), value: `${Math.round(current.windSpeed)} km/h` } : null,
        { key: 'provider', label: t('providerLabel'), value: providerName(weather.provider, lang) },
        { key: 'updated', label: t('updatedLabel'), value: weather.observedAt ? timeLabel(weather.observedAt) : t('justUpdated') },
      ].filter(Boolean) : []
      const details = weather ? h('div', { className: 'dshw-section' },
        h('h2', null, t('details')),
        h('div', { className: 'dshw-grid' }, tiles.map((tile) => h(DetailTile, { key: tile.key, label: tile.label, value: tile.value, note: tile.note })))) : null

      const stale = snapshot.error && weather ? h('div', { className: 'dshw-stale', role: 'status' },
        h('span', null, format(t('staleError'), { message: snapshot.error.message })),
        h('button', { type: 'button', className: 'dshw-btn', onClick: refresh }, t('retry'))) : null

      const notice = !weather ? h('div', { className: 'dshw-notice' },
        h('h2', null, snapshot.error?.notConfigured ? t('notConfigured') : (snapshot.error ? t('error') : t('loading'))),
        snapshot.error?.notConfigured
          ? h('p', null, t('configureHint'), snapshot.error.missing?.length ? ` ${format(t('missingKeys'), { fields: missingLabel(snapshot.error.missing, t) })}` : '')
          : (snapshot.error ? h('p', null, snapshot.error.message) : null),
        snapshot.error?.notConfigured
          ? h('button', { type: 'button', className: 'dshw-btn dshw-btn-primary', onClick: openSettings }, t('openSettings'))
          : (snapshot.error ? h('button', { type: 'button', className: 'dshw-btn', onClick: refresh }, t('retry')) : null)) : null

      return h(React.Fragment, null,
        hero,
        h('div', { className: 'dshw-body' },
          stale,
          notice,
          h('div', { className: 'dshw-foot', style: { marginTop: 0, marginBottom: 4 } },
            h('span', null, weather ? `${t('attribution')}：${weather.attribution}` : ''),
            weather ? h('button', { type: 'button', className: 'dshw-btn', disabled: snapshot.loading, onClick: refresh, 'aria-busy': snapshot.loading },
              h('span', { className: snapshot.loading ? 'dshw-spin' : undefined, 'aria-hidden': true }, '⟳'), t('refresh')) : null),
          hourly,
          daily,
          details))
    }

    function weatherSummary(weather, t) {
      const current = weather.current
      const today = weather.daily?.[0]
      const parts = []
      parts.push(today?.textDay && today?.textNight && today.textDay !== today.textNight ? format(t('summaryDayNight'), { day: today.textDay, night: today.textNight }) : (current.text || ''))
      if (current.windDirection && current.windScale !== undefined) parts.push(format(t('summaryWind'), { dir: current.windDirection, scale: current.windScale }))
      return parts.join(t('summarySeparator'))
    }

    /** Anchored dialog opened from the sidebar card (design: scrim + spring pop from the card). */
    function DashboardDialog({ t, lang, store, origin, onClose, openSettings, unit, setUnit, city, setCity }) {
      const dialogRef = React.useRef(null)
      useEffect(() => {
        const previous = document.activeElement
        const node = dialogRef.current
        node?.querySelector('.dshw-close')?.focus?.()
        const onKey = (event) => {
          if (event.key === 'Escape') { event.stopPropagation(); onClose(); return }
          if (event.key !== 'Tab' || !node) return
          const focusables = [...node.querySelectorAll('button, [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled)
          if (!focusables.length) return
          const first = focusables[0]; const last = focusables[focusables.length - 1]
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
        }
        window.addEventListener('keydown', onKey, true)
        return () => {
          window.removeEventListener('keydown', onKey, true)
          if (previous && typeof previous.focus === 'function') previous.focus()
        }
      }, [onClose])
      const style = { '--dshw-origin': origin }
      const tree = h('div', { className: 'dshw-scrim', onClick: (event) => { if (event.target === event.currentTarget) onClose() } },
        h(Styles),
        h('div', { ref: dialogRef, className: 'dshw-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('panel'), style },
          h('button', { type: 'button', className: 'dshw-close', onClick: onClose, 'aria-label': t('close') }, '×'),
          h(DashboardView, { t, lang, store, unit, setUnit, city, setCity, openSettings, onClose })))
      // Portal to <body> when react-dom is available so the scrim escapes the sidebar's
      // stacking context; otherwise the fixed-position scrim still covers the viewport.
      return portalTo(tree, document.body)
    }

    /** Main-panel entry: same dashboard inline (no scrim) so the sidebar nav row also reaches it. */
    function WeatherPanel({ t, lang, store, openSettings, unit, setUnit, city, setCity }) {
      const snapshot = useWeather(store)
      useEffect(() => { void store.refresh({ force: true }) }, [store])
      return h('div', { className: 'dshw-page', role: 'region', 'aria-label': t('panel') },
        h(Styles),
        h('div', { className: 'dshw-content' },
          h(DashboardView, { t, lang, store, unit, setUnit, city, setCity, openSettings, onClose: () => {} })))
    }

    // ---------------------------------------------------------------------------
    // Settings section
    // ---------------------------------------------------------------------------
    const SECRET_FIELDS = ['seniversePublicKey', 'seniversePrivateKey', 'amapKey', 'amapPrivateKey', 'openweatherKey']

    /** Mirror of the Host key rule, evaluated against the draft (typed secrets count as present). */
    function validateDraft(draft) {
      const missing = []
      const has = (field) => Boolean(draft.secrets[field]?.trim()) || draft.presence[field] === true
      if (draft.provider === 'seniverse') {
        if (!has('seniversePublicKey')) missing.push('seniversePublicKey')
        if (draft.seniverseApiVersion === 'v4' && !has('seniversePrivateKey')) missing.push('seniversePrivateKey')
      } else if (draft.provider === 'amap') {
        if (!has('amapKey')) missing.push('amapKey')
        if (draft.amapSignatureEnabled === true && !has('amapPrivateKey')) missing.push('amapPrivateKey')
      } else if (draft.provider === 'openweather' && !has('openweatherKey')) {
        missing.push('openweatherKey')
      }
      return missing
    }

    function SecretField({ field, label, note, required, draft, setDraft, t }) {
      const present = draft.presence[field] === true
      const tag = h('span', { className: required ? `dshw-tag ${present ? 'dshw-tag-required' : 'dshw-tag-missing'}` : 'dshw-tag' }, required ? t('required') : t('optional'))
      return h('div', { className: 'dshw-field' },
        h('label', { className: 'dshw-label', htmlFor: `dshw-${field}` },
          h('span', null, label),
          note ? h('small', null, note) : null,
          tag,
          h('span', { className: 'dshw-tag dshw-tag-set' }, present ? t('set') : t('notSet'))),
        h('div', { className: 'dshw-input-row' },
          h('input', {
            id: `dshw-${field}`, type: 'password', className: 'dshw-input', autoComplete: 'off', spellCheck: false,
            placeholder: present ? t('keepHint') : t('notSet'), value: draft.secrets[field] ?? '',
            onChange: (event) => setDraft({ secrets: { ...draft.secrets, [field]: event.target.value }, clear: { ...draft.clear, [field]: false } }),
          }),
          present ? h('button', { type: 'button', className: 'dshw-btn', onClick: () => setDraft({ secrets: { ...draft.secrets, [field]: '' }, clear: { ...draft.clear, [field]: true } }), title: t('clear') }, t('clear')) : null),
        draft.clear[field] ? h('p', { style: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' } }, t('willClear')) : null)
    }

    function WeatherSettings({ t, store, entryId, configForms }) {
      const snapshot = useWeather(store)
      const presence = snapshot.status?.configured ?? {}
      const form = configForms?.get?.(entryId)
      const subscribe = useCallback((listener) => (form ? form.subscribe(listener) : () => {}), [form])
      const getSnap = useCallback(() => (form ? form.getSnapshot() : undefined), [form])
      const formSnapshot = useSyncExternalStore(subscribe, getSnap, getSnap)
      const value = formSnapshot?.value ?? {}
      const [draft, setDraftRaw] = useState(null)
      const [busy, setBusy] = useState(false)
      const [message, setMessage] = useState(null)
      const ready = formSnapshot?.status === 'ready'
      const effective = draft ?? {
        provider: value.provider ?? 'seniverse',
        location: value.location ?? '',
        seniverseApiVersion: value.seniverseApiVersion ?? 'v3',
        amapSignatureEnabled: value.amapSignatureEnabled === true,
        refreshMinutes: value.refreshMinutes ?? 15,
        appearance: value.appearance ?? 'auto',
        cardWidth: value.cardWidth ?? 216,
        cardHeight: value.cardHeight ?? 184,
        secrets: {},
        clear: {},
        presence: { seniversePublicKey: presence.seniverse?.publicKey, seniversePrivateKey: presence.seniverse?.privateKey, amapKey: presence.amap?.key, amapPrivateKey: presence.amap?.privateKey, openweatherKey: presence.openweather?.key },
      }
      const setDraft = (partial) => setDraftRaw({ ...effective, ...partial })
      const missing = validateDraft(effective)
      const modified = draft !== null

      const save = useCallback(async () => {
        if (!form) return
        setBusy(true)
        setMessage(null)
        try {
          const fields = ['provider', 'location', 'seniverseApiVersion', 'amapSignatureEnabled', 'refreshMinutes', 'appearance', 'cardWidth', 'cardHeight']
          const numeric = new Set(['refreshMinutes', 'cardWidth', 'cardHeight'])
          const ops = []
          for (const field of fields) {
            const current = numeric.has(field) ? Number(value[field]) : value[field]
            const nextValue = numeric.has(field) ? Number(draft[field]) : draft[field]
            if (nextValue !== current && draft[field] !== undefined) ops.push({ op: 'set', path: [field], value: nextValue })
          }
          for (const field of SECRET_FIELDS) {
            if (draft.clear[field]) ops.push({ op: 'unset', path: [field] })
            else if (draft.secrets[field]?.trim()) ops.push({ op: 'set', path: [field], value: draft.secrets[field].trim() })
          }
          const ok = ops.length === 0 ? true : await form.mutate(ops, formSnapshot?.revision)
          if (!ok) { setMessage({ kind: 'error', text: format(t('saveFailed'), { reason: 'rejected' }) }); return }
          setDraftRaw(null)
          setMessage({ kind: 'ok', text: t('saved') })
          store.invalidate()
          await store.refresh({ force: true })
        } catch (error) {
          setMessage({ kind: 'error', text: format(t('saveFailed'), { reason: error.message ?? String(error) }) })
        } finally { setBusy(false) }
      }, [form, draft, value, formSnapshot, t, store])

      const toggle = (field, next) => setDraft({ [field]: next })

      const secretProps = (field) => ({ field, draft: effective, setDraft, t })
      const unavailable = !form || formSnapshot?.status === 'unavailable'

      return h('div', { className: 'dshw-settings' },
        h(Styles),
        h('section', null,
          h('h2', null, t('settingsTitle')),
          h('p', null, t('settingsDescription'))),
        unavailable
          ? h('div', { className: 'dshw-notice' }, h('p', null, t('formUnavailable')))
          : h(React.Fragment, null,
              h('div', { className: 'dshw-card' },
                h('div', { className: 'dshw-field' },
                  h('div', { className: 'dshw-label' }, t('provider')),
                  h('div', { className: 'dshw-providers', role: 'radiogroup', 'aria-label': t('provider') },
                    PROVIDERS.map((provider) => h('button', {
                      key: provider.id, type: 'button', className: 'dshw-provider', role: 'radio', 'aria-checked': effective.provider === provider.id,
                      tabIndex: effective.provider === provider.id ? 0 : -1,
                      onClick: () => toggle('provider', provider.id),
                      onKeyDown: (event) => {
                        const index = PROVIDERS.findIndex((entry) => entry.id === provider.id)
                        const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (index + 1) % PROVIDERS.length
                          : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (index + PROVIDERS.length - 1) % PROVIDERS.length
                            : event.key === 'Home' ? 0 : event.key === 'End' ? PROVIDERS.length - 1 : -1
                        if (next >= 0) {
                          event.preventDefault()
                          toggle('provider', PROVIDERS[next].id)
                          event.currentTarget.parentElement?.querySelectorAll('[role=radio]')[next]?.focus()
                        }
                      },
                    }, h('span', null, h('b', null, provider.name)))))),
                h('div', { className: 'dshw-field' },
                  h('label', { className: 'dshw-label', htmlFor: 'dshw-location' }, t('location')),
                  h('input', { id: 'dshw-location', className: 'dshw-input', value: effective.location, placeholder: t('locationPlaceholder'), onChange: (event) => toggle('location', event.target.value) }),
                  h('p', { className: 'dshw-section-sub' }, t('cityHint'))),
                h('div', { className: 'dshw-field' },
                  h('label', { className: 'dshw-label', htmlFor: 'dshw-refresh' }, t('refreshMinutes')),
                  h('input', { id: 'dshw-refresh', className: 'dshw-input', type: 'number', min: 1, max: 180, value: effective.refreshMinutes, onChange: (event) => { const parsed = Number(event.target.value); if (event.target.value !== '' && Number.isFinite(parsed)) toggle('refreshMinutes', Math.min(180, Math.max(1, parsed))) } })),
                h('div', { className: 'dshw-field' },
                  h('div', { className: 'dshw-label' }, t('appearance')),
                  h('div', { className: 'dshw-providers', role: 'radiogroup', 'aria-label': t('appearance') },
                    APPEARANCES.map((mode) => h('button', {
                      key: mode.id, type: 'button', className: 'dshw-provider', role: 'radio', 'aria-checked': effective.appearance === mode.id,
                      tabIndex: effective.appearance === mode.id ? 0 : -1,
                      onClick: () => toggle('appearance', mode.id),
                    }, h('span', null, h('b', null, t(mode.label)))))),
                  h('p', { className: 'dshw-section-sub' }, t('appearanceHint'))),
                h('div', { className: 'dshw-field' },
                  h('div', { className: 'dshw-label' }, t('cardSize')),
                  h('div', { className: 'dshw-input-row' },
                    h('input', { id: 'dshw-card-w', className: 'dshw-input', type: 'number', min: 120, max: 400, value: effective.cardWidth, 'aria-label': t('cardWidth'), onChange: (event) => { const n = Number(event.target.value); if (event.target.value !== '' && Number.isFinite(n)) toggle('cardWidth', Math.min(400, Math.max(120, n))) } }),
                    h('span', { className: 'dshw-section-sub' }, '×'),
                    h('input', { id: 'dshw-card-h', className: 'dshw-input', type: 'number', min: 80, max: 420, value: effective.cardHeight, 'aria-label': t('cardHeight'), onChange: (event) => { const n = Number(event.target.value); if (event.target.value !== '' && Number.isFinite(n)) toggle('cardHeight', Math.min(420, Math.max(80, n))) } })),
                  h('p', { className: 'dshw-section-sub' }, format(t('cardSizeHint'), { w: effective.cardWidth, h: effective.cardHeight })))),
              effective.provider === 'seniverse'
                ? h('div', { className: 'dshw-card' },
                    h('div', { className: 'dshw-field' },
                      h('label', { className: 'dshw-label', htmlFor: 'dshw-sv-version' }, t('seniverseVersion')),
                      h('select', { id: 'dshw-sv-version', className: 'dshw-input', value: effective.seniverseApiVersion, onChange: (event) => toggle('seniverseApiVersion', event.target.value) },
                        h('option', { value: 'v3' }, 'v3'), h('option', { value: 'v4' }, 'v4'))),
                    h(SecretField, { ...secretProps('seniversePublicKey'), label: t('seniversePublicKey'), required: true, t }),
                    h(SecretField, { ...secretProps('seniversePrivateKey'), label: t('seniversePrivateKey'), required: effective.seniverseApiVersion === 'v4', note: t('requiredWhen'), t }))
                : null,
              effective.provider === 'amap'
                ? h('div', { className: 'dshw-card' },
                    h(SecretField, { ...secretProps('amapKey'), label: t('amapKey'), required: true, t }),
                    h('div', { className: 'dshw-field' },
                      h('label', { className: 'dshw-check' },
                        h('input', { type: 'checkbox', checked: effective.amapSignatureEnabled, onChange: (event) => toggle('amapSignatureEnabled', event.target.checked) }),
                        t('amapSignature'))),
                    h(SecretField, { ...secretProps('amapPrivateKey'), label: t('amapPrivateKey'), required: effective.amapSignatureEnabled, note: t('requiredWhenSignature'), t }))
                : null,
              effective.provider === 'openweather'
                ? h('div', { className: 'dshw-card' }, h(SecretField, { ...secretProps('openweatherKey'), label: t('openweatherKey'), required: true, t }))
                : null,
              h('div', { className: 'dshw-actions' },
                h('button', { type: 'button', className: 'dshw-btn dshw-btn-primary', disabled: busy || !form || !modified || missing.length > 0, onClick: () => { void save() } }, busy ? t('saving') : t('save')),
                h('button', { type: 'button', className: 'dshw-btn', disabled: busy || !modified, onClick: () => { setDraftRaw(null); setMessage(null) } }, t('discard')),
                message ? h('span', { className: message.kind === 'error' ? 'dshw-status dshw-status-error' : 'dshw-status', role: 'status' }, message.text) : null,
                missing.length ? h('span', { className: 'dshw-status dshw-status-error' }, format(t('missingKeys'), { fields: missingLabel(missing, t) })) : null)))
    }

    // ---------------------------------------------------------------------------
    // Plugin entry
    // ---------------------------------------------------------------------------
    return {
      inject: ['slots', 'locale', 'configForms', 'layout'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-weather: dictionaries')
        const store = createWeatherStore()
        const lang = () => String(ctx.locale.snapshot?.active ?? 'zh').split('-')[0]
        const openDashboard = () => { try { ctx.layout.selectPanel(PANEL_ID) } catch { /* panel not registered yet */ } }

        // Periodic refresh keeps the preview current without a Host push channel.
        ctx.effect(() => {
          let timer = null
          const minutesOf = () => Math.min(60, Math.max(1, Number(store.getSnapshot().status?.refreshMinutes) || 15))
          const schedule = () => {
            if (timer) clearInterval(timer)
            timer = setInterval(() => { void store.refresh() }, minutesOf() * 60_000)
          }
          const unsubscribe = store.subscribe(() => {
            const minutes = minutesOf()
            if (store.minutes === minutes) return
            store.minutes = minutes
            schedule()
          })
          schedule()
          void store.refresh()
          return () => { if (timer) clearInterval(timer); unsubscribe() }
        }, 'dsh-weather: polling')

        // 天气看板：从左下角卡片以锚点弹窗打开；左侧导航行打开同一看板的主面板。
        // `ui` is a tiny external store shared by the preview (renders the dialog) and the panel.
        const ui = createUiStore()
        const openFromCard = (event) => {
          const rect = event?.currentTarget?.getBoundingClientRect?.()
          const origin = rect ? `${Math.round(rect.left + rect.width / 2)}px ${Math.round(rect.top + rect.height / 2)}px` : '12% 92%'
          ui.openDialog(origin)
        }
        // "天气配置" lives in Settings and on the Plugins page's bundle row. The settings shell
        // exposes no client-callable opener, so deep-link to the bundle page, where the same
        // settings.section renders (documented in ui-settings: the Plugins page shows a bundle's section).
        const openSettings = () => {
          ui.closeDialog()
          const navigation = ctx.get('pluginNavigation')
          if (navigation?.openBundle) navigation.openBundle(PACKAGE)
          else { try { ctx.layout.selectPanel('plugins') } catch { /* plugin manager absent */ } }
        }
        const uiProps = () => ({ unit: ui.getSnapshot().unit, setUnit: ui.setUnit, city: ui.getSnapshot().city, setCity: ui.setCity, openSettings })
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ store, lang: lang(), ...uiProps() }),
        }, WeatherPanel))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('panel'),
        }, ({ size }) => h(WeatherIcon, { kind: 'sunny', size })))
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-weather-preview',
          order: 10,
          locale: NS,
          inject: () => ({ store, lang: lang(), openDashboard: openFromCard, ui, ...uiProps() }),
        }, WeatherPreview))

        // 天气配置页：仅三家服务商。
        const registerSettings = () => ctx.slots.register({
          name: 'settings.section',
          id: SECTION_ID,
          order: 120,
          label: () => t('settingsNav'),
          locale: NS,
          inject: () => ({ store, entryId: ENTRY_ID, configForms: ctx.configForms }),
        }, WeatherSettings)
        ctx.slots.inject('settings.section', registerSettings)
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: SECTION_ID,
          order: 120,
          label: () => t('settingsNav'),
        }, ({ size }) => h(WeatherIcon, { kind: 'sunny', size })))
      },
    }
  },
})
