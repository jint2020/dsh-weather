/**
 * 天气服务与路由单测：覆盖多城市/多语言 LRU 缓存、并发去重、配置解析与结构化错误码。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApiHandler, createWeatherService, parseCities, resolveSettings } from '../lib/weather-service.js'
import { WeatherAdapterError } from '../lib/adapters/util.js'

const box = (value) => ({ get: () => value })

test('parseCities and resolveSettings handle bilingual separators, deduplication, and empty location', () => {
  assert.deepEqual(parseCities('杭州, 上海，北京, 杭州,  '), ['杭州', '上海', '北京'])
  assert.deepEqual(parseCities(''), [])
  assert.deepEqual(parseCities(null), [])

  const defaults = resolveSettings({})
  assert.equal(defaults.provider, 'seniverse')
  assert.equal(defaults.location, '杭州')
  assert.deepEqual(defaults.cities, ['杭州'])

  const cleared = resolveSettings({ location: box('   '), openweatherKey: box('  OW  ') })
  assert.equal(cleared.location, '')
  assert.deepEqual(cleared.cities, [])
  assert.equal(cleared.keys.openweatherKey, 'OW')
})

test('weather service caches independently per city and language, deduplicates inflight, and evicts LRU', async () => {
  let clock = 1_000_000
  const calls = []
  let releasePending
  const settings = {
    provider: 'openweather',
    location: '杭州',
    cities: ['杭州', '上海', '北京'],
    refreshMinutes: 15,
    seniverseApiVersion: 'v3',
    amapSignatureEnabled: false,
    keys: { openweatherKey: 'OW' },
  }
  const service = createWeatherService(() => settings, {
    maxEntries: 2,
    now: () => clock,
    fetcher: async (s) => {
      calls.push(`${s.location}:${s.lang}`)
      if (s.location === 'SLOW') {
        await new Promise((resolve) => { releasePending = resolve })
      }
      return { provider: s.provider, locationName: s.location, lang: s.lang, seq: calls.length }
    },
  })

  // Multi-city cache: querying 杭州 -> 上海 -> 杭州 reuses 杭州's slot
  const hz1 = await service.weather({ location: '杭州', lang: 'zh' })
  const sh1 = await service.weather({ location: '上海', lang: 'zh' })
  const hz2 = await service.weather({ location: '杭州', lang: 'zh' })
  assert.equal(hz1.seq, 1)
  assert.equal(sh1.seq, 2)
  assert.equal(hz2.seq, 1, 'second city must not evict first city')
  assert.deepEqual(calls, ['杭州:zh', '上海:zh'])

  // LRU eviction (maxEntries = 2): 杭州 was touched most recently, so querying 杭州:en evicts 上海:zh
  const hzEn = await service.weather({ location: '杭州', lang: 'en' })
  assert.equal(hzEn.seq, 3)
  const hzStillCached = await service.weather({ location: '杭州', lang: 'zh' })
  assert.equal(hzStillCached.seq, 1, 'recently accessed 杭州:zh stays cached')
  const shRefetched = await service.weather({ location: '上海', lang: 'zh' })
  assert.equal(shRefetched.seq, 4, 'least-recently-used 上海:zh was evicted')

  // force=true bypasses cache
  const shForced = await service.weather({ location: '上海', lang: 'zh', force: true })
  assert.equal(shForced.seq, 5)

  // TTL expiration
  clock += 16 * 60_000
  const shExpired = await service.weather({ location: '上海', lang: 'zh' })
  assert.equal(shExpired.seq, 6)

  // Per-key inflight dedupe: two concurrent calls for SLOW share one fetch, while 上海 runs independently
  const p1 = service.weather({ location: 'SLOW', lang: 'zh' })
  const p2 = service.weather({ location: 'SLOW', lang: 'zh' })
  const pOther = await service.weather({ location: '上海', lang: 'zh' })
  assert.equal(pOther.seq, 6)
  releasePending()
  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.seq, r2.seq)
  assert.equal(calls.filter((c) => c === 'SLOW:zh').length, 1)
})

test('weather service and API handler return structured error codes and forward query params', async () => {
  const settings = {
    provider: 'openweather',
    location: '杭州',
    cities: ['杭州', '上海'],
    refreshMinutes: 15,
    keys: {},
  }
  const captured = []
  const service = createWeatherService(() => settings, {
    fetcher: async (s) => {
      captured.push({ location: s.location, lang: s.lang })
      if (s.location === 'BOOM') throw new WeatherAdapterError('openweather', 'timeout', { code: 'TIMEOUT', params: { provider: 'openweather' } })
      return { provider: s.provider, locationName: s.location }
    },
  })

  await assert.rejects(
    () => service.weather({ lang: 'en' }),
    (err) => err.code === 'MISSING_KEYS' && err.params?.missing?.includes('openweatherKey'),
  )

  const handler = createApiHandler(service, { getEntryId: () => 'custom-entry' })
  const invoke = async (method, url) => {
    let statusCode = 0
    let body = ''
    await handler(
      { method, url },
      {
        writeHead(code) { statusCode = code },
        end(text) { body = text },
      },
    )
    return { statusCode, json: JSON.parse(body) }
  }

  // status includes entryId and missing fields
  const st = await invoke('GET', '/dsh-weather/api/status')
  assert.equal(st.statusCode, 200)
  assert.equal(st.json.status.entryId, 'custom-entry')
  assert.equal(st.json.status.ready, false)

  // weather with missing keys returns structured error payload
  const errRes = await invoke('GET', '/dsh-weather/api/weather?lang=en')
  assert.equal(errRes.statusCode, 200)
  assert.equal(errRes.json.ok, false)
  assert.equal(errRes.json.error.code, 'MISSING_KEYS')

  // configured: forwards location, lang, refresh
  settings.keys.openweatherKey = 'OW'
  const okRes = await invoke('GET', '/dsh-weather/api/weather?location=%E4%B8%8A%E6%B5%B7&lang=en&refresh=1')
  assert.equal(okRes.statusCode, 200)
  assert.equal(okRes.json.ok, true)
  assert.deepEqual(captured, [{ location: '上海', lang: 'en' }])

  // adapter error preserves code & params
  const boomRes = await invoke('GET', '/dsh-weather/api/weather?location=BOOM&lang=en')
  assert.equal(boomRes.statusCode, 200)
  assert.equal(boomRes.json.error.code, 'TIMEOUT')
  assert.deepEqual(boomRes.json.error.params, { provider: 'openweather' })

  // method / not found checks
  assert.equal((await invoke('POST', '/dsh-weather/api/weather')).statusCode, 405)
  assert.equal((await invoke('GET', '/dsh-weather/api/unknown')).statusCode, 404)
})
