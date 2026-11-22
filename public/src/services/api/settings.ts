import { jsonBody, requestJson } from './http.js'
import type { Locale, ThemePreference } from '../settings.js'
import type { TtsVoice } from './speech.js'
import type { UserLocation } from '../location.js'

/** GET /api/settings 的响应：永不包含 apiKey 明文，只以 hasApiKey 表示是否已配置 */
export type ServerSettings = {
  hasApiKey: boolean
  locale: Locale | null
  themePreference: ThemePreference | null
  location: unknown
  ttsVoice: TtsVoice | null
  thinking: boolean
  search: boolean
  siderCollapsed: boolean
  /** 密钥持有方式；服务端代理模式下为 "server" */
  apiKeyMode?: string
}

/** PUT /api/settings 接受的补丁字段 */
export type SettingsPatch = {
  locale?: Locale | null
  themePreference?: ThemePreference | null
  location?: UserLocation | null
  ttsVoice?: TtsVoice | null
  thinking?: boolean
  search?: boolean
  siderCollapsed?: boolean
}

export const getSettings = (): Promise<ServerSettings> => requestJson('/settings')

export const putSettings = (patch: SettingsPatch): Promise<ServerSettings> =>
  requestJson('/settings', jsonBody('PUT', patch))

/** 提交 API Key：服务端校验通过后保存，不回传明文 */
export const postApiKey = (apiKey: string): Promise<ServerSettings> =>
  requestJson('/settings/api-key', jsonBody('POST', { apiKey }))
