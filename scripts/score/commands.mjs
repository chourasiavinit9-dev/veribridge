// Runs the project's own commands (lint, typecheck, tests, E2E, build, audit) and records pass or fail.
import { execSync } from 'node:child_process'

/** How many of a failing command's last output lines the report shows. */
const OUTPUT_TAIL_LINES = 6

function runner(ctx, add) {
  return (dim, name, cmd, level = 'fail') => {
    try {
      execSync(cmd, { cwd: ctx.root, stdio: 'pipe', timeout: 600000 })
      add(dim, name, 'pass')
    } catch (e) {
      const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim().split('\n').slice(-OUTPUT_TAIL_LINES).join(' | ')
      add(dim, name, level, out || String(e.message))
    }
  }
}

/** [script that must exist, dimension, check name, command]; typecheck and audit always run. */
const OPTIONAL = [
  ['lint', 'Code Quality', 'npm run lint passes with zero warnings', 'npm run lint --silent -- --max-warnings 0'],
  ['format:check', 'Code Quality', 'formatting matches Prettier', 'npm run format:check --silent'],
  ['check:unused', 'Code Quality', 'no unused files, exports or dependencies (knip)', 'npm run check:unused --silent'],
]

export function runCommands(ctx, add) {
  const run = runner(ctx, add)
  const { scripts } = ctx
  for (const [script, dim, name, cmd] of OPTIONAL) if (scripts[script]) run(dim, name, cmd)
  run('Code Quality', 'typecheck passes', scripts.typecheck ? 'npm run typecheck --silent' : 'npx tsc --noEmit')
  if (scripts.test) run('Testing', 'unit/API tests pass', 'npm test --silent')
  if (scripts['test:e2e']) run('Testing', 'E2E tests pass', 'npm run test:e2e --silent')
  if (scripts.build) run('Code Quality', 'production build passes', 'npm run build --silent')
  run('Security', 'npm audit (high+)', 'npm audit --audit-level=high', 'warn')
}
