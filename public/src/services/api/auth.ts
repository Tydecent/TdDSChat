import { fetchApi } from './http.js'

/** 退出登录：服务端清除登录态，随后由调用方跳回登录页 */
export const logout = async (): Promise<void> => {
  await fetchApi('/auth/logout', { method: 'POST' })
}
