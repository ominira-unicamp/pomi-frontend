import { readdir, readFile } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(
  new URL('../packages/data-client/src', import.meta.url),
)
async function files(directory) {
  return (
    await Promise.all(
      (await readdir(directory, { withFileTypes: true })).map((entry) =>
        entry.isDirectory()
          ? files(resolve(directory, entry.name))
          : resolve(directory, entry.name),
      ),
    )
  ).flat()
}
const failures = []
for (const file of await files(root)) {
  if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
  const text = await readFile(file, 'utf8')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
  function inspect(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      check(node.moduleSpecifier.text)
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require')) &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      check(node.arguments[0].text)
    ts.forEachChild(node, inspect)
  }
  function check(specifier) {
    if (
      /^@\/|^@pomi\/(academic-domain|planner-domain)|^@vercel\/|^node:/.test(
        specifier,
      )
    )
      failures.push(`${file}: ${specifier}`)
    if (
      file !== resolve(root, 'react.ts') &&
      /^(react|@tanstack\/react-query)(\/|$)/.test(specifier)
    )
      failures.push(`${file}: React outside entrypoint`)
    if (
      specifier.startsWith('.') &&
      relative(root, resolve(file, '..', specifier)).startsWith('..')
    )
      failures.push(`${file}: import escapes package`)
  }
  inspect(source)
  if (/import\.meta\.env|\blocalStorage\b|\bsessionStorage\b/.test(text))
    failures.push(`${file}: application environment`)
}
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
} else console.log('Data client boundaries passed')
