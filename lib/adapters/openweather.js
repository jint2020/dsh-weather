/**
 * OpenWeather 适配器：Geocoding 直查城市 → Current Weather (2.5) + 5 day / 3 hour Forecast (2.5)。
 * 两者都在免费额度内；逐日预报由 3 小时预报按当地日期聚合而来。
 */
import { WeatherAdapterError, getJson, num } from './util.js'

const BASE = 'https://api.openweathermap.org'

/** OpenWeather 天气 id → 统一天气类别。 */
export function kindOfOwmId(id) {
  if (id >= 200 && id < 300) return 'thunder'
  if (id >= 300 && id < 600) return 'rain'
  if (id >= 600 && id < 700) return 'snow'
  if (id >= 700 && id < 800) return 'fog'
  if (id === 800) return 'sunny'
  if (id === 801) return 'cloudy'
  if (id === 802) return 'cloudy'
  return 'overcast'
}

export function createOpenWeatherAdapter() {
  const geoCache = new Map()

  async function resolve(location, key) {
    const cached = geoCache.get(location)
    if (cached) return cached
    const body = await getJson('openweather', `${BASE}/geo/1.0/direct?${new URLSearchParams({ q: location, limit: 1, appid: key })}`)
    const hit = body?.[0]
    if (!hit || typeof hit.lat !== 'number') {
      throw new WeatherAdapterError('openweather', `OpenWeather 无法识别城市「${location}」`)
    }
    const resolved = { lat: hit.lat, lon: hit.lon, name: hit.local_names?.zh ?? hit.name ?? location }
    geoCache.set(location, resolved)
    return resolved
  }

  return {
    async fetch({ keys, location }) {
      const key = keys.key
      const { lat, lon, name } = await resolve(location, key)
      const common = { lat, lon, appid: key, units: 'metric', lang: 'zh_cn' }
      const [current, forecast] = await Promise.all([
        getJson('openweather', `${BASE}/data/2.5/weather?${new URLSearchParams(common)}`),
        getJson('openweather', `${BASE}/data/2.5/forecast?${new URLSearchParams({ ...common, cnt: 40 })}`),
      ])
      const timezoneOffset = current.timezone ?? 0
      const localDate = (unix) => new Date((unix + timezoneOffset) * 1000).toISOString().slice(0, 10)
      const byDate = new Map()
      for (const entry of forecast.list ?? []) {
        const date = localDate(entry.dt)
        const day = byDate.get(date) ?? { date, high: -Infinity, low: Infinity, textDay: '', textNight: '', dayId: 0 }
        const temp = entry.main?.temp
        if (typeof temp === 'number') {
          day.high = Math.max(day.high, temp)
          day.low = Math.min(day.low, temp)
        }
        const hour = new Date((entry.dt + timezoneOffset) * 1000).getUTCHours()
        if (hour >= 12 && hour < 18 && !day.textDay) { day.textDay = entry.weather?.[0]?.description ?? ''; day.dayId = entry.weather?.[0]?.id ?? 0 }
        if (hour >= 0 && hour < 6 && !day.textNight) day.textNight = entry.weather?.[0]?.description ?? ''
        byDate.set(date, day)
      }
      return {
        locationName: name,
        observedAt: new Date((current.dt ?? 0) * 1000).toISOString(),
        current: {
          temperature: num(current.main?.temp),
          feelsLike: num(current.main?.feels_like),
          text: current.weather?.[0]?.description ?? '',
          code: String(current.weather?.[0]?.id ?? ''),
          humidity: num(current.main?.humidity),
          windDirection: windDirectionOf(current.wind?.deg),
          windScale: beaufortOf(current.wind?.speed),
          windSpeed: num(current.wind?.speed),
        },
        hourly: (forecast.list ?? []).slice(0, 8).map((entry) => ({
          time: `${String(new Date((entry.dt + timezoneOffset) * 1000).getUTCHours()).padStart(2, '0')}:00`,
          temperature: num(entry.main?.temp),
          text: entry.weather?.[0]?.description ?? '',
          code: String(entry.weather?.[0]?.id ?? ''),
        })),
        daily: [...byDate.values()].slice(0, 5).map((day) => ({
          date: day.date,
          textDay: day.textDay,
          textNight: day.textNight,
          high: Number.isFinite(day.high) ? day.high : undefined,
          low: Number.isFinite(day.low) ? day.low : undefined,
        })),
      }
    },
  }
}

const DIRECTIONS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
function windDirectionOf(deg) {
  return typeof deg === 'number' ? `${DIRECTIONS[Math.round(deg / 45) % 8]}风` : undefined
}
function beaufortOf(speed) {
  if (typeof speed !== 'number') return undefined
  const bounds = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]
  return bounds.filter((bound) => speed >= bound).length
}
