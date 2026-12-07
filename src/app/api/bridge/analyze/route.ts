import 'server-only'

import { NextResponse } from 'next/server'

import { API_ERRORS } from '@/lib/constants'
import { analyze } from '@/lib/core/service'
import { AnalyzeRequestSchema, PlanSchema } from '@/lib/core/types'
import { secureRoute } from '@/lib/http/secureRoute'

export const runtime = 'nodejs'
/** Seconds; covers the model deadline plus public-data lookups on serverless hosts. */
export const maxDuration = 60

export const POST = secureRoute(async ({ body, requestId }) => {
  const parsed = AnalyzeRequestSchema.safeParse(body)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message }))
    return NextResponse.json({ error: API_ERRORS.VALIDATION, issues, requestId }, { status: 400 })
  }
  const plan = PlanSchema.parse(await analyze(parsed.data))
  return NextResponse.json({ plan, requestId })
})
