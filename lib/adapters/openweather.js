/**
 * OpenWeather 适配器：Geocoding 直查城市 → Current Weather (2.5) + 5 day / 3 hour Forecast (2.5)。
 * 两者都在免费额度内；逐日预报由 3 小时预报按当地日期聚合而来。
 */
import { WeatherAdapterError, getJson, normalizeLang, num } from './util.js'

const BASE = 'https://api.openweathermap.org'

/** OpenWeather 天气 id → 统一天气类别。 */
export function kindOfOwmId(id) {
  if (id >= 200 && id < 300) return 'thunder'
  if (id >= 300 && id < 600) return 'rain'
  if (id >= 600 && id < 700) return 'snow'
  if (id >= 700 && id < 800) return 'fog'
  if (id === 800) return 'sunny'
  if (id === 801 || id === 802) return 'cloudy'
  return 'overcast'
}

export function createOpenWeatherAdapter() {
  const geoCache = new Map()

  async function resolve(location, key, lang) {
    let cached = geoCache.get(location)
    if (!cached) {
      const body = await getJson('openweather', `${BASE}/geo/1.0/direct?${new URLSearchParams({ q: location, limit: 1, appid: key })}`, lang)
      const hit = body?.[0]
      if (!hit || typeof hit.lat !== 'number') {
        const message = lang === 'en'
          ? `OpenWeather could not find city "${location}"`
          : `OpenWeather 无法识别城市「${location}」`
        throw new WeatherAdapterError('openweather', message, {
          code: 'LOCATION_NOT_FOUND',
          params: { provider: 'openweather', location },
        })
      }
      cached = {
        lat: hit.lat,
        lon: hit.lon,
        nameZh: hit.local_names?.zh ?? hit.name ?? location,
        nameEn: hit.local_names?.en ?? hit.name ?? location,
      }
      geoCache.set(location, cached)
    }
    return {
      lat: cached.lat,
      lon: cached.lon,
      name: lang === 'en' ? cached.nameEn : cached.nameZh,
    }
  }

  return {
    async fetch({ keys, location, lang }) {
      const locale = normalizeLang(lang)
      const key = keys.key
      const { lat, lon, name } = await resolve(location, key, locale)
      const common = { lat, lon, appid: key, units: 'metric', lang: locale === 'en' ? 'en' : 'zh_cn' }
      const [current, forecast] = await Promise.all([
        getJson('openweather', `${BASE}/data/2.5/weather?${new URLSearchParams(common)}`, locale),
        getJson('openweather', `${BASE}/data/2.5/forecast?${new URLSearchParams({ ...common, cnt: 40 })}`, locale),
      ])
      const timezoneOffset = current.timezone ?? 0
      const localDate = (unix) => new Date((unix + timezoneOffset) * 1000).toISOString().slice(0, 10)
      const byDate = new Map()
      for (const entry of forecast.list ?? []) {
        const date = localDate(entry.dt)
        const day = byDate.get(date) ?? {
          date,
          high: -Infinity,
          low: Infinity,
          textDay: '',
          textNight: '',
          dayId: 0,
          fallbackText: '',
          fallbackId: 0,
        }
        const temp = entry.main?.temp
        if (typeof temp === 'number') {
          day.high = Math.max(day.high, temp)
          day.low = Math.min(day.low, temp)
        }
        const desc = entry.weather?.[0]?.description ?? ''
        const id = entry.weather?.[0]?.id ?? 0
        if (!day.fallbackText && desc) day.fallbackText = desc
        if (!day.fallbackId && id) day.fallbackId = id
        const hour = new Date((entry.dt + timezoneOffset) * 1000).getUTCHours()
        if (hour >= 12 && hour < 18 && !day.textDay) { day.textDay = desc; day.dayId = id }
        if (hour >= 0 && hour < 6 && !day.textNight) day.textNight = desc
        byDate.set(date, day)
      }
      const windMs = num(current.wind?.speed)
      return {
        locationName: name,
        observedAt: new Date((current.dt ?? 0) * 1000).toISOString(),
        current: {
          temperature: num(current.main?.temp),
          feelsLike: num(current.main?.feels_like),
          text: current.weather?.[0]?.description ?? '',
          code: String(current.weather?.[0]?.id ?? ''),
          humidity: num(current.main?.humidity),
          windDirection: windDirectionOf(current.wind?.deg, locale),
          windScale: beaufortOf(windMs),
          // OpenWeather `units=metric` returns m/s; normalize to km/h to match other providers.
          windSpeed: windMs !== undefined ? Math.round(windMs * 3.6 * 10) / 10 : undefined,
        },
        hourly: (forecast.list ?? []).slice(0, 8).map((entry) => ({
          time: `${String(new Date((entry.dt + timezoneOffset) * 1000).getUTCHours()).padStart(2, '0')}:00`,
          temperature: num(entry.main?.temp),
          text: entry.weather?.[0]?.description ?? '',
          code: String(entry.weather?.[0]?.id ?? ''),
        })),
        daily: [...byDate.values()].slice(0, 5).map((day) => {
          const codeId = day.dayId || day.fallbackId
          return {
            date: day.date,
            code: codeId ? String(codeId) : '',
            textDay: day.textDay || day.fallbackText,
            textNight: day.textNight,
            high: Number.isFinite(day.high) ? day.high : undefined,
            low: Number.isFinite(day.low) ? day.low : undefined,
          }
        }),
      }
    },
  }
}

const DIRECTIONS_ZH = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
const DIRECTIONS_EN = ['North wind', 'NE wind', 'East wind', 'SE wind', 'South wind', 'SW wind', 'West wind', 'NW wind']
function windDirectionOf(deg, lang = 'zh') {
  if (typeof deg !== 'number') return undefined
  const index = Math.round(((deg % 360) + 360) % 360 / 45) % 8
  return lang === 'en' ? DIRECTIONS_EN[index] : `${DIRECTIONS_ZH[index]}风`
}
function beaufortOf(speed) {
  if (typeof speed !== 'number') return undefined
  const bounds = [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]
  return bounds.filter((bound) => speed >= bound).length
}
