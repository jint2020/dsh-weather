/**
 * 心知天气适配器。
 *
 * - v3：`/v3/weather/{now,daily,hourly}.json`，鉴权用 `key=<私钥>`；若用户只填了
 *   公钥（按需求 v3 不强制私钥），则以公钥作为 key 尝试。
 * - v4：`/v4?fields=weather_now,weather_hourly,weather_daily&locations=...`，
 *   私钥必填（`key=<私钥>`）。v4 目前只保证经纬度地点，城市名会原样透传。
 */
import { WeatherAdapterError, normalizeLang, num } from './util.js'

const BASE = 'https://api.seniverse.com'

/** 心知天气现象代码 → 统一天气类别。 */
const CODE_KIND = {
  0: 'sunny', 1: 'clear', 2: 'sunny', 3: 'sunny', 4: 'cloudy', 5: 'cloudy', 6: 'cloudy', 7: 'cloudy',
  8: 'cloudy', 9: 'overcast', 10: 'overcast', 11: 'fog', 12: 'fog', 13: 'rain', 14: 'rain',
  15: 'rain', 16: 'rain', 17: 'rain', 18: 'rain', 19: 'snow', 20: 'snow', 21: 'snow', 22: 'snow',
  23: 'snow', 24: 'snow', 25: 'rain', 26: 'rain', 27: 'rain', 28: 'rain', 29: 'thunder', 30: 'thunder',
  31: 'thunder', 32: 'thunder', 33: 'rain', 34: 'rain', 35: 'rain', 36: 'rain', 37: 'rain',
  38: 'rain', 99: 'rain',
}

export function kindOfSenverseCode(code) {
  return CODE_KIND[Number(code)] ?? 'cloudy'
}

async function getJson(url, lang) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  const text = await response.text()
  let body
  try { body = JSON.parse(text) } catch { body = undefined }
  if (!response.ok || body === undefined) {
    const detail = body && typeof body === 'object'
      ? (body.status_error ?? body.status ?? body.error ?? '')
      : text.slice(0, 120)
    const message = lang === 'en'
      ? `Seniverse API returned HTTP ${response.status}${detail ? `: ${detail}` : ''}`
      : `心知天气接口返回 ${response.status}${detail ? `：${detail}` : ''}`
    throw new WeatherAdapterError('seniverse', message, {
      code: 'HTTP_ERROR',
      params: { provider: 'seniverse', status: response.status, ...(detail ? { detail } : {}) },
    })
  }
  return body
}

/** v3：可选接口失败时返回 undefined（免费账号没有逐小时权限）。 */
async function optional(getter) {
  try { return await getter() } catch { return undefined }
}

function normalizeV3(now, daily, hourly, lang) {
  const result = now?.results?.[0]
  if (!result?.now) {
    throw new WeatherAdapterError(
      'seniverse',
      lang === 'en' ? 'Seniverse returned no current weather data' : '心知天气未返回实况数据',
      { code: 'NO_LIVE_DATA', params: { provider: 'seniverse' } },
    )
  }
  const day = daily?.results?.[0]?.daily ?? []
  const hours = hourly?.results?.[0]?.hourly ?? []
  return {
    locationName: result.location?.name ?? '',
    observedAt: result.last_update ?? null,
    current: {
      temperature: num(result.now.temperature),
      feelsLike: num(result.now.feels_like),
      text: result.now.text ?? '',
      code: String(result.now.code ?? ''),
      humidity: num(result.now.humidity),
      windDirection: result.now.wind_direction,
      windScale: num(result.now.wind_scale),
      windSpeed: num(result.now.wind_speed),
    },
    hourly: hours.map((entry) => ({
      time: entry.time ?? '',
      temperature: num(entry.temperature),
      text: entry.text ?? '',
      code: String(entry.code ?? ''),
    })),
    daily: day.map((entry) => ({
      date: entry.date ?? '',
      code: String(entry.code_day ?? entry.code ?? ''),
      textDay: entry.text_day ?? '',
      textNight: entry.text_night ?? '',
      high: num(entry.high),
      low: num(entry.low),
      windDirection: entry.wind_direction,
      windScale: num(entry.wind_scale),
    })),
  }
}

function normalizeV4(body, lang) {
  const result = body?.results?.[0] ?? {}
  const now = (result.weather_now ?? [])[0]
  if (!now) {
    throw new WeatherAdapterError(
      'seniverse',
      lang === 'en' ? 'Seniverse v4 returned no current weather data' : '心知天气 v4 未返回实况数据',
      { code: 'NO_LIVE_DATA', params: { provider: 'seniverse' } },
    )
  }
  const pick = (entry) => ({
    time: entry.time ?? entry.datetime ?? '',
    temperature: num(entry.temperature),
    text: entry.text ?? '',
    code: String(entry.code ?? ''),
  })
  return {
    locationName: result.location?.name ?? now.location?.name ?? '',
    observedAt: now.time_updated ?? result.last_update ?? null,
    current: {
      temperature: num(now.temperature),
      feelsLike: num(now.feels_like),
      text: now.text ?? '',
      code: String(now.code ?? ''),
      humidity: num(now.humidity),
      windDirection: now.wind_direction,
      windScale: num(now.wind_scale),
      windSpeed: num(now.wind_speed),
    },
    hourly: (result.weather_hourly ?? []).map(pick),
    daily: (result.weather_daily ?? []).map((entry) => ({
      date: entry.date ?? '',
      code: String(entry.code_day ?? entry.code ?? ''),
      textDay: entry.text_day ?? '',
      textNight: entry.text_night ?? '',
      high: num(entry.high),
      low: num(entry.low),
      windDirection: entry.wind_direction,
      windScale: num(entry.wind_scale),
    })),
  }
}

/**
 * @param {object} settings 已解析配置
 * @param {{ publicKey: string, privateKey?: string }} keys
 * @param {string} location
 * @param {string} apiVersion 'v3' | 'v4'
 * @param {string} [lang] 'zh' | 'en'
 */
export async function fetchSeniverse({ keys, location, apiVersion, lang }) {
  const locale = normalizeLang(lang)
  const language = locale === 'en' ? 'en' : 'zh-Hans'
  const query = (params) => new URLSearchParams(params).toString()
  if (apiVersion === 'v4') {
    const params = {
      fields: 'weather_now,weather_hourly,weather_daily',
      locations: location,
      key: keys.privateKey,
      ...(locale === 'en' ? { language } : {}),
    }
    const url = `${BASE}/v4?${query(params)}`
    return normalizeV4(await getJson(url, locale), locale)
  }
  // v3：私钥是官方 `key=` 鉴权所需的值；若未填，则按需求以公钥作为 key 尝试。
  const key = keys.privateKey?.trim() ? keys.privateKey.trim() : keys.publicKey
  const common = { key, location, language, unit: 'c' }
  const [now, daily, hourly] = await Promise.all([
    getJson(`${BASE}/v3/weather/now.json?${query(common)}`, locale),
    optional(() => getJson(`${BASE}/v3/weather/daily.json?${query({ ...common, start: 0, days: 5 })}`, locale)),
    optional(() => getJson(`${BASE}/v3/weather/hourly.json?${query({ ...common, start: 0, hours: 12 })}`, locale)),
  ])
  return normalizeV3(now, daily, hourly, locale)
}
