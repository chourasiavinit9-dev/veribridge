// GET /api/adapters: the input types a client can offer.

import 'server-only'

import { NextResponse } from 'next/server'

import { listAdapters } from '@/lib/core/adapterRegistry'

export const runtime = 'nodejs'

export function GET(): NextResponse {
  return NextResponse.json({ adapters: listAdapters() }, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
