// Shared state for the gate: the files in the repo, readers and the result list.
import fs from 'node:fs'
import path from 'node:path'

const IGNORE = new Set(['node_modules', '.next', '.git', 'dist', 'coverage', '.vercel', 'out', 'build'])
export const DIMS = ['Code Quality', 'Security', 'Efficiency', 'Testing', 'Accessibility', 'Problem Alignment']

export const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
export const list = (items, n = 5) =>
  items.slice(0, n).join('; ') + (items.length > n ? ` ... (+${items.length - n} more)` : '')

export function createResults() {
  const results = []
  const add = (dim, name, status, detail = '') => results.push({ dim, name, status, detail })
  const check = (dim, name, ok, detail = '', level = 'fail') => add(dim, name, ok ? 'pass' : level, ok ? '' : detail)
  return { results, add, check }
}

function walk(root, dir = root, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(root, full, out)
    else out.push(path.relative(root, full).split(path.sep).join('/'))
  }
  return out
}

const isTest = (f) => /(__tests__|\.test\.|\.spec\.|^tests?\/|\/tests?\/)/.test(f)

function classify(files) {
  const code = files.filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !/\.d\.ts$/.test(f))
  return {
    code,
    appCode: code.filter((f) => !isTest(f) && (f.startsWith('src') || f.startsWith('app'))),
    testCode: code.filter(isTest),
    routes: files.filter((f) => /(^|\/)app\/api\/.*route\.(ts|js)$/.test(f)),
    docs: files.filter((f) => /\.md$/i.test(f) && !f.includes('/')),
  }
}

function readPackage(read) {
  let pkg = {}
  try {
    pkg = JSON.parse(read('package.json'))
  } catch {
    /* no package.json */
  }
  return { pkg, scripts: pkg.scripts ?? {}, deps: { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) } }
}

export function loadContext(root) {
  const read = (rel) => {
    try {
      return fs.readFileSync(path.join(root, rel), 'utf8')
    } catch {
      return ''
    }
  }
  const exists = (rel) => fs.existsSync(path.join(root, rel))
  const files = walk(root)
  const groups = classify(files)
  const allDocsText = groups.docs.map((d) => [d, read(d)])
  return { root, read, exists, files, ...groups, ...readPackage(read), allDocsText }
}
