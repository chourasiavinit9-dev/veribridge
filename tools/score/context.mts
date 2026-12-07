// Shared state for the gate: the repository's files, readers, and the list of results.
import fs from 'node:fs'
import path from 'node:path'

import { z } from 'zod'

const IGNORE = new Set(['node_modules', '.next', '.git', 'dist', 'coverage', '.vercel', 'out', 'build'])
export const DIMS = ['Code Quality', 'Security', 'Efficiency', 'Testing', 'Accessibility', 'Problem Alignment'] as const

export type Dimension = (typeof DIMS)[number]
export type Status = 'pass' | 'fail' | 'warn'

export interface Result {
  dim: Dimension
  name: string
  status: Status
  detail: string
}

export type Add = (dim: Dimension, name: string, status: Status, detail?: string) => void
/** Records a pass, or a failure (`check`) or warning (`warn`) with the detail. */
type Check = (dim: Dimension, name: string, ok: boolean, detail?: string) => void
export interface Checks {
  check: Check
  warn: Check
}

const PackageSchema = z.object({
  scripts: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
  engines: z.object({ node: z.string().optional() }).optional(),
})

export interface Context {
  root: string
  read: (rel: string) => string
  exists: (rel: string) => boolean
  files: string[]
  code: string[]
  appCode: string[]
  testCode: string[]
  routes: string[]
  docs: string[]
  pkg: z.infer<typeof PackageSchema>
  scripts: Record<string, string>
  deps: Record<string, string>
  allDocsText: Array<[string, string]>
}

/** Text with block comments removed, and line comments removed unless the `//` follows a colon or a quote. */
export function stripComments(text: string): string {
  return removeBlockComments(text).split('\n').map(removeLineComment).join('\n')
}

function removeBlockComments(text: string): string {
  let out = ''
  let from = 0
  for (let start = text.indexOf('/*'); start !== -1; start = text.indexOf('/*', from)) {
    const end = text.indexOf('*/', start + 2)
    if (end === -1) break
    out += text.slice(from, start)
    from = end + 2
  }
  return out + text.slice(from)
}

const NOT_A_COMMENT_BEFORE = new Set([':', "'", '"', '`'])

function removeLineComment(line: string): string {
  for (let at = line.indexOf('//'); at !== -1; at = line.indexOf('//', at + 1)) {
    if (at === 0 || !NOT_A_COMMENT_BEFORE.has(line.charAt(at - 1))) return line.slice(0, at)
  }
  return line
}

export const list = (items: readonly string[], n = 5): string =>
  items.slice(0, n).join('; ') + (items.length > n ? ` ... (+${items.length - n} more)` : '')

export function createResults(): { results: Result[]; add: Add } & Checks {
  const results: Result[] = []
  const add: Add = (dim, name, status, detail = '') => results.push({ dim, name, status, detail })
  const check: Check = (dim, name, ok, detail = '') => add(dim, name, ok ? 'pass' : 'fail', ok ? '' : detail)
  const warn: Check = (dim, name, ok, detail = '') => add(dim, name, ok ? 'pass' : 'warn', ok ? '' : detail)
  return { results, add, check, warn }
}

function walk(root: string, dir: string = root, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(root, full, out)
    else out.push(path.relative(root, full).split(path.sep).join('/'))
  }
  return out
}

const isTest = (f: string): boolean => /(__tests__|\.test\.|\.spec\.|^tests?\/|\/tests?\/)/.test(f)

function classify(files: string[]): Pick<Context, 'code' | 'appCode' | 'testCode' | 'routes' | 'docs'> {
  const code = files.filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !f.endsWith('.d.ts'))
  return {
    code,
    appCode: code.filter((f) => !isTest(f) && (f.startsWith('src') || f.startsWith('app'))),
    testCode: code.filter(isTest),
    routes: files.filter((f) => /(^|\/)app\/api\/.*route\.(ts|js)$/.test(f)),
    docs: files.filter((f) => f.toLowerCase().endsWith('.md') && !f.includes('/')),
  }
}

function readPackage(read: Context['read']): Pick<Context, 'pkg' | 'scripts' | 'deps'> {
  let raw: unknown = {}
  try {
    raw = JSON.parse(read('package.json'))
  } catch {
    /* no package.json */
  }
  const parsed = PackageSchema.safeParse(raw)
  const pkg = parsed.success ? parsed.data : {}
  return { pkg, scripts: pkg.scripts ?? {}, deps: { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) } }
}

export function loadContext(root: string): Context {
  const read = (rel: string): string => {
    try {
      return fs.readFileSync(path.join(root, rel), 'utf8')
    } catch {
      return ''
    }
  }
  const exists = (rel: string): boolean => fs.existsSync(path.join(root, rel))
  const files = walk(root)
  const groups = classify(files)
  const allDocsText = groups.docs.map((d): [string, string] => [d, read(d)])
  return { root, read, exists, files, ...groups, ...readPackage(read), allDocsText }
}
