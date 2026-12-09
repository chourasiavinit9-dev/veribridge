// POST /api/bridge/analyze: turns one messy input into a plan.

import 'server-only'

import { NextResponse } from 'next/server'

import { AnalyzeRequestSchema, PlanSchema } from '@/lib/core/bridgeSchemas'
import { analyze } from '@/lib/core/bridgeService'
import { fieldIssues, secureRoute, validationError } from '@/lib/http/secureRoute'

export const runtime = 'nodejs'
/** Seconds; covers the model deadline plus public-data lookups on serverless hosts. */
export const maxDuration = 60

export const POST = secureRoute(async ({ body, requestId }) => {
  const parsed = AnalyzeRequestSchema.safeParse(body)
  if (!parsed.success) return validationError(requestId, fieldIssues(parsed.error))
  const plan = PlanSchema.parse(await analyze(parsed.data))
  return NextResponse.json({ plan, requestId })
})
