/** 适配层统一错误：带服务商 id，便于界面按服务商提示。 */
export class WeatherAdapterError extends Error {
  constructor(provider, message) {
    super(message)
    this.name = 'WeatherAdapterError'
    this.provider = provider
  }
}

export async function getJson(provider, url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  const text = await response.text()
  let body
  try { body = JSON.parse(text) } catch { body = undefined }
  if (!response.ok || body === undefined) {
    throw new WeatherAdapterError(provider, `${provider} 接口返回 HTTP ${response.status}`)
  }
  return body
}

export function num(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
