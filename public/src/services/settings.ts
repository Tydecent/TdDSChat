import { create } from 'zustand'
import type { TtsVoice } from './api/speech.js'
import { normalizeLocation, type UserLocation } from './location.js'
import { getSettings, putSettings, type SettingsPatch } from './api/settings.js'
import { isCloud } from './config.js'

export type Locale = 'zh-CN' | 'en-US'

/** 主题偏好；默认跟随系统 */
export type ThemePreference = 'light' | 'dark' | 'system'

/**
 * 设置项：API Key、语言、主题、位置、朗读音色、深度思考与智能搜索开关、侧边栏收起状态。
 * 本地模式存 localStorage；云端模式存服务端，hasApiKey 表示服务端是否已配置密钥。
 */
type Settings = {
  apiKey: string | null
  hasApiKey: boolean
  locale: Locale
  themePreference: ThemePreference
  location: UserLocation | null
  ttsVoice: TtsVoice
  thinking: boolean
  search: boolean
  siderCollapsed: boolean
}

const KEYS = {
  apiKey: 'chat-demo:api-key',
  locale: 'chat-demo:locale',
  location: 'chat-demo:location',
  themePreference: 'chat-demo:theme-preference',
  ttsVoice: 'chat-demo:tts-voice',
  thinking: 'chat-demo:thinking',
  search: 'chat-demo:search',
  siderCollapsed: 'chat-demo:sider-collapsed',
} as const

const read = (key: string) => {
  // 云端模式不读写本机存储，避免与服务端设置混用
  if (isCloud()) {
    return null
  }
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  if (!isCloud())
    try {
      if (value === null) {
        localStorage.removeItem(key)
      } else {
        localStorage.setItem(key, value)
      }
    } catch {
      // 存储不可用时只在内存中生效
    }
}

/** 云端模式下把设置补丁同步到服务端 */
const syncToServer = (patch: SettingsPatch) => {
  isCloud() &&
    putSettings(patch).catch((e) => {
      console.error('[settings] 同步到服务端失败', e)
    })
}

/** 位置选择模式跟随浏览器语言，与应用内选择的界面语言无关。 */
export const isChineseBrowser = (): boolean =>
  (typeof navigator === 'undefined' ? 'zh' : navigator.language).toLowerCase().startsWith('zh')

const initialLocale = (): Locale => {
  const saved = read(KEYS.locale)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return isChineseBrowser() ? 'zh-CN' : 'en-US'
}

const initialLocation = (): UserLocation | null => {
  try {
    const location = normalizeLocation(JSON.parse(read(KEYS.location) ?? 'null'))
    if (!location) {
      return null
    }
    return isChineseBrowser()
      ? location.region === 'CN' && location.province
        ? location
        : null
      : { region: location.region }
  } catch {
    return null
  }
}

/** 未保存过时跟随系统 */
const initialThemePreference = (): ThemePreference => {
  const saved = read(KEYS.themePreference)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** 未保存过时使用服务端默认音色 stella（海星） */
const initialTtsVoice = (): TtsVoice => (read(KEYS.ttsVoice) === 'tide' ? 'tide' : 'stella')

export const useSettings = create<Settings>(() => ({
  apiKey: read(KEYS.apiKey),
  hasApiKey: !!read(KEYS.apiKey),
  locale: initialLocale(),
  location: initialLocation(),
  themePreference: initialThemePreference(),
  ttsVoice: initialTtsVoice(),
  thinking: read(KEYS.thinking) === 'true',
  search: read(KEYS.search) === 'true',
  siderCollapsed: read(KEYS.siderCollapsed) === 'true',
}))

/** 云端模式启动后拉取服务端设置并覆盖内存状态；apiKey 恒为 null，由服务端持有 */
export const syncFromServer = async (): Promise<void> => {
  if (!isCloud()) {
    return
  }
  const server = await getSettings()
  const current = useSettings.getState()
  const location = server.location ? normalizeLocation(server.location) : null
  useSettings.setState({
    apiKey: null,
    hasApiKey: server.hasApiKey,
    locale: server.locale ?? current.locale,
    themePreference: server.themePreference ?? current.themePreference,
    location: server.location === null ? null : location ?? current.location,
    ttsVoice: server.ttsVoice ?? current.ttsVoice,
    thinking: server.thinking,
    search: server.search,
    siderCollapsed: server.siderCollapsed,
  })
}

/** 是否已配置可用的 API Key（本机 Key 或服务端持有） */
export const hasApiKeyOrKey = (): boolean => {
  const state = useSettings.getState()
  return !!(state.apiKey || state.hasApiKey)
}

/** 云端模式下由服务端持有密钥时更新标志位 */
export const setHasApiKey = (hasApiKey: boolean) => {
  useSettings.setState({ apiKey: null, hasApiKey })
}

export const setLocale = (locale: Locale) => {
  write(KEYS.locale, locale)
  useSettings.setState({ locale })
  syncToServer({ locale })
}

export const setLocation = (value: UserLocation | null) => {
  const location = normalizeLocation(value)
  write(KEYS.location, location ? JSON.stringify(location) : null)
  useSettings.setState({ location })
  syncToServer({ location })
}

export const setThemePreference = (themePreference: ThemePreference) => {
  write(KEYS.themePreference, themePreference)
  useSettings.setState({ themePreference })
  syncToServer({ themePreference })
}

export const setTtsVoice = (ttsVoice: TtsVoice) => {
  write(KEYS.ttsVoice, ttsVoice)
  useSettings.setState({ ttsVoice })
  syncToServer({ ttsVoice })
}

export const setApiKey = (apiKey: string | null) => {
  write(KEYS.apiKey, apiKey)
  useSettings.setState({ apiKey, hasApiKey: !!apiKey })
}

export const setThinking = (thinking: boolean) => {
  write(KEYS.thinking, String(thinking))
  useSettings.setState({ thinking })
  syncToServer({ thinking })
}

export const setSearch = (search: boolean) => {
  write(KEYS.search, String(search))
  useSettings.setState({ search })
  syncToServer({ search })
}

export const setSiderCollapsed = (siderCollapsed: boolean) => {
  write(KEYS.siderCollapsed, String(siderCollapsed))
  useSettings.setState({ siderCollapsed })
  syncToServer({ siderCollapsed })
}
