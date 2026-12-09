import { createFileRoute } from '@tanstack/react-router'
import { pomiSdk } from '@/api/client'
import { siteOrigin } from '@/app/ssr/seo'

function escapeXml(value: string) {
  return value.replace(
    /[<>&"']/g,
    (character) =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        '"': '&quot;',
        "'": '&apos;',
      })[character]!,
  )
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const signal = AbortSignal.timeout(10_000)
          const [courses, programs] = await Promise.all([
            pomiSdk.data.courses.listAll(
              { page: 1, pageSize: 1000 },
              { signal },
            ),
            pomiSdk.data.catalogPrograms.listAll(
              { page: 1, pageSize: 100 },
              { signal },
            ),
          ])
          const paths = [
            '/',
            '/sobre',
            '/privacidade',
            '/disciplinas',
            '/cursos',
            ...courses.flatMap((course) => [
              `/disciplinas/${encodeURIComponent(course.code)}`,
              `/disciplinas/${encodeURIComponent(course.code)}/oferecimentos`,
            ]),
            ...new Set(
              programs.map((program) => `/cursos/${program.programId}`),
            ),
          ]
          const urls = paths.map(
            (path) =>
              `<url><loc>${escapeXml(new URL(path, siteOrigin).href)}</loc></url>`,
          )
          return new Response(
            `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
            {
              headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            },
          )
        } catch {
          return new Response('Sitemap temporariamente indisponível.', {
            status: 503,
          })
        }
      },
    },
  },
})
