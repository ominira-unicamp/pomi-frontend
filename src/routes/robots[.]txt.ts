import { createFileRoute } from '@tanstack/react-router'
import { preventIndexing, siteOrigin } from '@/app/ssr/seo'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response(
          `User-agent: *\nDisallow:${preventIndexing ? ' /' : ''}\nSitemap: ${new URL('/sitemap.xml', siteOrigin).href}\n`,
          { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
        ),
    },
  },
})
