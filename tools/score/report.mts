import { DIMS, type Result } from './context.mts'

const ICON: Record<Result['status'], string> = { pass: 'OK  ', fail: 'FAIL', warn: 'WARN' }

function statusLabel(failures: number, warnings: number): string {
  if (failures) return 'FAIL'
  return warnings ? 'PASS with warnings' : 'PASS'
}

function resultLine(result: Result): string {
  const detail = result.detail ? `\n     ${result.detail}` : ''
  return `${ICON[result.status]} ${result.name}${detail}`
}

function printDimension(dim: string, rows: readonly Result[]): { f: number; w: number } {
  const f = rows.filter((r) => r.status === 'fail').length
  const w = rows.filter((r) => r.status === 'warn').length
  console.log(`\n== ${dim}  [${statusLabel(f, w)}]`)
  for (const r of rows) console.log(resultLine(r))
  return { f, w }
}

/** Prints the results per dimension and returns the number of failures. */
export function printReport(results: readonly Result[], isStatic: boolean): number {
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
  const mode = isStatic ? '(static mode: lint/test/build/audit skipped)\n' : ''
  console.log(`\n${mode}Gate: ${fails} failing, ${warns} warnings.`)
  console.log('Fix every failure, then clear the warnings in the Judge Pass before submitting.')
  return fails
}
