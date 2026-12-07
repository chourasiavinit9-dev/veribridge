import { type Checks, type Context, list } from './context.mts'

const A11Y = 'Accessibility'

function layoutChecks(ctx: Context, { check }: Checks): void {
  const layout = ctx.files.find((f) => /(^|\/)app\/layout\.(tsx|jsx)$/.test(f))
  const lt = layout ? ctx.read(layout) : ''
  check(A11Y, 'layout: html lang', /<html[^>]*\blang=/.test(lt), 'set <html lang="en">')
  check(A11Y, 'layout: skip-to-content link', /#main-content|skip to/i.test(lt), 'add skip link as first element')
  const main = /<main\b/.test(lt) || ctx.appCode.some((f) => /<main\b/.test(ctx.read(f)))
  check(A11Y, 'layout/page: <main> landmark', main, 'add <main id="main-content">')
}

function markupChecks(ctx: Context, { check, warn }: Checks): void {
  const uiText = ctx.appCode
    .filter((f) => /\.(tsx|jsx)$/.test(f))
    .map(ctx.read)
    .join('\n')
  check(A11Y, 'aria-live regions', /aria-live=/.test(uiText), 'add aria-live to dynamic/AI output')
  check(A11Y, 'role="alert" on errors', /role=["']alert["']/.test(uiText), 'add role="alert" to errors')
  check(A11Y, 'role="status" on loading', /role=["']status["']/.test(uiText), 'add role="status" to loading states')
  const noAlt = (uiText.match(/<img\b(?![^>]*\balt=)/g) ?? []).length
  check(A11Y, 'every <img> has alt', noAlt === 0, `${noAlt} <img> without alt`)
  const removesOutline = (l: string): boolean => /outline-none|outline:\s*none/.test(l) && !/focus/.test(l)
  const bareOutline = uiText.split('\n').filter(removesOutline).length
  const outlineDetail = `${bareOutline} lines remove outline without a focus style`
  warn(A11Y, 'no outline removal without focus style', bareOutline === 0, outlineDetail)
}

function docChecks(ctx: Context, { check, warn }: Checks): void {
  check(A11Y, 'ACCESSIBILITY.md exists', ctx.exists('ACCESSIBILITY.md'), 'document what was implemented and audited')
  const aaa = ctx.allDocsText.filter(([, t]) => /WCAG\s*2\.\d\s*AAA/i.test(t)).map(([d]) => d)
  const detail = `AAA claimed in ${list(aaa)} - claim AA unless audited`
  warn(A11Y, 'no unsupported WCAG AAA claim', aaa.length === 0, detail)
}

export function accessibilityChecks(ctx: Context, checks: Checks): void {
  layoutChecks(ctx, checks)
  markupChecks(ctx, checks)
  docChecks(ctx, checks)
}
