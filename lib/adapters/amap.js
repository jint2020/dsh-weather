/**
 * 高德天气适配器。
 *
 * 天气接口只接受 adcode，所以先用地理编码接口把城市名换成 adcode（带缓存）。
 * 若用户在高德控制台开启了「数字签名」，请求需追加 `sig=MD5(排序后的参数串 + 私钥)`。
 */
import { createHash } from 'node:crypto'
import { WeatherAdapterError, getJson, normalizeLang, num } from './util.js'

const BASE = 'https://restapi.amap.com'

/** 高德常见天气现象中英词典（仅在英文界面下使用，未命中保留原文）。 */
const AMAP_WEATHER_EN = Object.freeze({
  晴: 'Clear',
  少云: 'Mostly clear',
  晴间多云: 'Partly cloudy',
  多云: 'Cloudy',
  阴: 'Overcast',
  有风: 'Windy',
  平静: 'Calm',
  微风: 'Light breeze',
  和风: 'Moderate breeze',
  清风: 'Fresh breeze',
  '强风/劲风': 'Strong breeze',
  疾风: 'Near gale',
  大风: 'Gale',
  烈风: 'Strong gale',
  风暴: 'Storm',
  狂爆风: 'Violent storm',
  飓风: 'Hurricane',
  热带风暴: 'Tropical storm',
  霾: 'Haze',
  中度霾: 'Moderate haze',
  重度霾: 'Heavy haze',
  严重霾: 'Severe haze',
  阵雨: 'Showers',
  雷阵雨: 'Thunderstorms',
  雷阵雨并伴有冰雹: 'Thunderstorms with hail',
  小雨: 'Light rain',
  中雨: 'Moderate rain',
  大雨: 'Heavy rain',
  暴雨: 'Rainstorm',
  大暴雨: 'Heavy rainstorm',
  特大暴雨: 'Extreme rainstorm',
  强阵雨: 'Heavy showers',
  强雷阵雨: 'Severe thunderstorms',
  极端降雨: 'Extreme rain',
  '毛毛雨/细雨': 'Drizzle',
  雨: 'Rain',
  '小雨-中雨': 'Light to moderate rain',
  '中雨-大雨': 'Moderate to heavy rain',
  '大雨-暴雨': 'Heavy rain to storm',
  '暴雨-大暴雨': 'Storm to heavy storm',
  '大暴雨-特大暴雨': 'Severe rainstorm',
  雨雪天气: 'Rain and snow',
  雨夹雪: 'Sleet',
  阵雨夹雪: 'Sleet showers',
  冻雨: 'Freezing rain',
  雪: 'Snow',
  阵雪: 'Snow showers',
  小雪: 'Light snow',
  中雪: 'Moderate snow',
  大雪: 'Heavy snow',
  暴雪: 'Blizzard',
  '小雪-中雪': 'Light to moderate snow',
  '中雪-大雪': 'Moderate to heavy snow',
  '大雪-暴雪': 'Heavy snow to blizzard',
  浮尘: 'Floating dust',
  扬沙: 'Blowing sand',
  沙尘暴: 'Sandstorm',
  强沙尘暴: 'Severe sandstorm',
  龙卷风: 'Tornado',
  雾: 'Fog',
  浓雾: 'Dense fog',
  强浓雾: 'Heavy fog',
  轻雾: 'Mist',
  大雾: 'Thick fog',
  特强浓雾: 'Extreme fog',
  热: 'Hot',
  冷: 'Cold',
  未知: 'Unknown',
})

const AMAP_WIND_EN = Object.freeze({
  东: 'East wind',
  西: 'West wind',
  南: 'South wind',
  北: 'North wind',
  东北: 'NE wind',
  东南: 'SE wind',
  西北: 'NW wind',
  西南: 'SW wind',
  旋转: 'Variable wind',
  无风向: 'Calm',
})

export function translateAmapWeather(text, lang) {
  if (lang !== 'en' || !text) return text ?? ''
  const trimmed = String(text).trim()
  return AMAP_WEATHER_EN[trimmed] ?? trimmed
}

export function translateAmapWind(dir, lang) {
  if (lang !== 'en' || !dir) return dir
  const trimmed = String(dir).trim()
  if (AMAP_WIND_EN[trimmed]) return AMAP_WIND_EN[trimmed]
  const stem = trimmed.replace(/风$/, '')
  return AMAP_WIND_EN[stem] ?? trimmed
}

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

/** 高德风力写法多样（`5`、`1-3`、`≤3`），取其中的上限数值作为风力等级。 */
export function amapWindScale(raw) {
  if (raw === undefined || raw === null) return undefined
  const text = String(raw)
  if (/^\d+$/.test(text.trim())) return Number(text)
  const bounds = text.match(/\d+/g)
  return bounds ? Number(bounds[bounds.length - 1]) : undefined
}

