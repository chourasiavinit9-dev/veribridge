/**
 * Mutation check: breaks one safety rule at a time, runs the unit tests, and fails if any break goes unnoticed.
 * Each file is restored right after its run. Slow (one test run per rule), so it is run by hand, not in CI.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { z } from 'zod'

interface Mutation {
  rule: string
  file: string
  find: string
  replace: string
}

const MUTATIONS: readonly Mutation[] = [
  {
    rule: 'Clinical emergency rule: chest pain',
    file: 'src/lib/adapters/clinical/emergency.ts',
    find: String.raw`/\bchest (pain|pressure|tightness)\b/i`,
    replace: String.raw`/\bchestx (pain|pressure|tightness)\b/i`,
  },
  {
    rule: 'Civic emergency rule: road accident with injured people',
    file: 'src/lib/adapters/civic/emergency.ts',
    find: '    roadInjury: true,\n    pattern: new RegExp(',
    replace: '    roadInjury: true,\n    pattern: /a^/ || new RegExp(',
  },
  {
    rule: 'The emergency floor decides the status and cannot be downgraded',
    file: 'src/lib/core/pipeline.ts',
    find: "  if (floor.emergency) return 'emergency'",
    replace: "  if (false && floor.emergency) return 'emergency'",
  },
  {
    rule: 'The breaker trips on low gate confidence',
    file: 'src/lib/core/breaker.ts',
    find: 'const lowConfidence = gate.confidence < GATE_CONFIDENCE_THRESHOLD',
    replace: 'const lowConfidence = gate.confidence < 0',
  },
  {
    rule: 'The breaker trips on a suspected prompt injection',
    file: 'src/lib/core/breaker.ts',
    find: 'gate.probability >= INJECTION_PROBABILITY_THRESHOLD',
    replace: 'gate.probability > 1',
  },
  {
    rule: 'Dispatch artifacts are withheld when the breaker trips',
    file: 'src/lib/core/pipeline.ts',
    find: 'const artifacts = stage.tripped ? {} : draft.artifacts',
    replace: 'const artifacts = draft.artifacts',
  },
  {
    rule: 'Drug interactions match in either order',
    file: 'src/lib/adapters/clinical/drugs.ts',
    find: 'return (first === a && second === b) || (first === b && second === a)',
    replace: 'return first === a && second === b',
  },
  {
    rule: 'The air advisory starts at CPCB "Poor" (201)',
    file: 'src/lib/adapters/clinical/actions.ts',
    find: '< CPCB_POOR_FROM) return []',
    replace: '< CPCB_POOR_FROM + 1) return []',
  },
  {
    rule: 'IMD heavy rain starts at 64.5 mm',
    file: 'src/lib/adapters/civic/weather.ts',
    find: 'const heavy = weather.maxRainMm >= WEATHER_THRESHOLDS.HEAVY_RAIN_MM',
    replace: 'const heavy = weather.maxRainMm > WEATHER_THRESHOLDS.HEAVY_RAIN_MM',
  },
  {
    rule: 'A packet signature must verify',
    file: 'src/lib/adapters/clinical/packet.ts',
    find: '    if (!valid) return undefined',
    replace: '    if (!valid && valid) return undefined',
  },
  {
    rule: 'The ledger hash chain is checked',
    file: 'src/lib/core/ledger.ts',
    find: 'entry.hash !== entryHash(previous, index, entry)',
    replace: "entry.hash === 'never'",
  },
  {
    rule: 'Only transient model errors fall back to the next model',
    file: 'src/lib/ai/fallback.ts',
    find: '      if (!isTransient(error) || deadline.aborted) throw error\n      logger',
    replace: '      if (deadline.aborted) throw error\n      logger',
  },
]

const VITEST = 'node_modules/vitest/vitest.mjs'
/** Width of the failing-test count column in the report. */
const COUNT_WIDTH = 3
const REPORT = path.join(tmpdir(), 'veribridge-mutation-report.json')

const ReportSchema = z.object({
  testResults: z.array(z.object({ assertionResults: z.array(z.object({ fullName: z.string(), status: z.string() })) })),
})

/** Full names of the tests that failed in one run of the unit suite. */
function failingTests(): string[] {
  try {
    execFileSync(process.execPath, [VITEST, 'run', '--reporter=json', `--outputFile=${REPORT}`], { stdio: 'ignore' })
  } catch {
    // A failing run is the expected outcome; the report says which tests failed.
  }
  const report = ReportSchema.parse(JSON.parse(readFileSync(REPORT, 'utf8')))
  rmSync(REPORT, { force: true })
  return report.testResults.flatMap((file) =>
    file.assertionResults.filter((test) => test.status === 'failed').map((test) => test.fullName),
  )
}

/** Applies one mutation, runs the tests, and always restores the file. */
function caughtBy(mutation: Mutation): string[] {
  const original = readFileSync(mutation.file, 'utf8')
  if (original.split(mutation.find).length !== 2) throw new Error(`"${mutation.rule}": code to break not found once`)
  try {
    writeFileSync(mutation.file, original.replace(mutation.find, mutation.replace))
    return failingTests()
  } finally {
    writeFileSync(mutation.file, original)
  }
}

const survivors = MUTATIONS.filter((mutation) => {
  const failed = caughtBy(mutation)
  console.log(`${String(failed.length).padStart(COUNT_WIDTH)} failing  ${mutation.rule}`)
  if (failed[0] !== undefined) console.log(`           first: ${failed[0]}`)
  return failed.length === 0
})
console.log(`${MUTATIONS.length - survivors.length} of ${MUTATIONS.length} broken rules caught by a failing test.`)
process.exitCode = survivors.length === 0 ? 0 : 1
