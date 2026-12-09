import { URL, fileURLToPath } from 'node:url'

import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'
import tailwindcss from '@tailwindcss/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const siteUrl = env.PUBLIC_SITE_URL || 'http://localhost:5174'
  const origin = new URL(siteUrl).origin
  const noindex =
    env.VERCEL_ENV === 'preview' ||
    (env.VERCEL_ENV !== 'production' && env.PUBLIC_INDEXING !== 'true')
  if (mode === 'production' && !process.env.VITEST && !env.PUBLIC_SITE_URL) {
    throw new Error('PUBLIC_SITE_URL é obrigatória no build de produção.')
  }
  return {
    define: {
      'import.meta.env.PUBLIC_SITE_URL': JSON.stringify(origin),
      'import.meta.env.PUBLIC_NOINDEX': JSON.stringify(String(noindex)),
    },
    plugins: [
      ...(!process.env.VITEST ? [devtools(), tanstackStart(), nitro()] : []),
      viteReact(),
      tailwindcss(),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
  }
})
