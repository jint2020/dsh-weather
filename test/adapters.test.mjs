/**
 * 适配层与密钥规则的离线测试：全部 HTTP 调用由 mock fetch 提供，CI 无需真实密钥或网络。
 * 运行：node --test test/
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchWeather } from '../lib/adapters/index.js'
import { amapWindScale, amapSignature } from '../lib/adapters/amap.js'
import { validateKeys } from '../lib/providers.js'

const calls = []
const respond = (map) => async (url) => {
  calls.push(String(url))
  for (const [needle, body] of map) if (String(url).includes(needle)) return { ok: true, status: 200, text: async () => JSON.stringify(body) }
  return { ok: false, status: 403, text: async () => '{"status_error":"no permission"}' }
}

test('adapters and key rules', async (t) => {
  // Seniverse v3 (free tier: hourly 403 → optional)
  globalThis.fetch = respond([
    ['now.json', { results: [{ location: { name: '杭州' }, now: { text: '多云', code: '4', temperature: '14', humidity: '76', wind_direction: '西北', wind_scale: '2' }, last_update: '2026-12-14T10:00:00+08:00' }] }],
    ['daily.json', { results: [{ daily: [{ date: '2026-12-14', text_day: '多云', text_night: '晴', high: '17', low: '9' }] }] }],
  ])
  let w = await fetchWeather({ provider: 'seniverse', location: '杭州', seniverseApiVersion: 'v3', keys: { seniversePublicKey: 'PUB', seniversePrivateKey: 'PRIV' } })
  assert.equal(w.current.temperature, 14); assert.equal(w.daily.length, 1); assert.equal(w.hourly.length, 0); assert.equal(w.locationName, '杭州')
  assert.ok(calls[0].includes('key=PRIV'))
  // v3 without private key → public key as key
  calls.length = 0
  await fetchWeather({ provider: 'seniverse', location: '杭州', seniverseApiVersion: 'v3', keys: { seniversePublicKey: 'PUB' } })
  assert.ok(calls[0].includes('key=PUB'))
  // v4 requires private key (rule) and calls /v4
  calls.length = 0
  globalThis.fetch = respond([['/v4?', { results: [{ location: { name: '杭州' }, weather_now: [{ temperature: '3', text: '晴', code: '0', time_updated: 'x' }], weather_hourly: [{ time: '11:00', temperature: '4', text: '晴', code: '0' }], weather_daily: [{ date: '2026-12-14', high: '8', low: '-1', text_day: '晴' }] }] }]])
  w = await fetchWeather({ provider: 'seniverse', location: '30.27:120.15', seniverseApiVersion: 'v4', keys: { seniversePublicKey: 'PUB', seniversePrivateKey: 'PRIV' } })
  assert.ok(calls[0].includes('/v4?') && calls[0].includes('key=PRIV')); assert.equal(w.hourly.length, 1); assert.equal(w.current.temperature, 3)

  // Amap with signature
  calls.length = 0
  globalThis.fetch = respond([
    ['geocode/geo', { status: '1', geocodes: [{ adcode: '330100', formatted_address: '浙江省杭州市' }] }],
    ['extensions=base', { status: '1', lives: [{ city: '杭州市', weather: '小雨', temperature: '12', humidity: '88', winddirection: '北风', windpower: '≤3', reporttime: '2026-12-14 10:00:00' }] }],
    ['extensions=all', { status: '1', forecasts: [{ casts: [{ date: '2026-12-14', dayweather: '小雨', nightweather: '阴', daytemp: '14', nighttemp: '7', daywind: '北风', daypower: '≤3' }] }] }],
  ])
  w = await fetchWeather({ provider: 'amap', location: '杭州', amapSignatureEnabled: true, keys: { amapKey: 'K', amapPrivateKey: 'S' } })
  assert.equal(w.current.text, '小雨'); assert.equal(w.daily.length, 1)
  const expected = amapSignature({ key: 'K', address: '北京' }, 'S')
  assert.ok(!calls[0].includes('sig='), calls[0])
  // console signature enabled: first unsigned call gets INVALID_USER_SIGNATURE, retry carries sig
  calls.length = 0
  let attempts = 0
  globalThis.fetch = async (url) => { calls.push(String(url)); if (String(url).includes('geocode')) { if (attempts++ === 0) return { ok: true, status: 200, text: async () => JSON.stringify({ status: '0', info: 'INVALID_USER_SIGNATURE' }) }; const u = new URL(String(url)); assert.equal(u.searchParams.get('sig'), amapSignature({ key: 'K', address: '北京' }, 'S')); return { ok: true, status: 200, text: async () => JSON.stringify({ status: '1', geocodes: [{ adcode: '330100', formatted_address: '北京市' }] }) } } return { ok: true, status: 200, text: async () => JSON.stringify(String(url).includes('base') ? { status: '1', lives: [{ city: '杭州市', weather: '晴', temperature: '12' }] } : { status: '1', forecasts: [{ casts: [] }] }) } }
  w = await fetchWeather({ provider: 'amap', location: '北京', amapSignatureEnabled: false, keys: { amapKey: 'K', amapPrivateKey: 'S' } })
  assert.equal(w.current.text, '晴'); assert.ok(calls.filter(c => c.includes('sig=')).length >= 1)

  // OpenWeather
  calls.length = 0
  globalThis.fetch = respond([
    ['geo/1.0/direct', [{ lat: 30.27, lon: 120.15, name: 'Hangzhou', local_names: { zh: '杭州' } }]],
    ['data/2.5/weather', { timezone: 28800, dt: 1800000000, main: { temp: 11.4, feels_like: 10.2, humidity: 70 }, weather: [{ id: 500, description: '小雨' }], wind: { deg: 350, speed: 3.6 } }],
    ['data/2.5/forecast', { list: Array.from({ length: 8 }, (_, i) => ({ dt: 1800000000 + i * 3 * 3600, main: { temp: 10 + i }, weather: [{ id: 500, description: '小雨' }] })) }],
  ])
  w = await fetchWeather({ provider: 'openweather', location: '杭州', keys: { openweatherKey: 'OW' } })
  assert.equal(w.locationName, '杭州'); assert.equal(w.hourly.length, 8); assert.ok(w.daily.length >= 1); assert.equal(w.current.windDirection, '北风'); assert.equal(w.current.windScale, 3)
  assert.ok(calls[1].includes('units=metric') && calls[1].includes('lang=zh_cn'))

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

  console.log('ALL TESTS PASSED')
})
