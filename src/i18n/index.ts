import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { es } from './es'
import { ApiError } from '../api/client'

void i18n.use(initReactI18next).init({
  lng: 'es',
  fallbackLng: 'es',
  resources: { es: { translation: es } },
  interpolation: { escapeValue: false },
})

/** Message for an API error, keyed by its stable code. Unknown codes get a generic message. */
export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'generic'
  const key = `errors.${code}`
  return i18n.exists(key) ? i18n.t(key) : i18n.t('errors.generic')
}

export default i18n
