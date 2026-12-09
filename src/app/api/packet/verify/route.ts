// POST /api/packet/verify: checks a signed handoff packet against a public key.

import 'server-only'

import { NextResponse } from 'next/server'

import { VerifyRequestSchema } from '@/lib/core/bridgeSchemas'
import { verifyHandoff } from '@/lib/core/bridgeService'
import { secureRoute, validationError } from '@/lib/http/secureRoute'

export const runtime = 'nodejs'

/**
 * Clinician-side check: is this packet unmodified and signed by the given key? Reveals nothing beyond validity
 * metadata.
 */
export const POST = secureRoute(async ({ body, requestId }) => {
  const parsed = VerifyRequestSchema.safeParse(body)
  if (!parsed.success) return validationError(requestId)
  return NextResponse.json({ ...verifyHandoff(parsed.data), requestId })
})
