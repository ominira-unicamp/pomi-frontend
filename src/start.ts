import { createMiddleware, createStart } from '@tanstack/react-start'

const responsePolicy = createMiddleware().server(async ({ next, request }) => {
  const result = await next()
  result.response.headers.set('Cache-Control', 'no-store')
  const pathname = new URL(request.url).pathname.replace(/\/$/, '') || '/'
  const publicPage =
    [
      '/',
      '/sobre',
      '/privacidade',
      '/disciplinas',
      '/cursos',
      '/sitemap.xml',
      '/robots.txt',
    ].includes(pathname) ||
    /^\/disciplinas\/[^/]+(?:\/oferecimentos)?$/.test(pathname) ||
    /^\/cursos\/[^/]+$/.test(pathname)
  if (
    import.meta.env.PUBLIC_NOINDEX !== 'false' ||
    !publicPage ||
    result.response.status >= 400
  ) {
    result.response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  return result
})

export const startInstance = createStart(() => ({
  defaultSsr: false,
  requestMiddleware: [responsePolicy],
}))
