#!/usr/bin/env node
// Hack2Skill pre-submit gate. Usage: node scripts/score-check.mjs [--static] [--root=DIR]
// Each dimension's checks live in scripts/score/; this file only wires them together.
import path from 'node:path'

import { accessibilityChecks } from './score/accessibility.mjs'
import { alignmentChecks } from './score/alignment.mjs'
import { codeQualityChecks } from './score/code-quality.mjs'
import { runCommands } from './score/commands.mjs'
import { createResults, loadContext } from './score/context.mjs'
import { efficiencyChecks, testingChecks } from './score/efficiency-testing.mjs'
import { printReport } from './score/report.mjs'
import { securityChecks } from './score/security.mjs'

const args = process.argv.slice(2)
const STATIC = args.includes('--static')
const ROOT_FLAG = '--root='
const rootArg = args.find((a) => a.startsWith(ROOT_FLAG))
const ctx = loadContext(path.resolve(rootArg ? rootArg.slice(ROOT_FLAG.length) : process.cwd()))
const { results, add, check } = createResults()

if (!STATIC) runCommands(ctx, add)
for (const checks of [
  codeQualityChecks,
  securityChecks,
  efficiencyChecks,
  testingChecks,
  accessibilityChecks,
  alignmentChecks,
]) {
  checks(ctx, check)
}
process.exit(printReport(results, STATIC) ? 1 : 0)
