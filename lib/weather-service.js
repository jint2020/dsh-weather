/**
 * 天气服务：读取当前配置 → 校验密钥 → 调用适配层，并做内存缓存。
 * 配置（包括密钥）在每次调用时重新读取，所以用户在配置页保存后立即生效。
 */
import { fetchWeather } from './adapters/index.js'
import { WeatherAdapterError } from './adapters/util.js'
import { keyPresence, validateKeys } from './providers.js'

export function createWeatherService(readSettings) {
  let cache = null // { key, expiresAt, data }
  let inflight = null

  const cacheKeyOf = (settings) => JSON.stringify([settings.provider, settings.location, settings.keys, settings.seniverseApiVersion, settings.amapSignatureEnabled])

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

  async function weather({ force = false, location } = {}) {
    let settings = readSettings()
    // A dashboard city tab may query another city without changing the saved configuration.
    if (location) settings = { ...settings, location }
    const validation = validateKeys(settings)
    if (!validation.ok) {
      throw new WeatherAdapterError(settings.provider, `密钥未配置完整（${validation.missing.join(', ')}），请到「设置 → 天气配置」填写。`)
    }
    if (!settings.location?.trim()) {
      throw new WeatherAdapterError(settings.provider, '尚未设置城市，请到「设置 → 天气配置」填写。')
    }
    const key = cacheKeyOf(settings)
    const ttl = Math.max(1, Number(settings.refreshMinutes) || 15) * 60_000
    if (!force && cache && cache.key === key && cache.expiresAt > Date.now()) return cache.data
    if (inflight && inflight.key === key) return inflight.promise
    const entry = { key, promise: null }
    entry.promise = fetchWeather(settings).then((data) => {
      cache = { key, expiresAt: Date.now() + ttl, data }
      return data
    }).finally(() => { if (inflight === entry) inflight = null })
    inflight = entry
    return entry.promise
  }

  return { status, weather }
}
