/**
 * 多家天气 API 的适配层：按服务商分派，返回统一数据结构。
 *
 * 统一结构（所有字段均为普通 JSON）：
 * {
 *   provider, locationName, observedAt, fetchedAt,
 *   current: { temperature, feelsLike, text, code, humidity, windDirection, windScale, windSpeed },
 *   hourly: [{ time, temperature, text, code }],
 *   daily:  [{ date, textDay, textNight, high, low, windDirection, windScale }],
 *   attribution
 * }
 */
import { createAmapAdapter, kindOfAmapText } from './amap.js'
import { createOpenWeatherAdapter, kindOfOwmId } from './openweather.js'
import { fetchSeniverse, kindOfSenverseCode } from './seniverse.js'
import { WeatherAdapterError, normalizeLang } from './util.js'

/** 平台名（不含「数据来源：」前缀，前缀由界面按语言补）。 */
export const ATTRIBUTION = Object.freeze({
  seniverse: '心知天气',
  amap: '高德开放平台',
  openweather: 'OpenWeather',
})

export const ATTRIBUTION_EN = Object.freeze({
  seniverse: 'Seniverse',
  amap: 'Amap',
  openweather: 'OpenWeather',
})

const CANONICAL_KINDS = new Set(['sunny', 'clear', 'cloudy', 'overcast', 'rain', 'snow', 'thunder', 'fog'])

const amap = createAmapAdapter()
const openweather = createOpenWeatherAdapter()

/** 把统一结构里的天气代码/文字映射为图标类别。 */
export function kindOf(provider, code, text) {
  if (typeof code === 'string' && CANONICAL_KINDS.has(code)) return code
  switch (provider) {
    case 'seniverse': return code !== '' && code !== undefined && code !== null ? kindOfSenverseCode(code) : kindOfAmapText(text)
    case 'openweather': return code !== '' && code !== undefined && code !== null && Number(code) > 0 ? kindOfOwmId(Number(code)) : kindOfAmapText(text)
    case 'amap': return kindOfAmapText(text)
    default: return 'cloudy'
  }
}

/** 按服务商调用对应接口并返回统一结构；失败抛 WeatherAdapterError。 */
export async function fetchWeather(settings) {
  const lang = normalizeLang(settings.lang)
  const location = settings.location?.trim() || '北京'
  const keys = settings.keys ?? {}
  let data
  try {
    switch (settings.provider) {
      case 'seniverse':
        data = await fetchSeniverse({
          keys: { publicKey: keys.seniversePublicKey, privateKey: keys.seniversePrivateKey },
          location,
          apiVersion: settings.seniverseApiVersion,
          lang,
        })
        break
      case 'amap':
        data = await amap.fetch({
          keys: { key: keys.amapKey, privateKey: keys.amapPrivateKey },
          location,
          signatureEnabled: settings.amapSignatureEnabled === true,
          lang,
        })
        break
      case 'openweather':
        data = await openweather.fetch({
          keys: { key: keys.openweatherKey },
          location,
          lang,
        })
        break
      default: {
        const message = lang === 'en' ? `Unsupported provider: ${settings.provider}` : `不支持的服务商：${settings.provider}`
        throw new WeatherAdapterError(settings.provider, message, {
          code: 'UNSUPPORTED_PROVIDER',
          params: { provider: settings.provider },
        })
      }
    }
  } catch (error) {
    if (error instanceof WeatherAdapterError) throw error
    if (error?.name === 'TimeoutError') {
      const message = lang === 'en' ? `${settings.provider} request timed out` : `${settings.provider} 请求失败：请求超时`
      throw new WeatherAdapterError(settings.provider, message, {
        code: 'TIMEOUT',
        params: { provider: settings.provider },
      })
    }
    const detail = error?.message ?? String(error)
    const message = lang === 'en' ? `${settings.provider} request failed: ${detail}` : `${settings.provider} 请求失败：${detail}`
    throw new WeatherAdapterError(settings.provider, message, {
      code: 'REQUEST_FAILED',
      params: { provider: settings.provider, detail },
    })
  }
  const attributionTable = lang === 'en' ? ATTRIBUTION_EN : ATTRIBUTION
  return {
    provider: settings.provider,
    locationName: data.locationName || location,
    observedAt: data.observedAt,
    fetchedAt: new Date().toISOString(),
    current: data.current,
    hourly: data.hourly ?? [],
    daily: data.daily ?? [],
    attribution: attributionTable[settings.provider] ?? '',
  }
}
