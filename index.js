/**
 * @jint2020/dsh-weather — Host half.
 *
 * - 声明 Config（三家服务商的 API Key、城市、接口版本等），供「设置 → 天气配置」编辑。
 * - 在 WebServer 上注册 `/dsh-weather/api/*` 路由，供 Client 半读取状态和天气。
 * - 向模型暴露 `weather_now` 工具，与界面共用同一套适配层。
 */
import { createWeatherService } from './lib/weather-service.js'
import { PRESET_KEYS } from './lib/presets.js'
import { PROVIDER_IDS } from './lib/providers.js'
import { WeatherAdapterError } from './lib/adapters/util.js'
import { interop, loadBundled } from './lib/runtime.js'

// schemastery ships with DSH and is self-contained, so resolve the running copy
// instead of duplicating it: a locally installed bundle is never npm-installed
// (see lib/runtime.js). The `defineTool` helper from dsh-tools is not used — that
// package cannot be loaded from a profile copy (its own deps are not installed
// there), and it only normalizes the descriptor. The descriptor below is written
// in the shape `ctx.tools.register` consumes directly.
const z = interop(loadBundled('@deepseek-ai/schemastery'))

export const name = 'dsh-weather'

/** 没有WebServer（例如纯 CLI 组合）时保持静默。 */
export const inject = ['webServer']

export const Config = z.object({
  provider: z.union(PROVIDER_IDS).default('seniverse').description('天气数据服务商').volatile(),
  location: z.string().default('杭州')
    .description('城市列表，用逗号分隔；第一个为默认城市，如 杭州,上海,北京').volatile(),
  refreshMinutes: z.number().step(1).min(1).max(180).default(15).description('自动刷新间隔（分钟）').volatile(),
  appearance: z.union(['auto', 'light', 'dark']).default('auto')
    .description('外观：auto 跟随系统 / light 白天 / dark 夜间').volatile(),
  cardWidth: z.number().step(1).min(120).max(400).default(216).description('左下角卡片宽度（px）').volatile(),
  cardHeight: z.number().step(1).min(80).max(420).default(184).description('左下角卡片高度（px）').volatile(),
  seniversePublicKey: z.string().role('secret').default(PRESET_KEYS.seniverse.publicKey)
    .description('心知天气公钥（必填）').volatile(),
  seniversePrivateKey: z.string().role('secret').default(PRESET_KEYS.seniverse.privateKey)
    .description('心知天气私钥（仅 v4 接口必填）').volatile(),
  seniverseApiVersion: z.union(['v3', 'v4']).default('v3').description('心知天气接口版本').volatile(),
  amapKey: z.string().role('secret').default(PRESET_KEYS.amap.key).description('高德 Web 服务 Key（必填）').volatile(),
  amapPrivateKey: z.string().role('secret').default(PRESET_KEYS.amap.privateKey)
    .description('高德数字签名私钥（仅在控制台开启数字签名后必填）').volatile(),
  amapSignatureEnabled: z.boolean().default(false).description('是否已在高德控制台开启数字签名').volatile(),
  openweatherKey: z.string().role('secret').default(PRESET_KEYS.openweather.key).description('OpenWeather API Key（必填）').volatile(),
})

/** 把 volatile 配置整理成适配层需要的普通对象。 */
/** Split a comma-separated city list; empty entries are dropped and order is kept. */
export function parseCities(raw) {
  if (typeof raw !== 'string') return []
  const seen = new Set()
  const cities = []
  for (const part of raw.split(/[,，]/)) {
    const name = part.trim()
    if (name === '' || seen.has(name)) continue
    seen.add(name)
    cities.push(name)
  }
  return cities
}

