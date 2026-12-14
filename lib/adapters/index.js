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
import { amapWindScale, createAmapAdapter, kindOfAmapText } from './amap.js'
import { createOpenWeatherAdapter, kindOfOwmId } from './openweather.js'
import { fetchSeniverse, kindOfSenverseCode } from './seniverse.js'
import { WeatherAdapterError } from './util.js'

/** 平台名（不含「数据来源：」前缀，前缀由界面按语言补）。 */
export const ATTRIBUTION = Object.freeze({
  seniverse: '心知天气',
  amap: '高德开放平台',
  openweather: 'OpenWeather',
})

const amap = createAmapAdapter()
const openweather = createOpenWeatherAdapter()

/** 把统一结构里的天气代码/文字映射为图标类别。 */
export function kindOf(provider, code, text) {
  switch (provider) {
    case 'seniverse': return kindOfSenverseCode(code)
    case 'openweather': return kindOfOwmId(Number(code))
    case 'amap': return kindOfAmapText(text)
    default: return 'cloudy'
  }
}

/** 按服务商调用对应接口并返回统一结构；失败抛 WeatherAdapterError。 */
export async function fetchWeather(settings) {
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
        })
        break
      case 'amap':
        data = await amap.fetch({ keys: { key: keys.amapKey, privateKey: keys.amapPrivateKey }, location })
        break
      case 'openweather':
        data = await openweather.fetch({ keys: { key: keys.openweatherKey }, location })
        break
      default:
        throw new WeatherAdapterError(settings.provider, `不支持的服务商：${settings.provider}`)
    }
  } catch (error) {
    if (error instanceof WeatherAdapterError) throw error
    const message = error?.name === 'TimeoutError' ? '请求超时' : (error?.message ?? String(error))
    throw new WeatherAdapterError(settings.provider, `${settings.provider} 请求失败：${message}`)
  }
  return {
    provider: settings.provider,
    locationName: data.locationName || location,
    observedAt: data.observedAt,
    fetchedAt: new Date().toISOString(),
    current: data.current,
    hourly: data.hourly ?? [],
    daily: data.daily ?? [],
    attribution: ATTRIBUTION[settings.provider] ?? '',
  }
}
