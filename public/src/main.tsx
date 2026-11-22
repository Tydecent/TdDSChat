import { createRoot } from 'react-dom/client'
import { App } from './app/App.js'
import { setupTheme } from './app/theme.js'
import { ensureKatex } from './services/markdown/katex.js'
import { isCloud } from './services/config.js'
import { redirectToLogin, requestJson } from './services/api/http.js'
import { syncFromServer } from './services/settings.js'
import './app/theme.css'
import './app/global.css'

void (async () => {
  if (isCloud()) {
    // 未登录时先跳登录页；已登录则拉取服务端设置
    const me = await requestJson('/auth/me').catch(() => null)
    if (!me?.authenticated) {
      redirectToLogin()
      return
    }
    await syncFromServer().catch((e: unknown) => {
      console.error('[boot] 读取云端设置失败，使用默认值', e)
    })
  }
  ensureKatex()
  setupTheme()

  createRoot(document.getElementById('root') as HTMLElement).render(<App />)
})()
