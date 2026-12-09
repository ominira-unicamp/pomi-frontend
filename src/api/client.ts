import { createPomiSdk } from '@ominira/pomi-sdk'

const configuredDataApiUrl = import.meta.env.VITE_DATA_API_URL?.trim()
const configuredAppApiUrl = import.meta.env.VITE_APP_API_URL?.trim()

if (import.meta.env.PROD && (!configuredDataApiUrl || !configuredAppApiUrl)) {
  throw new Error(
    'VITE_DATA_API_URL e VITE_APP_API_URL são obrigatórias em produção.',
  )
}

export const dataApiUrl = configuredDataApiUrl || 'http://localhost:3000'
export const appApiUrl = configuredAppApiUrl || 'http://localhost:3001'

export const pomiSdk = createPomiSdk({ dataApiUrl, appApiUrl })
export function docsUrl() {
  return new URL('/docs', dataApiUrl).href
}
