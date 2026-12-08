// Runs the project's own commands (lint, format, unused code, typecheck, tests, E2E, build, audit).
import { execSync } from 'node:child_process'

import type { Add, Context, Dimension, Status } from './context.mts'

/** How many of a failing command's last output lines the report shows. */
const OUTPUT_TAIL_LINES = 6
const COMMAND_TIMEOUT_MS = 600_000

type Run = (dim: Dimension, name: string, cmd: string, failure?: Status) => void

/** The tail of a failed command's output, or its error message. */
function failureText(error: unknown): string {
  const output = typeof error === 'object' && error !== null ? error : {}
  const stdout = 'stdout' in output ? String(output.stdout ?? '') : ''
  const stderr = 'stderr' in output ? String(output.stderr ?? '') : ''
  const tail = `${stdout}${stderr}`.trim().split('\n').slice(-OUTPUT_TAIL_LINES).join(' | ')
  return tail || (error instanceof Error ? error.message : String(error))
}

function runner(ctx: Context, add: Add): Run {
  return (dim, name, cmd, failure = 'fail') => {
    try {
      execSync(cmd, { cwd: ctx.root, stdio: 'pipe', timeout: COMMAND_TIMEOUT_MS })
      add(dim, name, 'pass')
    } catch (error) {
      add(dim, name, failure, failureText(error))
    }
  }
}

/** [script that must exist, dimension, check name, command]; typecheck and audit always run. */
const OPTIONAL: ReadonlyArray<readonly [string, Dimension, string, string]> = [
  ['lint', 'Code Quality', 'npm run lint passes with zero warnings', 'npm run lint --silent -- --max-warnings 0'],
  ['format:check', 'Code Quality', 'formatting matches Prettier', 'npm run format:check --silent'],
  [
    'check:unused',
    'Code Quality',
    'no unused files, exports, packages or CSS classes',
    'npm run check:unused --silent',
  ],
  ['check:exports', 'Code Quality', 'every export is used by another file', 'npm run check:exports --silent'],
  ['check:links', 'Problem Alignment', 'every relative Markdown link resolves', 'npm run check:links --silent'],
]

export function runCommands(ctx: Context, add: Add): void {
  const run = runner(ctx, add)
  const { scripts } = ctx
  for (const [script, dim, name, cmd] of OPTIONAL) if (scripts[script]) run(dim, name, cmd)
  run('Code Quality', 'typecheck passes', scripts.typecheck ? 'npm run typecheck --silent' : 'npx tsc --noEmit')
  if (scripts.test) run('Testing', 'unit/API tests pass', 'npm test --silent')
  if (scripts['test:e2e']) run('Testing', 'E2E tests pass', 'npm run test:e2e --silent')
  if (scripts.build) run('Code Quality', 'production build passes', 'npm run build --silent')
  if (scripts.build && scripts['smoke:build'])
    run('Efficiency', 'build smoke test and first-load budget pass', 'npm run smoke:build --silent')
  run('Security', 'npm audit (high+)', 'npm audit --audit-level=high', 'warn')
}
