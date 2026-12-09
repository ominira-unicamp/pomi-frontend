import assert from 'node:assert/strict'

const base = new URL(process.argv[2] || 'http://localhost:5174')
const canonicalOrigin = new URL(process.argv[3] || base.origin).origin

async function request(path) {
  const start = Date.now()
  const response = await fetch(new URL(path, base), {
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
  })
  const body = await response.text()
  console.log(`${response.status} ${path} ${Date.now() - start}ms`)
  return { response, body }
}

const sitemap = await request('/sitemap.xml')
assert.equal(sitemap.response.status, 200)
assert.match(sitemap.response.headers.get('content-type'), /application\/xml/)
const urls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  (match) => new URL(match[1]),
)
assert.ok(urls.length > 5)
assert.ok(urls.every((url) => url.origin === canonicalOrigin && !url.search))
const discipline = urls.find((url) =>
  /^\/disciplinas\/[^/]+$/.test(url.pathname),
)?.pathname
const program = urls.find((url) =>
  /^\/cursos\/\d+$/.test(url.pathname),
)?.pathname
assert.ok(discipline)
assert.ok(program)

for (const path of [
  '/',
  '/sobre',
  '/privacidade',
  '/disciplinas',
  '/cursos',
  discipline,
  `${discipline}/oferecimentos`,
  program,
]) {
  const { response, body } = await request(path)
  assert.equal(response.status, 200, path)
  assert.equal(response.headers.get('cache-control'), 'no-store', path)
  assert.match(body, /<h1[\s>]/, path)
  assert.match(body, /<title>[^<]+<\/title>/, path)
  assert.match(body, /<meta name="description" content="[^"]+"/, path)
  const canonicals = [
    ...body.matchAll(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/g),
  ]
  assert.equal(canonicals.length, 1, path)
  assert.equal(canonicals[0][1], new URL(path, canonicalOrigin).href, path)
  assert.doesNotMatch(
    body,
    /Switched to client rendering|Dados indisponíveis/,
    path,
  )
}

for (const path of ['/disciplinas/ZZZZZZ999999', '/cursos/999999999']) {
  const { response } = await request(path)
  assert.equal(response.status, 404, path)
}
const normalized = await request(discipline.toLowerCase())
assert.equal(normalized.response.status, 301)
assert.equal(
  new URL(normalized.response.headers.get('location'), base).pathname,
  discipline,
)
const legacyProgram = await request(
  `/cursos?programId=${program.split('/').at(-1)}`,
)
assert.equal(legacyProgram.response.status, 301)
assert.equal(
  new URL(legacyProgram.response.headers.get('location'), base).pathname,
  program,
)
const robots = await request('/robots.txt')
assert.equal(robots.response.status, 200)
assert.ok(robots.body.includes(`Sitemap: ${canonicalOrigin}/sitemap.xml`))
const privatePage = await request('/perfil')
assert.match(privatePage.response.headers.get('x-robots-tag'), /noindex/)
const concurrent = await Promise.all([request(discipline), request(program)])
assert.ok(concurrent.every(({ response }) => response.status === 200))
console.log('SSR HTTP checks passed.')
