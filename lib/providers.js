/**
 * 服务商目录：仅此三家，配置页与适配层都以这张表为准。
 */
export const PROVIDERS = Object.freeze([
  { id: 'seniverse', name: '心知天气', docs: 'https://www.seniverse.com/' },
  { id: 'amap', name: '高德', docs: 'https://lbs.amap.com/api/javascript-api/reference/lbs-weather' },
  { id: 'openweather', name: 'OpenWeather', docs: 'https://openweathermap.org/api' },
])

export const PROVIDER_IDS = PROVIDERS.map((provider) => provider.id)

/**
 * 密钥必填规则：
 * - 心知天气：公钥必填；私钥非必填，仅当接口版本为 v4 时必填。
 * - 高德：Key 必填；数字签名私钥仅当用户在高德控制台开启了「数字签名」时必填。
 * - OpenWeather：Key 必填。
 *
 * @param {object} settings 已解析的配置
 * @returns {{ ok: boolean, missing: string[], provider: string }}
 */
export function validateKeys(settings) {
  const missing = []
  const present = (value) => typeof value === 'string' && value.trim() !== ''
  const s = settings.keys ?? {}
  switch (settings.provider) {
    case 'seniverse':
      if (!present(s.seniversePublicKey)) missing.push('seniversePublicKey')
      if (settings.seniverseApiVersion === 'v4' && !present(s.seniversePrivateKey)) missing.push('seniversePrivateKey')
      break
    case 'amap':
      if (!present(s.amapKey)) missing.push('amapKey')
      if (settings.amapSignatureEnabled === true && !present(s.amapPrivateKey)) missing.push('amapPrivateKey')
      break
    case 'openweather':
      if (!present(s.openweatherKey)) missing.push('openweatherKey')
      break
    default:
      missing.push('provider')
  }
  return { ok: missing.length === 0, missing, provider: settings.provider }
}

/** 各服务商密钥的「是否已填写」状态（不返回值本身，供配置页显示）。 */
export function keyPresence(settings) {
  const present = (value) => typeof value === 'string' && value.trim() !== ''
  const s = settings.keys ?? {}
  return {
    seniverse: { publicKey: present(s.seniversePublicKey), privateKey: present(s.seniversePrivateKey) },
    amap: { key: present(s.amapKey), privateKey: present(s.amapPrivateKey) },
    openweather: { key: present(s.openweatherKey) },
  }
}
