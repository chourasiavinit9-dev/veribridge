import 'server-only'

import { NextResponse } from 'next/server'

import { API_ERRORS } from '@/lib/constants'
import { verifyHandoff } from '@/lib/core/service'
import { VerifyRequestSchema } from '@/lib/core/types'
import { secureRoute } from '@/lib/http/secureRoute'

export const runtime = 'nodejs'

/**
 * Clinician-side check: is this packet unmodified and signed by the given key? Reveals nothing beyond validity
 * metadata.
 */
export const POST = secureRoute(async ({ body, requestId }) => {
  const parsed = VerifyRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: API_ERRORS.VALIDATION, requestId }, { status: 400 })
  }
  return NextResponse.json({ ...verifyHandoff(parsed.data), requestId })
})
