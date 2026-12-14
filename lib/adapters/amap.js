/**
 * 高德天气适配器。
 *
 * 天气接口只接受 adcode，所以先用地理编码接口把城市名换成 adcode（带缓存）。
 * 若用户在高德控制台开启了「数字签名」，请求需追加 `sig=MD5(排序后的参数串 + 私钥)`。
 */
import { createHash } from 'node:crypto'
import { WeatherAdapterError, getJson, num } from './util.js'

const BASE = 'https://restapi.amap.com'

/** 高德天气文字 → 统一天气类别。 */
export function kindOfAmapText(text) {
  if (!text) return 'cloudy'
  if (/雪/.test(text)) return 'snow'
  if (/雷/.test(text)) return 'thunder'
  if (/雨/.test(text)) return 'rain'
  if (/雾|霾|尘|沙/.test(text)) return 'fog'
  if (/阴/.test(text)) return 'overcast'
  if (/云/.test(text)) return 'cloudy'
  return 'sunny'
}

/** 高德数字签名：参数按 key 字典序拼接为 k1=v1&k2=v2…，末尾直接接私钥后取 MD5。 */
/** 高德风力写法多样（`5`、`1-3`、`≤3`），取其中的上限数值作为风力等级。 */
export function amapWindScale(raw) {
  if (raw === undefined || raw === null) return undefined
  const text = String(raw)
  if (/^\d+$/.test(text.trim())) return Number(text)
  const bounds = text.match(/\d+/g)
  return bounds ? Number(bounds[bounds.length - 1]) : undefined
}

export function amapSignature(params, privateKey) {
  const text = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&') + privateKey
  return createHash('md5').update(text, 'utf8').digest('hex')
}

function buildQuery(params, privateKey) {
  const all = privateKey ? { ...params, sig: amapSignature(params, privateKey) } : params
  return new URLSearchParams(all).toString()
}

/** 带「签名自动补判」的请求：控制台开启了数字签名而用户未勾选时，返回 INVALID_USER_SIGNATURE，则带私钥重试一次。 */
async function amapGet(path, params, privateKey) {
  let body = await getJson('amap', `${BASE}${path}?${buildQuery(params, undefined)}`)
  if (body?.info === 'INVALID_USER_SIGNATURE' && privateKey) {
    body = await getJson('amap', `${BASE}${path}?${buildQuery(params, privateKey)}`)
  } else if (body?.info === 'INVALID_USER_SIGNATURE' && privateKey === undefined) {
    throw new WeatherAdapterError('amap', '高德 Key 已开启数字签名，请在「天气配置」中开启「数字签名」并填写私钥')
  }
  return body
}

export function createAmapAdapter() {
  const adcodeCache = new Map()

  async function resolveAdcode(city, key, privateKey) {
    if (/^\d{6}$/.test(city)) return { adcode: city, name: city }
    const cached = adcodeCache.get(city)
    if (cached) return cached
    const body = await amapGet('/v3/geocode/geo', { key, address: city }, privateKey)
    if (String(body.status) !== '1' || !body.geocodes?.length) {
      throw new WeatherAdapterError('amap', `高德无法识别城市「${city}」`)
    }
    const hit = body.geocodes[0]
    const resolved = { adcode: String(hit.adcode), name: hit.formatted_address ?? city }
    adcodeCache.set(city, resolved)
    return resolved
  }

  return {
    async fetch({ keys, location }) {
      const key = keys.key
      const privateKey = keys.privateKey || undefined
      const { adcode, name } = await resolveAdcode(location, key, privateKey)
      const [base, all] = await Promise.all([
        amapGet('/v3/weather/weatherInfo', { key, city: adcode, extensions: 'base' }, privateKey),
        amapGet('/v3/weather/weatherInfo', { key, city: adcode, extensions: 'all' }, privateKey),
      ])
      if (String(base.status) !== '1' || !base.lives?.length) {
        throw new WeatherAdapterError('amap', `高德天气接口失败：${base.info ?? 'unknown'}`)
      }
      const live = base.lives[0]
      const casts = String(all.status) === '1' ? (all.forecasts?.[0]?.casts ?? []) : []
      return {
        locationName: live.city ?? name,
        observedAt: live.reporttime ?? null,
        current: {
          temperature: num(live.temperature),
          text: live.weather ?? '',
          code: '',
          humidity: num(live.humidity),
          windDirection: live.winddirection,
          windScale: amapWindScale(live.windpower),
        },
        hourly: [],
        daily: casts.map((entry) => ({
          date: entry.date ?? '',
          textDay: entry.dayweather ?? '',
          textNight: entry.nightweather ?? '',
          high: num(entry.daytemp),
          low: num(entry.nighttemp),
          windDirection: entry.daywind,
          windScale: amapWindScale(entry.daypower),
        })),
      }
    },
  }
}
