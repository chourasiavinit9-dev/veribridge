import 'server-only'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyPacket } from '@/lib/adapters/clinical/packet'
import { API_ERRORS } from '@/lib/constants'
import { secureRoute } from '@/lib/http/secureRoute'

export const runtime = 'nodejs'

const VerifyRequestSchema = z.object({
  packet: z.string().min(1).max(4000),
  publicKey: z.string().min(1).max(400),
})

/** Clinician-side check: is this packet unmodified and signed by the given key? Reveals nothing beyond validity metadata. */
export const POST = secureRoute(async ({ body, requestId }) => {
  const parsed = VerifyRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: API_ERRORS.VALIDATION, requestId }, { status: 400 })
  }
  const payload = verifyPacket(parsed.data.packet, parsed.data.publicKey)
  return NextResponse.json({ valid: payload !== undefined, issuedAt: payload?.iat ?? null, keyId: payload?.kid ?? null, requestId })
})
