import { list } from './context.mjs'

const ALN = 'Problem Alignment'
const REQUIRED = [
  'README.md',
  'ARCHITECTURE.md',
  'SECURITY.md',
  'TESTING.md',
  'CODE_QUALITY.md',
  'EFFICIENCY.md',
  'ACCESSIBILITY.md',
  'API_DOCS.md',
]
const ABS = /file:\/\/|\b[A-Za-z]:\\[A-Za-z]|\]\([A-Za-z]:\/|\/Users\/[a-z]|\/home\/[a-z]/i
const GSERV = [
  ['BigQuery', /bigquery/i],
  ['Secret Manager', /secret-?manager/i],
  ['Cloud Logging', /@google-cloud\/logging/i],
  ['Firebase Analytics', /firebase\/analytics|getAnalytics/i],
]
const major = (v) => (String(v ?? '').match(/\d+/) ?? [])[0]

function docPresenceChecks(ctx, check) {
  const missingDocs = REQUIRED.filter((d) => !ctx.exists(d))
  check(ALN, 'per-criterion docs present', missingDocs.length === 0, `missing: ${missingDocs.join(', ')}`)
  const matrix = ctx.exists('REQUIREMENTS.md') || ctx.exists('PROBLEM_ALIGNMENT.md')
  check(
    ALN,
    'traceability matrix (REQUIREMENTS/PROBLEM_ALIGNMENT)',
    matrix,
    'add requirement -> feature -> file -> test matrix',
  )
  const liveUrl = /https?:\/\/(?!github\.com|img\.shields\.io|shields\.io)[^\s)]+/.test(ctx.read('README.md'))
  check(ALN, 'README has live demo URL', liveUrl, 'add the deployed URL', 'warn')
  const absDocs = ctx.allDocsText.filter(([, t]) => ABS.test(t)).map(([d]) => d)
  check(ALN, 'no absolute local paths in docs', absDocs.length === 0, `local paths in: ${list(absDocs)}`)
}

const driftIn = (ctx, pattern, expected) =>
  ctx.allDocsText.filter(([, t]) => [...t.matchAll(pattern)].some((m) => m[1] !== expected)).map(([d]) => d)

function versionChecks(ctx, check) {
  const nextMajor = major(ctx.deps.next)
  if (nextMajor) {
    const drift = driftIn(ctx, /Next\.?js\s*v?(\d{2})\b/gi, nextMajor)
    check(ALN, `docs match Next.js ${nextMajor}`, drift.length === 0, `stale Next.js version in: ${list(drift)}`)
  }
  const nodeMajor = major(ctx.pkg.engines?.node)
  if (nodeMajor) {
    const drift = driftIn(ctx, /Node(?:\.js)?\s*v?(\d{2})\b/gi, nodeMajor)
    check(ALN, `docs match Node ${nodeMajor}`, drift.length === 0, `Node version differs in: ${list(drift)}`, 'warn')
  }
}

function claimChecks(ctx, check) {
  const usesToken = ctx.appCode.some((f) => /verifyIdToken/.test(ctx.read(f)))
  const stalePin = ctx.allDocsText.filter(([, t]) => /passcode|\bPIN\b/i.test(t)).map(([d]) => d)
  if (usesToken) {
    const detail = `still mention passcode/PIN: ${list(stalePin)}`
    check(ALN, 'docs do not describe a retired PIN/passcode scheme', stalePin.length === 0, detail, 'warn')
  }
  const readme = ctx.read('README.md')
  const everything = ctx.appCode.map(ctx.read).join('\n') + JSON.stringify(ctx.deps)
  const overclaims = GSERV.filter(([n, re]) => new RegExp(n, 'i').test(readme) && !re.test(everything)).map(([n]) => n)
  if (!ctx.exists('Dockerfile') && /Cloud Run/i.test(readme)) overclaims.push('Cloud Run')
  const detail = `claimed but not found in code: ${overclaims.join(', ')}`
  check(ALN, 'README claims only Google services that are used', overclaims.length === 0, detail)
}

export function alignmentChecks(ctx, check) {
  docPresenceChecks(ctx, check)
  versionChecks(ctx, check)
  claimChecks(ctx, check)
}
