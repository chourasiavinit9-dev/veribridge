// Shared wrapper for every POST route.

import 'server-only'

import { randomUUID } from 'node:crypto'

import { type NextRequest, NextResponse } from 'next/server'
import type { z } from 'zod'

import { API_ERRORS, HTTP_STATUS, LIMITS } from '@/lib/constants'
import { logger } from '@/lib/logger'

import { clientKey, RateLimiter } from './rateLimit'

interface RouteContext {
  body: unknown
  requestId: string
}

type Handler = (routeContext: RouteContext) => Promise<NextResponse>

const requestRateLimiter = new RateLimiter()

function errorResponse(status: number, error: string, requestId: string): NextResponse {
  return NextResponse.json({ error, requestId }, { status, headers: { 'Cache-Control': 'no-store' } })
}

interface FieldIssue {
  path: PropertyKey[]
  message: string
}

/** Field paths and messages from a failed Zod parse, without Zod's internal codes. */
export function fieldIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({ path: issue.path, message: issue.message }))
}

/** The 400 every route returns for invalid input. The failing fields are listed only when a route passes them. */
export function validationError(requestId: string, issues?: FieldIssue[]): NextResponse {
  const body =
    issues === undefined
      ? { error: API_ERRORS.VALIDATION, requestId }
      : { error: API_ERRORS.VALIDATION, issues, requestId }
  return NextResponse.json(body, { status: HTTP_STATUS.BAD_REQUEST })
}

async function readBody(
  req: NextRequest,
): Promise<{ ok: true; body: unknown } | { ok: false; status: number; error: string }> {
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > LIMITS.MAX_BODY_BYTES)
    return { ok: false, status: HTTP_STATUS.PAYLOAD_TOO_LARGE, error: API_ERRORS.PAYLOAD_TOO_LARGE }
  const raw = await req.text()
  if (raw.length > LIMITS.MAX_BODY_BYTES)
    return { ok: false, status: HTTP_STATUS.PAYLOAD_TOO_LARGE, error: API_ERRORS.PAYLOAD_TOO_LARGE }
  try {
    const body: unknown = JSON.parse(raw)
    return { ok: true, body }
  } catch {
    return { ok: false, status: HTTP_STATUS.BAD_REQUEST, error: API_ERRORS.BAD_JSON }
  }
}

/** One wrapper for every mutating route: rate limit, body size, JSON parsing and generic error shaping. */
export function secureRoute(handler: Handler): (req: NextRequest) => Promise<NextResponse> {
  return async (req) => {
    const requestId = randomUUID()
    if (!requestRateLimiter.allow(clientKey(req.headers)))
      return errorResponse(HTTP_STATUS.TOO_MANY_REQUESTS, API_ERRORS.RATE_LIMITED, requestId)
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return errorResponse(HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE, API_ERRORS.UNSUPPORTED_MEDIA_TYPE, requestId)
    }
    const parsed = await readBody(req)
    if (!parsed.ok) return errorResponse(parsed.status, parsed.error, requestId)
    try {
      const response = await handler({ body: parsed.body, requestId })
      response.headers.set('Cache-Control', 'no-store')
      response.headers.set('X-Request-Id', requestId)
      return response
    } catch (error) {
      logger.error('route_failed', { requestId, error })
      return errorResponse(HTTP_STATUS.INTERNAL, API_ERRORS.INTERNAL, requestId)
    }
  }
}
