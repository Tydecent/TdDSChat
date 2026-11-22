/** 运行时配置：部署方可在页面加载前注入 globalThis.__CHAT_CONFIG__。 */
export type ChatRuntimeConfig = {
  /**
   * 会话与设置的存储模式：
   * - `cloud`（默认）：会话、附件与设置存服务端，聊天请求走服务端代理
   * - `local`：本机 IndexedDB + localStorage，行为与上游 chat-demo 一致
   */
  storage?: 'local' | 'cloud'
  /** DeepSeek 兼容接口是否经同源 /api/proxy 转发；缺省跟随 cloud 模式 */
  proxyApi?: boolean
}

const runtime: ChatRuntimeConfig =
  (globalThis as typeof globalThis & { __CHAT_CONFIG__?: ChatRuntimeConfig }).__CHAT_CONFIG__ ?? {}

const storage: 'local' | 'cloud' = runtime.storage === 'local' ? 'local' : 'cloud'

export const appConfig = {
  storage,
  proxyApi: runtime.proxyApi ?? storage === 'cloud',
} as const

/** 云端模式：登录态、会话与设置都依赖服务端 */
export const isCloud = (): boolean => appConfig.storage === 'cloud'

/** DeepSeek 兼容接口的基地址：代理模式走同源 /api/proxy，否则直连 */
export const apiBase = appConfig.proxyApi ? '/api/proxy' : 'https://api.deepseek.com'
