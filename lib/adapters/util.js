/** 适配层统一错误：带服务商 id 与结构化错误码，便于前端按语言提示。 */
export class WeatherAdapterError extends Error {
  constructor(provider, message, options = {}) {
    super(message)
    this.name = 'WeatherAdapterError'
    this.provider = provider
    this.code = options.code ?? 'REQUEST_FAILED'
    if (options.params !== undefined) this.params = options.params
  }
}

export function normalizeLang(lang) {
  return typeof lang === 'string' && lang.trim().toLowerCase().startsWith('en') ? 'en' : 'zh'
}

export async function getJson(provider, url, lang = 'zh') {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  const text = await response.text()
  let body
  try { body = JSON.parse(text) } catch { body = undefined }
  if (!response.ok || body === undefined) {
    const message = normalizeLang(lang) === 'en'
      ? `${provider} API returned HTTP ${response.status}`
      : `${provider} 接口返回 HTTP ${response.status}`
    throw new WeatherAdapterError(provider, message, {
      code: 'HTTP_ERROR',
      params: { provider, status: response.status },
    })
  }
  return body
}

export function num(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
