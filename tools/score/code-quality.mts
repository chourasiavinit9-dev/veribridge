import { type Checks, type Context, list, stripComments } from './context.mts'
import { longFunctions } from './function-length.mts'

const CQ = 'Code Quality'
const HUGE_FUNCTION_LINES = 40
const MAX_FILE_LINES = 300
const ANY = /(:\s*any\b|\bas\s+any\b|<any(\[\])?>|\bany\[\]|Array<any>|Record<[^,>]+,\s*any>|Promise<any>)/g

function configChecks(ctx: Context, { check, warn }: Checks): void {
  const tsconfig = ctx.read('tsconfig.json')
  check(CQ, 'tsconfig strict: true', /"strict"\s*:\s*true/.test(tsconfig), 'enable "strict": true')
  const unused = /"noUnusedLocals"\s*:\s*true/.test(tsconfig)
  warn(CQ, 'noUnusedLocals enabled', unused, 'enable noUnusedLocals + noUnusedParameters')
  const realLint = !!ctx.scripts.lint && !/^\s*tsc\b/.test(ctx.scripts.lint)
  check(
    CQ,
    'lint script is a real linter (not tsc)',
    realLint,
    'make "lint" run ESLint/Oxlint; keep tsc as "typecheck"',
  )
  const anyHits = []
  for (const f of ctx.appCode) {
    const n = (stripComments(ctx.read(f)).match(ANY) ?? []).length
    if (n) anyHits.push(`${f}(${n})`)
  }
  check(CQ, 'zero `any` in app code', anyHits.length === 0, `${anyHits.length} files use any: ${list(anyHits)}`)
}

function sizeChecks(ctx: Context, { check, warn }: Checks): void {
  const longFns = longFunctions(ctx)
  const huge = longFns.filter((x) => x.len > HUGE_FUNCTION_LINES)
  const describe = (items: ReadonlyArray<{ at: string; len: number }>): string =>
    list(items.map((x) => `${x.at}=${x.len}`))
  check(CQ, 'no function > 40 lines', huge.length === 0, `${huge.length} functions: ${describe(huge)}`)
  const detail = `${longFns.length} functions exceed 25 lines: ${describe(longFns)}`
  warn(CQ, 'functions <= 25 lines (heuristic)', longFns.length === 0, detail)
  const bigFiles = ctx.appCode.filter((f) => ctx.read(f).split('\n').length > MAX_FILE_LINES)
  check(CQ, 'no source file > 300 lines', bigFiles.length === 0, `${bigFiles.length} files: ${list(bigFiles)}`)
  const constants = ctx.code.some((f) => /(^|\/)constants(\/index)?\.(ts|js)$/.test(f))
  warn(CQ, 'constants module exists', constants, 'add src/lib/constants.ts')
  const types = ctx.code.some((f) => /(^|\/)types(\/index)?\.(ts|d\.ts)$/.test(f))
  warn(CQ, 'types module exists', types, 'add src/lib/types')
}

export function codeQualityChecks(ctx: Context, checks: Checks): void {
  configChecks(ctx, checks)
  sizeChecks(ctx, checks)
}