/** 高德数字签名：参数按 key 字典序拼接为 k1=v1&k2=v2…，末尾直接接私钥后取 MD5。 */
export function amapSignature(params, privateKey) {
  const text = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&') + privateKey
  return createHash('md5').update(text, 'utf8').digest('hex')
}

function buildQuery(params, privateKey) {
  const all = privateKey ? { ...params, sig: amapSignature(params, privateKey) } : params
  return new URLSearchParams(all).toString()
}

/**
 * 若已勾选数字签名且填了私钥，首包直接带 sig 发送；
 * 未勾选时先发未签名请求，若控制台实际开启了数字签名（INVALID_USER_SIGNATURE），
 * 有私钥则自动带私钥重试一次，无私钥则提示用户开启并填写私钥。
 */
async function amapGet(path, params, privateKey, signatureEnabled, lang) {
  if (signatureEnabled && privateKey) {
    return getJson('amap', `${BASE}${path}?${buildQuery(params, privateKey)}`, lang)
  }
  let body = await getJson('amap', `${BASE}${path}?${buildQuery(params, undefined)}`, lang)
  if (body?.info === 'INVALID_USER_SIGNATURE' && privateKey) {
    body = await getJson('amap', `${BASE}${path}?${buildQuery(params, privateKey)}`, lang)
  } else if (body?.info === 'INVALID_USER_SIGNATURE' && privateKey === undefined) {
    const message = lang === 'en'
      ? 'Amap key has digital signature enabled; enable "Digital signature" and enter the private key in Weather settings'
      : '高德 Key 已开启数字签名，请在「天气配置」中开启「数字签名」并填写私钥'
    throw new WeatherAdapterError('amap', message, { code: 'AMAP_SIGNATURE_REQUIRED' })
  }
  return body
}

export function createAmapAdapter() {
  const adcodeCache = new Map()

  async function resolveAdcode(city, key, privateKey, signatureEnabled, lang) {
    if (/^\d{6}$/.test(city)) return { adcode: city, name: city }
    const cached = adcodeCache.get(city)
    if (cached) return cached
    const body = await amapGet('/v3/geocode/geo', { key, address: city }, privateKey, signatureEnabled, lang)
    if (String(body.status) !== '1' || !body.geocodes?.length) {
      const message = lang === 'en'
        ? `Amap could not find city "${city}"`
        : `高德无法识别城市「${city}」`
      throw new WeatherAdapterError('amap', message, {
        code: 'LOCATION_NOT_FOUND',
        params: { provider: 'amap', location: city },
      })
    }
    const hit = body.geocodes[0]
    const resolved = { adcode: String(hit.adcode), name: hit.formatted_address ?? city }
    adcodeCache.set(city, resolved)
    return resolved
  }

  return {
    async fetch({ keys, location, signatureEnabled = false, lang }) {
      const locale = normalizeLang(lang)
      const key = keys.key
      const privateKey = keys.privateKey || undefined
      const { adcode, name } = await resolveAdcode(location, key, privateKey, signatureEnabled, locale)
      const [base, all] = await Promise.all([
        amapGet('/v3/weather/weatherInfo', { key, city: adcode, extensions: 'base' }, privateKey, signatureEnabled, locale),
        amapGet('/v3/weather/weatherInfo', { key, city: adcode, extensions: 'all' }, privateKey, signatureEnabled, locale),
      ])
      if (String(base.status) !== '1' || !base.lives?.length) {
        const detail = base.info ?? 'unknown'
        const message = locale === 'en' ? `Amap weather API failed: ${detail}` : `高德天气接口失败：${detail}`
        throw new WeatherAdapterError('amap', message, {
          code: 'PROVIDER_ERROR',
          params: { provider: 'amap', detail },
        })
      }
      const live = base.lives[0]
      const casts = String(all.status) === '1' ? (all.forecasts?.[0]?.casts ?? []) : []
      const liveText = live.weather ?? ''
      return {
        locationName: live.city ?? name,
        observedAt: live.reporttime ?? null,
        current: {
          temperature: num(live.temperature),
          text: translateAmapWeather(liveText, locale),
          code: kindOfAmapText(liveText),
          humidity: num(live.humidity),
          windDirection: translateAmapWind(live.winddirection, locale),
          windScale: amapWindScale(live.windpower),
        },
        hourly: [],
        daily: casts.map((entry) => {
          const dayRaw = entry.dayweather ?? ''
          const nightRaw = entry.nightweather ?? ''
          return {
            date: entry.date ?? '',
            code: kindOfAmapText(dayRaw || nightRaw),
            textDay: translateAmapWeather(dayRaw, locale),
            textNight: translateAmapWeather(nightRaw, locale),
            high: num(entry.daytemp),
            low: num(entry.nighttemp),
            windDirection: translateAmapWind(entry.daywind, locale),
            windScale: amapWindScale(entry.daypower),
          }
        }),
      }
    },
  }
}
