#!/usr/bin/env node
// Hack2Skill pre-submit gate. Usage: node tools/score-check.mts [--static] [--root=DIR]
// Each dimension's checks live in tools/score/; this file only wires them together.
import path from 'node:path'

import { accessibilityChecks } from './score/accessibility.mts'
import { alignmentChecks } from './score/alignment.mts'
import { codeQualityChecks } from './score/code-quality.mts'
import { runCommands } from './score/commands.mts'
import { createResults, loadContext } from './score/context.mts'
import { efficiencyChecks, testingChecks } from './score/efficiency-testing.mts'
import { printReport } from './score/report.mts'
import { securityChecks } from './score/security.mts'

const args = process.argv.slice(2)
const STATIC = args.includes('--static')
const ROOT_FLAG = '--root='
const rootArg = args.find((a) => a.startsWith(ROOT_FLAG))
const ctx = loadContext(path.resolve(rootArg ? rootArg.slice(ROOT_FLAG.length) : process.cwd()))
const { results, add, check, warn } = createResults()

if (!STATIC) runCommands(ctx, add)
for (const checks of [
  codeQualityChecks,
  securityChecks,
  efficiencyChecks,
  testingChecks,
  accessibilityChecks,
  alignmentChecks,
]) {
  checks(ctx, { check, warn })
}
process.exit(printReport(results, STATIC) ? 1 : 0)
