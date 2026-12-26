import { readFile, readdir } from 'node:fs/promises'
import {
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
} from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const packageRoots = {
  '@pomi/academic-domain': fileURLToPath(
    new URL('../packages/academic-domain/src', import.meta.url),
  ),
  '@pomi/planner-domain': fileURLToPath(
    new URL('../packages/planner-domain/src', import.meta.url),
  ),
}
const forbiddenImports = [
  /^@pomi\/data-client(?:\/|$)/,
  /^@\//,
  /^react(?:\/|$)/,
  /^@tanstack\//,
  /^@radix-ui\//,
  /^@ominira\/pomi-sdk(?:\/|$)/,
  /^@prisma\//,
  /^node:/,
  /(?:^|\/)data(?:\/|$)/,
  /(?:^|\/)components?(?:\/|$)/,
]
const forbiddenGlobals = [
  /\bwindow\s*\./,
  /\bdocument\s*\.\s*(?:body|documentElement|createElement|querySelector)/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bfetch\s*\(/,
  /\b(?:File|Blob|Storage|HTMLElement|PointerEvent|DragEvent)\b/,
  /\bURL\.createObjectURL\b/,
  /\bimport\.meta\.env\b/,
  /\bnew\s+(?:Worker|SharedWorker)\s*\(/,
]

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return sourceFiles(path)
      return extname(path) === '.ts' ? [path] : []
    }),
  )
  return nested.flat()
}

const violations = []
function importSpecifiers(source, file) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
  const specifiers = []
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      specifiers.push(node.moduleSpecifier.text)
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require')) &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      specifiers.push(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return specifiers
}

for (const [packageName, packageRoot] of Object.entries(packageRoots)) {
  for (const file of await sourceFiles(packageRoot)) {
    const source = await readFile(file, 'utf8')
    for (const specifier of importSpecifiers(source, file)) {
      const invalidPackageDependency =
        packageName === '@pomi/academic-domain' &&
        specifier.startsWith('@pomi/planner-domain')
      const localPath =
        specifier.startsWith('.') || isAbsolute(specifier)
          ? relative(packageRoot, resolve(dirname(file), specifier))
          : undefined
      const escapesPackage =
        localPath !== undefined &&
        (localPath.startsWith('..') || isAbsolute(localPath))
      if (
        invalidPackageDependency ||
        escapesPackage ||
        forbiddenImports.some((pattern) => pattern.test(specifier))
      ) {
        violations.push(`${relative(packageRoot, file)}: import ${specifier}`)
      }
    }
    for (const pattern of forbiddenGlobals) {
      if (pattern.test(source)) {
        violations.push(`${relative(packageRoot, file)}: ${pattern.source}`)
      }
    }
  }
}

if (violations.length) {
  throw new Error(`Domain boundary violations:\n${violations.join('\n')}`)
}
