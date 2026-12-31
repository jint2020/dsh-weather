/**
 * 天气服务：读取当前配置 → 校验密钥 → 调用适配层，并按城市+语言+配置做多槽内存缓存。
 * 配置（包括密钥）在每次调用时重新读取，所以用户在配置页保存后立即生效。
 */
import { fetchWeather } from './adapters/index.js'
import { WeatherAdapterError, normalizeLang } from './adapters/util.js'
import { keyPresence, validateKeys } from './providers.js'

const MAX_CACHE_ENTRIES = 64

/** Split a comma-separated city list; empty entries are dropped and order is kept. */
export function parseCities(raw) {
  if (typeof raw !== 'string') return []
  const seen = new Set()
  const cities = []
  for (const part of raw.split(/[,，]/)) {
    const name = part.trim()
    if (name === '' || seen.has(name)) continue
    seen.add(name)
    cities.push(name)
  }
  return cities
}

/** 把 volatile 配置整理成适配层需要的普通对象。 */
export function resolveSettings(config) {
  const read = (field) => config[field]?.get?.()
  const text = (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined)
  const rawLocation = read('location')
  const cities = parseCities(rawLocation ?? '杭州')
  return {
    provider: read('provider') ?? 'seniverse',
    // The first city is the default the preview and API call use.
    location: cities[0] ?? '',
    cities,
    appearance: read('appearance') ?? 'auto',
    cardWidth: read('cardWidth') ?? 216,
    cardHeight: read('cardHeight') ?? 184,
    refreshMinutes: read('refreshMinutes') ?? 15,
    seniverseApiVersion: read('seniverseApiVersion') ?? 'v3',
    amapSignatureEnabled: read('amapSignatureEnabled') === true,
    keys: {
      seniversePublicKey: text(read('seniversePublicKey')),
      seniversePrivateKey: text(read('seniversePrivateKey')),
      amapKey: text(read('amapKey')),
      amapPrivateKey: text(read('amapPrivateKey')),
      openweatherKey: text(read('openweatherKey')),
    },
  }
}

export function createWeatherService(readSettings, { fetcher = fetchWeather, maxEntries = MAX_CACHE_ENTRIES, now = () => Date.now() } = {}) {
  const cache = new Map() // key -> { expiresAt, data }
  const inflight = new Map() // key -> Promise

  const cacheKeyOf = (settings, lang) => JSON.stringify([
    settings.provider,
    settings.location,
    lang,
    settings.keys,
    settings.seniverseApiVersion,
    settings.amapSignatureEnabled,
  ])

  function putCache(key, data, expiresAt) {
    if (cache.has(key)) cache.delete(key)
    const currentTime = now()
    for (const [entryKey, entry] of cache) {
      if (entry.expiresAt <= currentTime) cache.delete(entryKey)
    }
    cache.set(key, { expiresAt, data })
    while (cache.size > maxEntries) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }
  }

  /** 配置快照（不含密钥值）+ 校验结果，供配置页和界面显示。 */
  function status() {
    const settings = readSettings()
    const validation = validateKeys(settings)
    if (typeof settings.location !== 'string' || settings.location.trim() === '') validation.missing.push('location')
    validation.ok = validation.missing.length === 0
    return {
      provider: settings.provider,
      location: settings.location,
      cities: settings.cities ?? (settings.location ? [settings.location] : []),
      appearance: settings.appearance ?? 'auto',
      cardWidth: settings.cardWidth,
      cardHeight: settings.cardHeight,
      seniverseApiVersion: settings.seniverseApiVersion,
      amapSignatureEnabled: settings.amapSignatureEnabled === true,
      refreshMinutes: settings.refreshMinutes,
      configured: keyPresence(settings),
      ready: validation.ok,
      missing: validation.missing,
    }
  }

  async function weather({ force = false, location, lang } = {}) {
    const locale = normalizeLang(lang)
    let settings = readSettings()
    // A dashboard city tab may query another city without changing the saved configuration.
    if (location) settings = { ...settings, location: location.trim() }
    const validation = validateKeys(settings)
    if (!validation.ok) {
      const message = locale === 'en'
        ? `Incomplete API keys (${validation.missing.join(', ')}); configure them in Settings → Weather.`
        : `密钥未配置完整（${validation.missing.join(', ')}），请到「设置 → 天气配置」填写。`
      throw new WeatherAdapterError(settings.provider, message, {
        code: 'MISSING_KEYS',
        params: { missing: validation.missing },
      })
    }
    if (!settings.location?.trim()) {
      const message = locale === 'en'
        ? 'No city configured; set one in Settings → Weather.'
        : '尚未设置城市，请到「设置 → 天气配置」填写。'
      throw new WeatherAdapterError(settings.provider, message, { code: 'MISSING_LOCATION' })
    }
    const key = cacheKeyOf(settings, locale)
    const ttl = Math.max(1, Number(settings.refreshMinutes) || 15) * 60_000
    const currentTime = now()
    if (!force) {
      const hit = cache.get(key)
      if (hit && hit.expiresAt > currentTime) {
        // Touch entry for LRU order.
        cache.delete(key)
        cache.set(key, hit)
        return hit.data
      }
      if (hit) cache.delete(key)
    }
    const pending = inflight.get(key)
    if (pending) return pending
    const promise = Promise.resolve().then(() => fetcher({ ...settings, lang: locale })).then((data) => {
      putCache(key, data, now() + ttl)
      return data
    }).finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key)
    })
    inflight.set(key, promise)
    return promise
  }

  return { status, weather }
}

function writeJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(payload)
}

export function errorBody(error) {
  return {
    ok: false,
    error: {
      provider: error.provider ?? null,
      code: error.code ?? null,
      ...(error.params !== undefined ? { params: error.params } : {}),
      message: error.message ?? String(error),
    },
  }
}

/** 构造 `/dsh-weather/api/*` 路由处理函数（与 DSH WebServer 解耦以便单测）。 */
export function createApiHandler(service, { getEntryId = () => 'dsh-weather', logger } = {}) {
  return async (req, res) => {
    const { pathname, searchParams } = new URL(req.url ?? '/', 'http://dsh.internal')
    const route = pathname.slice('/dsh-weather/api'.length).replace(/^\//, '')
    if (req.method !== 'GET') { writeJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'method not allowed' } }); return }
    try {
      if (route === 'status') {
        writeJson(res, 200, { ok: true, status: { ...service.status(), entryId: getEntryId() } })
        return
      }
      if (route === 'weather') {
        const location = searchParams.get('location')?.trim() || undefined
        const lang = searchParams.get('lang')?.trim() || undefined
        const data = await service.weather({ force: searchParams.get('refresh') === '1', location, lang })
        writeJson(res, 200, { ok: true, weather: data })
        return
      }
      writeJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: 'not found' } })
    } catch (error) {
      if (error instanceof WeatherAdapterError) { writeJson(res, 200, errorBody(error)); return }
      logger?.warn?.(error)
      writeJson(res, 500, { ok: false, error: { code: 'INTERNAL_ERROR', message: 'internal error' } })
    }
  }
}