export function resolveSettings(config) {
  const read = (field) => config[field]?.get?.()
  const text = (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined)
  const cities = parseCities(read('location') ?? '杭州')
  return {
    provider: read('provider') ?? 'seniverse',
    // The first city is the default the preview and API call use.
    location: cities[0] ?? '杭州',
    cities,
    appearance: read('appearance') ?? 'auto',
    cardWidth: read('cardWidth') ?? 216,
    cardHeight: read('cardHeight') ?? 184,
    refreshMinutes: read('refreshMinutes') ?? 15,
    seniverseApiVersion: read('seniverseApiVersion') ?? 'v3',
    amapSignatureEnabled: read('amapSignatureEnabled') === true,
    keys: {
      seniversePublicKey: text(read('seniversePublicKey')),
      seniversePrivateKey: text(read('seniversePrivateKey')),
      amapKey: text(read('amapKey')),
      amapPrivateKey: text(read('amapPrivateKey')),
      openweatherKey: text(read('openweatherKey')),
    },
  }
}

function writeJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(payload)
}

function errorBody(error) {
  return { ok: false, error: { provider: error.provider ?? null, message: error.message ?? String(error) } }
}

/** 注册 `/dsh-weather/api` 前缀路由：GET status、GET weather。 */
export function registerRoutes(ctx, service) {
  return ctx.webServer.register({
    auth: 'anonymous',
    kind: 'prefix',
    path: '/dsh-weather/api',
    handler: async (req, res) => {
      const { pathname, searchParams } = new URL(req.url ?? '/', 'http://dsh.internal')
      const route = pathname.slice('/dsh-weather/api'.length).replace(/^\//, '')
      if (req.method !== 'GET') { writeJson(res, 405, { ok: false, error: { message: 'method not allowed' } }); return }
      try {
        if (route === 'status') {
          const entry = ctx.fiber?.entry
          const entryId = typeof entry === 'string' ? entry : (typeof entry?.options?.id === 'string' ? entry.options.id : 'dsh-weather')
          writeJson(res, 200, { ok: true, status: { ...service.status(), entryId } })
          return
        }
        if (route === 'weather') {
          const location = searchParams.get('location')?.trim() || undefined
          const data = await service.weather({ force: searchParams.get('refresh') === '1', location })
          writeJson(res, 200, { ok: true, weather: data })
          return
        }
        writeJson(res, 404, { ok: false, error: { message: 'not found' } })
      } catch (error) {
        if (error instanceof WeatherAdapterError) { writeJson(res, 200, errorBody(error)); return }
        ctx.logger?.warn?.(error)
        writeJson(res, 500, { ok: false, error: { message: 'internal error' } })
      }
    },
  })
}

/** 模型可调用的 `weather_now`：与界面共用同一适配层和密钥规则。 */
function registerTool(tctx, service) {
  tctx.tools.register({
    name: 'weather_now',
    host: 'independent',
    description: 'Get the current weather and short forecast for the configured city, using the provider chosen in Weather settings.',
    parameters: {
      type: 'object',
      properties: {
        refresh: { type: 'boolean', description: 'true to bypass the cache and fetch fresh data.' },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          weather: { type: 'object' },
          error: {
            type: 'object',
            properties: {
              provider: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
        required: ['ok'],
        additionalProperties: true,
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    isConcurrencySafe: () => true,
    async execute(args) {
      try {
        return { ok: true, weather: await service.weather({ force: args?.refresh === true }) }
      } catch (error) {
        return { ok: false, error: { provider: error.provider ?? null, message: error.message ?? String(error) } }
      }
    },
    presentCall: () => ({ card: 'generic', title: 'Read current weather', kind: 'read' }),
  })
}

export function apply(ctx, config) {
  const service = createWeatherService(() => resolveSettings(config))
  ctx.effect(() => registerRoutes(ctx, service), 'dsh-weather: routes')

  // 自带配置页，关闭设置里的自动表单以免重复显示。
  ctx.inject(['settings'], (sctx) => {
    ctx.effect(() => sctx.settings.configure({ auto: false }, ctx.fiber), 'dsh-weather: settings page policy')
  })

  ctx.inject(['tools'], (tctx) => { registerTool(tctx, service) })
}
