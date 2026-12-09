export const siteOrigin =
  import.meta.env.PUBLIC_SITE_URL || 'http://localhost:5174'
export const preventIndexing = import.meta.env.PUBLIC_NOINDEX !== 'false'

export function publicHead(title: string, description: string, path: string) {
  return {
    meta: [
      { title: `${title} | POMI` },
      { name: 'description', content: description },
      {
        name: 'robots',
        content: preventIndexing ? 'noindex, nofollow' : 'index, follow',
      },
      { property: 'og:title', content: `${title} | POMI` },
      { property: 'og:description', content: description },
      { property: 'og:url', content: new URL(path, siteOrigin).href },
    ],
    links: [{ rel: 'canonical', href: new URL(path, siteOrigin).href }],
  }
}
