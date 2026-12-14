/**
 * 预置 API Key 的可选来源。
 *
 * 仓库中不包含任何真实密钥：默认值一律为空，密钥由用户在「设置 → 天气配置」
 * 中填写后写入 DSH 配置，或由启动环境中的变量提供（见下）。
 *
 * 环境变量（可选，仅作为填写前的兜底，配置页保存的值优先）：
 *   DSH_WEATHER_SENIVERSE_PUBLIC_KEY
 *   DSH_WEATHER_SENIVERSE_PRIVATE_KEY
 *   DSH_WEATHER_AMAP_KEY
 *   DSH_WEATHER_AMAP_PRIVATE_KEY
 *   DSH_WEATHER_OPENWEATHER_KEY
 */

/** 读取一个环境变量，空字符串按「未设置」处理。 */
function env(name) {
  const value = globalThis.process?.env?.[name]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

export const PRESET_KEYS = Object.freeze({
  seniverse: {
    publicKey: env('DSH_WEATHER_SENIVERSE_PUBLIC_KEY'),
    privateKey: env('DSH_WEATHER_SENIVERSE_PRIVATE_KEY'),
  },
  amap: {
    key: env('DSH_WEATHER_AMAP_KEY'),
    privateKey: env('DSH_WEATHER_AMAP_PRIVATE_KEY'),
  },
  openweather: {
    key: env('DSH_WEATHER_OPENWEATHER_KEY'),
  },
})
