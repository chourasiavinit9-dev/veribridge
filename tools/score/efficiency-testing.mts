import { type Checks, type Context, list } from './context.mts'

const EFF = 'Efficiency'
const TST = 'Testing'
const MIN_TEST_CASES = 25
const TAUT = /expect\(\s*-?[\d.]+\s*\)\s*\.\s*(toBe|toEqual|toBeGreaterThan(OrEqual)?|toBeLessThan(OrEqual)?)\(/

export function efficiencyChecks(ctx: Context, { check, warn }: Checks): void {
  const aiFiles = ctx.appCode.filter((f) => /gemini|genai|generativeai|generateContent/i.test(ctx.read(f)))
  const cached = aiFiles.length === 0 || aiFiles.some((f) => /cache/i.test(ctx.read(f)))
  check(EFF, 'AI results cached', cached, 'cache AI results by content hash')
  const lazy = ctx.appCode.some((f) => /dynamic\(|React\.lazy|lazy\(/.test(ctx.read(f)))
  warn(EFF, 'lazy loading for heavy UI', lazy, 'use next/dynamic for heavy components')
  check(EFF, 'EFFICIENCY.md exists', ctx.exists('EFFICIENCY.md'), 'document caching, bundle and query strategy')
}

function testQualityChecks(ctx: Context, { check, warn }: Checks): void {
  const cases = ctx.testCode.reduce((n, f) => n + (ctx.read(f).match(/\b(it|test)\(/g) ?? []).length, 0)
  warn(TST, 'at least 25 test cases', cases >= MIN_TEST_CASES, `only ${cases} cases found`)
  const tautFiles = ctx.testCode.filter((f) => TAUT.test(ctx.read(f)))
  const tautDetail = `assertions on literals in: ${list(tautFiles)}`
  check(TST, 'no tautological tests (expect(literal)...)', tautFiles.length === 0, tautDetail)
  const axeDep = Object.keys(ctx.deps).some((d) => /axe/.test(d))
  const usesAxe = (f: string): boolean =>
    /axe/i.test(ctx.read(f)) && /(AxeBuilder|toHaveNoViolations|axe\()/.test(ctx.read(f))
  const axeUsed = ctx.testCode.some(usesAxe)
  check(
    TST,
    'real axe accessibility test',
    axeDep && axeUsed,
    'add @axe-core/playwright or vitest-axe and assert zero violations',
  )
}

function testSetupChecks(ctx: Context, { check, warn }: Checks): void {
  const e2e = ctx.files.some((f) => /^playwright\.config\./.test(f) || /^cypress\.config\./.test(f))
  warn(TST, 'E2E config present', e2e, 'add Playwright with happy + failure paths')
  const ci = ctx.files
    .filter((f) => /^\.github\/workflows\/.*\.ya?ml$/.test(f))
    .map(ctx.read)
    .join('\n')
  const ciOk = /lint/.test(ci) && /test/.test(ci) && /build/.test(ci)
  check(TST, 'CI runs lint + test + build', ciOk, 'add .github/workflows with lint, test, build')
  check(TST, 'TESTING.md exists', ctx.exists('TESTING.md'), 'document commands and coverage limits')
}

export function testingChecks(ctx: Context, checks: Checks): void {
  testQualityChecks(ctx, checks)
  testSetupChecks(ctx, checks)
}
