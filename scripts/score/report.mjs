import { DIMS } from './context.mjs'

const ICON = { pass: 'OK  ', fail: 'FAIL', warn: 'WARN' }

function printDimension(dim, rows) {
  const f = rows.filter((r) => r.status === 'fail').length
  const w = rows.filter((r) => r.status === 'warn').length
  console.log(`\n== ${dim}  [${f ? 'FAIL' : w ? 'PASS with warnings' : 'PASS'}]`)
  for (const r of rows) console.log(`${ICON[r.status]} ${r.name}${r.detail ? `\n     ${r.detail}` : ''}`)
  return { f, w }
}

/** Prints the results per dimension and returns the number of failures. */
export function printReport(results, isStatic) {
  let fails = 0
  let warns = 0
  for (const dim of DIMS) {
    const { f, w } = printDimension(
      dim,
      results.filter((r) => r.dim === dim),
    )
    fails += f
    warns += w
  }
  console.log(
    `\n${isStatic ? '(static mode: lint/test/build/audit skipped)\n' : ''}Gate: ${fails} failing, ${warns} warnings.`,
  )
  console.log('Fix every failure, then clear the warnings in the Judge Pass before submitting.')
  return fails
}
