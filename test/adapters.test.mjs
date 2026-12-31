/**
 * 适配层与密钥规则的离线测试：全部 HTTP 调用由 mock fetch 提供，CI 无需真实密钥或网络。
 * 运行：node --test test/
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchWeather, kindOf } from '../lib/adapters/index.js'
import { amapWindScale, amapSignature, translateAmapWeather, translateAmapWind } from '../lib/adapters/amap.js'
import { validateKeys } from '../lib/providers.js'

const calls = []
const respond = (map) => async (url) => {
  calls.push(String(url))
  for (const [needle, body] of map) if (String(url).includes(needle)) return { ok: true, status: 200, text: async () => JSON.stringify(body) }
  return { ok: false, status: 403, text: async () => '{"status_error":"no permission"}' }
}

test('adapters and key rules', async () => {
  // Seniverse v3 (free tier: hourly 403 → optional; daily includes code_day)
  calls.length = 0
  globalThis.fetch = respond([
    ['now.json', { results: [{ location: { name: '杭州' }, now: { text: '多云', code: '4', temperature: '14', humidity: '76', wind_direction: '西北', wind_scale: '2', wind_speed: '12' }, last_update: '2026-12-14T10:00:00+08:00' }] }],
    ['daily.json', { results: [{ daily: [{ date: '2026-12-14', code_day: '14', text_day: '中雨', text_night: '晴', high: '17', low: '9' }] }] }],
  ])
  let w = await fetchWeather({ provider: 'seniverse', location: '杭州', seniverseApiVersion: 'v3', keys: { seniversePublicKey: 'PUB', seniversePrivateKey: 'PRIV' } })
  assert.equal(w.current.temperature, 14)
  assert.equal(w.current.windSpeed, 12)
  assert.equal(w.daily.length, 1)
  assert.equal(w.daily[0].code, '14')
  assert.equal(w.hourly.length, 0)
  assert.equal(w.locationName, '杭州')
  assert.equal(w.attribution, '心知天气')
  assert.ok(calls[0].includes('key=PRIV') && calls[0].includes('language=zh-Hans'))

  // Seniverse v3 in English without private key → public key + language=en
  calls.length = 0
  w = await fetchWeather({ provider: 'seniverse', location: 'Hangzhou', seniverseApiVersion: 'v3', lang: 'en', keys: { seniversePublicKey: 'PUB' } })
  assert.ok(calls[0].includes('key=PUB') && calls[0].includes('language=en'))
  assert.equal(w.attribution, 'Seniverse')

  // v4 requires private key (rule) and calls /v4
  calls.length = 0
  globalThis.fetch = respond([['/v4?', { results: [{ location: { name: '杭州' }, weather_now: [{ temperature: '3', text: '晴', code: '0', time_updated: 'x' }], weather_hourly: [{ time: '11:00', temperature: '4', text: '晴', code: '0' }], weather_daily: [{ date: '2026-12-14', code_day: '0', high: '8', low: '-1', text_day: '晴' }] }] }]])
  w = await fetchWeather({ provider: 'seniverse', location: '30.27:120.15', seniverseApiVersion: 'v4', keys: { seniversePublicKey: 'PUB', seniversePrivateKey: 'PRIV' } })
  assert.ok(calls[0].includes('/v4?') && calls[0].includes('key=PRIV'))
  assert.equal(w.hourly.length, 1)
  assert.equal(w.daily[0].code, '0')
  assert.equal(w.current.temperature, 3)

  // Amap with amapSignatureEnabled=true signs immediately on the first request (no wasted unsigned round-trip)
  calls.length = 0
  globalThis.fetch = respond([
    ['geocode/geo', { status: '1', geocodes: [{ adcode: '330100', formatted_address: '浙江省杭州市' }] }],
    ['extensions=base', { status: '1', lives: [{ city: '杭州市', weather: '小雨', temperature: '12', humidity: '88', winddirection: '北风', windpower: '≤3', reporttime: '2026-12-14 10:00:00' }] }],
    ['extensions=all', { status: '1', forecasts: [{ casts: [{ date: '2026-12-14', dayweather: '小雨', nightweather: '阴', daytemp: '14', nighttemp: '7', daywind: '北风', daypower: '≤3' }] }] }],
  ])
  w = await fetchWeather({ provider: 'amap', location: '杭州', amapSignatureEnabled: true, keys: { amapKey: 'K', amapPrivateKey: 'S' } })
  assert.equal(w.current.text, '小雨')
  assert.equal(w.current.code, 'rain')
  assert.equal(w.daily.length, 1)
  assert.equal(w.daily[0].code, 'rain')
  assert.equal(calls.length, 3, 'signed mode should not send extra unsigned probe calls')
  assert.ok(calls.every((url) => url.includes('sig=')), 'every call must carry sig when amapSignatureEnabled=true')
  assert.equal(new URL(calls[0]).searchParams.get('sig'), amapSignature({ key: 'K', address: '杭州' }, 'S'))

  // Amap in English mode translates common weather & wind labels while preserving canonical icon codes
  calls.length = 0
  w = await fetchWeather({ provider: 'amap', location: '杭州', amapSignatureEnabled: true, lang: 'en', keys: { amapKey: 'K', amapPrivateKey: 'S' } })
  assert.equal(w.current.text, 'Light rain')
  assert.equal(w.current.code, 'rain')
  assert.equal(w.current.windDirection, 'North wind')
  assert.equal(w.daily[0].textDay, 'Light rain')
  assert.equal(w.daily[0].textNight, 'Overcast')
  assert.equal(w.daily[0].code, 'rain')
  assert.equal(w.attribution, 'Amap')
  assert.equal(translateAmapWeather('雷阵雨', 'en'), 'Thunderstorms')
  assert.equal(translateAmapWind('西北', 'en'), 'NW wind')

  // Amap console signature enabled while checkbox unchecked: first unsigned call gets INVALID_USER_SIGNATURE, retry carries sig
  calls.length = 0
  let attempts = 0
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    if (String(url).includes('geocode')) {
      if (attempts++ === 0) return { ok: true, status: 200, text: async () => JSON.stringify({ status: '0', info: 'INVALID_USER_SIGNATURE' }) }
      const u = new URL(String(url))
      assert.equal(u.searchParams.get('sig'), amapSignature({ key: 'K', address: '北京' }, 'S'))
      return { ok: true, status: 200, text: async () => JSON.stringify({ status: '1', geocodes: [{ adcode: '110000', formatted_address: '北京市' }] }) }
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(String(url).includes('base') ? { status: '1', lives: [{ city: '北京市', weather: '晴', temperature: '12' }] } : { status: '1', forecasts: [{ casts: [] }] }) }
  }
  w = await fetchWeather({ provider: 'amap', location: '北京', amapSignatureEnabled: false, keys: { amapKey: 'K', amapPrivateKey: 'S' } })
  assert.equal(w.current.text, '晴')
  assert.ok(!calls[0].includes('sig='), 'first call is unsigned when amapSignatureEnabled=false')
  assert.ok(calls.filter((c) => c.includes('sig=')).length >= 1)

  // Amap signature required without private key emits structured AMAP_SIGNATURE_REQUIRED
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ status: '0', info: 'INVALID_USER_SIGNATURE' }) })
  await assert.rejects(
    () => fetchWeather({ provider: 'amap', location: '深圳', amapSignatureEnabled: false, lang: 'en', keys: { amapKey: 'K' } }),
    (err) => err.code === 'AMAP_SIGNATURE_REQUIRED' && err.provider === 'amap',
  )

  // OpenWeather: converts wind.speed m/s -> km/h, populates daily code, and supports bilingual lang
  calls.length = 0
  globalThis.fetch = respond([
    ['geo/1.0/direct', [{ lat: 30.27, lon: 120.15, name: 'Hangzhou', local_names: { zh: '杭州', en: 'Hangzhou' } }]],
    ['data/2.5/weather', { timezone: 28800, dt: 1800000000, main: { temp: 11.4, feels_like: 10.2, humidity: 70 }, weather: [{ id: 500, description: '小雨' }], wind: { deg: 350, speed: 3.6 } }],
    ['data/2.5/forecast', { list: Array.from({ length: 8 }, (_, i) => ({ dt: 1800000000 + i * 3 * 3600, main: { temp: 10 + i }, weather: [{ id: 500, description: '小雨' }] })) }],
  ])
  w = await fetchWeather({ provider: 'openweather', location: '杭州', keys: { openweatherKey: 'OW' } })
  assert.equal(w.locationName, '杭州')
  assert.equal(w.hourly.length, 8)
  assert.ok(w.daily.length >= 1)
  assert.equal(w.daily[0].code, '500')
  assert.equal(w.current.windDirection, '北风')
  assert.equal(w.current.windScale, 3)
  assert.equal(w.current.windSpeed, 13) // 3.6 m/s * 3.6 = 12.96 -> 13.0 km/h
  assert.ok(calls[1].includes('units=metric') && calls[1].includes('lang=zh_cn'))

  calls.length = 0
  w = await fetchWeather({ provider: 'openweather', location: '杭州', lang: 'en', keys: { openweatherKey: 'OW' } })
  assert.equal(w.locationName, 'Hangzhou')
  assert.equal(w.current.windDirection, 'North wind')
  assert.equal(w.attribution, 'OpenWeather')
  assert.ok(calls.some((c) => c.includes('lang=en')))

  // kindOf handles canonical kinds & empty-code fallbacks
  assert.equal(kindOf('amap', 'rain', 'Light rain'), 'rain')
  assert.equal(kindOf('openweather', '', '小雨'), 'rain')
  assert.equal(amapWindScale('≤3'), 3)
  assert.equal(amapWindScale('4-5'), 5)

  // Key rules
  const base = { provider: 'seniverse', seniverseApiVersion: 'v3', keys: { seniversePublicKey: 'P' } }
  assert.equal(validateKeys(base).ok, true)
  assert.equal(validateKeys({ ...base, seniverseApiVersion: 'v4' }).ok, false)
  assert.equal(validateKeys({ ...base, seniverseApiVersion: 'v4', keys: { seniversePublicKey: 'P', seniversePrivateKey: 'S' } }).ok, true)
  assert.equal(validateKeys({ provider: 'amap', amapSignatureEnabled: false, keys: { amapKey: 'K' } }).ok, true)
  assert.equal(validateKeys({ provider: 'amap', amapSignatureEnabled: true, keys: { amapKey: 'K' } }).ok, false)
  assert.equal(validateKeys({ provider: 'amap', amapSignatureEnabled: true, keys: { amapKey: 'K', amapPrivateKey: 'S' } }).ok, true)
  assert.equal(validateKeys({ provider: 'openweather', keys: {} }).ok, false)
  assert.equal(validateKeys({ provider: 'qweather', keys: {} }).ok, false)
})
