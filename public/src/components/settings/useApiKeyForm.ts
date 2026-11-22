import { useState } from 'react'
import { ApiError, verifyApiKey } from '../../services/api/client.js'
import { classifyApiError } from '../../services/api/errors.js'
import { CloudError } from '../../services/api/http.js'
import { postApiKey } from '../../services/api/settings.js'
import { isCloud } from '../../services/config.js'
import { setApiKey, setHasApiKey } from '../../services/settings.js'
import { useTranslate } from '../../i18n/index.js'

type Translate = ReturnType<typeof useTranslate>

/** 把失败原因转成一行可展示的文本 */
const describeCause = (cause: unknown, t: Translate): string =>
  cause instanceof CloudError
    ? cause.status === 400
      ? t('apiKeyInvalid')
      : cause.message
    : cause instanceof ApiError && cause.localMessage
      ? t(cause.localMessage.key, cause.localMessage.params)
      : cause instanceof Error
        ? cause.message
        : String(cause)

/** 输入 API Key 后校验并保存：云端提交到服务端，本地用 GET /models 校验后存 localStorage */
export const useApiKeyForm = (onSaved?: () => void) => {
  const t = useTranslate()
  const [value, setValue] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null)
  const cause = failure?.cause
  const error =
    failure === null
      ? null
      : cause instanceof CloudError
        ? cause.status === 400
          ? t('apiKeyInvalid')
          : cause.status === undefined
            ? t('commonNetworkErrorToast')
            : t('apiKeyVerificationFailed', { message: describeCause(cause, t) })
        : classifyApiError(cause) === 'unauthorized'
          ? t('apiKeyInvalid')
          : classifyApiError(cause) === 'network'
            ? t('commonNetworkErrorToast')
            : t('apiKeyVerificationFailed', { message: describeCause(cause, t) })

  const submit = async () => {
    const apiKey = value.trim()
    if (!apiKey || verifying) {
      return
    }
    setVerifying(true)
    setFailure(null)
    try {
      if (isCloud()) {
        await postApiKey(apiKey)
        setHasApiKey(true)
      } else {
        await verifyApiKey(apiKey)
        setApiKey(apiKey)
      }
      setValue('')
      onSaved?.()
    } catch (e) {
      setFailure({ cause: e })
    } finally {
      setVerifying(false)
    }
  }

  return { value, setValue, verifying, error, submit }
}
