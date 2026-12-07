// Runs the project's own commands (lint, typecheck, tests, E2E, build, audit) and records pass or fail.
import { execSync } from 'node:child_process'

function runner(ctx, add) {
  return (dim, name, cmd, level = 'fail') => {
    try {
      execSync(cmd, { cwd: ctx.root, stdio: 'pipe', timeout: 600000 })
      add(dim, name, 'pass')
    } catch (e) {
      const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim().split('\n').slice(-6).join(' | ')
      add(dim, name, level, out || String(e.message))
    }
  }
}

export function runCommands(ctx, add) {
  const run = runner(ctx, add)
  const { scripts } = ctx
  if (scripts.lint)
    run('Code Quality', 'npm run lint passes with zero warnings', 'npm run lint --silent -- --max-warnings 0')
  run('Code Quality', 'typecheck passes', scripts.typecheck ? 'npm run typecheck --silent' : 'npx tsc --noEmit')
  if (scripts.test) run('Testing', 'unit/API tests pass', 'npm test --silent')
  if (scripts['test:e2e']) run('Testing', 'E2E tests pass', 'npm run test:e2e --silent')
  if (scripts.build) run('Code Quality', 'production build passes', 'npm run build --silent')
  run('Security', 'npm audit (high+)', 'npm audit --audit-level=high', 'warn')
}
