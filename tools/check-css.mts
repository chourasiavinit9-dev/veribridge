/**
 * Fails when a class selector in `src/styles` is not used by any component, hook or page in `src`.
 * A class counts as used when its name appears in the source, or when the source builds it from a prefix
 * (for example `plan-${plan.status}` uses `plan-act`, `plan-review` and the other statuses).
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const STYLES = 'src/styles'
const SOURCE_EXTENSIONS = ['.ts', '.tsx']

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? filesUnder(full) : [full]
  })
}

function withoutComments(css: string): string {
  return css
    .split('/*')
    .map((part, index) => (index === 0 ? part : part.slice(part.indexOf('*/') + 2)))
    .join('')
}

/** The text before every `{`: rule selectors, and at-rule preludes such as `@media (...)`, which hold no classes. */
function selectorTexts(css: string): string[] {
  return withoutComments(css)
    .split('{')
    .slice(0, -1)
    .map((piece) => piece.slice(Math.max(piece.lastIndexOf('}'), piece.lastIndexOf(';')) + 1))
}

/** Class names in selectors: a dot followed by a letter (so `0.5rem` and `1.25rem` are not classes). */
function classNames(css: string): Set<string> {
  return new Set(
    selectorTexts(css).flatMap((selector) => [...selector.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1] ?? '')),
  )
}

const isNameChar = (char: string): boolean => /^[\w-]$/.test(char)

/** The class-name characters at the end of `text`, read backwards one character at a time. */
function trailingName(text: string): string {
  let start = text.length
  while (start > 0 && isNameChar(text.charAt(start - 1))) start -= 1
  return text.slice(start)
}

/** Prefixes the source joins with a value at runtime, such as `plan-` in `plan-${status}`. */
function builtPrefixes(source: string): string[] {
  return source
    .split('${')
    .slice(0, -1)
    .map(trailingName)
    .filter((name) => name.endsWith('-') && /^[a-z]/i.test(name))
}

const source = filesUnder('src')
  .filter((file) => SOURCE_EXTENSIONS.includes(path.extname(file)))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n')
const words = new Set(source.split(/[^\w-]+/))
const prefixes = builtPrefixes(source)
const isUsed = (name: string): boolean => words.has(name) || prefixes.some((prefix) => name.startsWith(prefix))

const unused = filesUnder(STYLES)
  .filter((file) => file.endsWith('.css'))
  .flatMap((file) =>
    [...classNames(readFileSync(file, 'utf8'))].filter((name) => !isUsed(name)).map((name) => `${file}: .${name}`),
  )
for (const line of unused) console.error(`unused selector ${line}`)
console.log(`${unused.length} unused CSS classes in ${STYLES}.`)
process.exitCode = unused.length === 0 ? 0 : 1
