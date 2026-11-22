/** 云端接口错误：非 2xx 响应，或 401 登录态失效 */
export class CloudError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'CloudError'
  }
}

/** 401 时跳转登录页，并带上当前地址以便登录后返回 */
export const redirectToLogin = (): void => {
  const next = `${window.location.pathname}${window.location.search}`
  window.location.replace(`/login?next=${encodeURIComponent(next)}`)
}

/** 读取响应体里的错误文案：message / error.message / error */
const readErrorMessage = async (response: Response): Promise<string | undefined> => {
  try {
    const body: unknown = await response.json()
    if (typeof body === 'object' && body !== null) {
      const { message, error } = body as { message?: unknown; error?: unknown }
      if (typeof message === 'string' && message) {
        return message
      }
      if (typeof error === 'object' && error !== null) {
        const detail = (error as { message?: unknown }).message
        if (typeof detail === 'string' && detail) {
          return detail
        }
      }
      if (typeof error === 'string' && error) {
        return error
      }
    }
  } catch {
    // 响应体不是 JSON 时忽略
  }
  return undefined
}

/** 带 /api 前缀与登录态的 fetch；401 视为登录失效，跳转登录页并抛错 */
export const fetchApi = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const response = await fetch(`/api${path}`, { credentials: 'same-origin', ...init })
  if (response.status === 401) {
    redirectToLogin()
    throw new CloudError('登录状态已失效，请重新登录', 401)
  }
  return response
}

/** fetchApi + JSON 解包；非 2xx 抛 CloudError，204 无响应体 */
export const requestJson = async (path: string, init: RequestInit = {}): Promise<any> => {
  const response = await fetchApi(path, init)
  if (!response.ok) {
    throw new CloudError(
      (await readErrorMessage(response)) ?? `请求失败（HTTP ${response.status}）`,
      response.status
    )
  }
  if (response.status !== 204) {
    return await response.json()
  }
}

/** JSON 请求体的 fetch init */
export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(body),
})
