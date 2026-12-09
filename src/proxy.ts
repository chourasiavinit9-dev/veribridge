// Gives every page view its own Content Security Policy nonce.

import { type NextRequest, NextResponse } from 'next/server'

import { newNonce, pageContentSecurityPolicy } from './lib/http/contentSecurityPolicy'

/**
 * Gives every page view its own CSP nonce. Next.js reads the policy from the forwarded request headers and puts the
 * nonce on the scripts and styles it renders; the browser gets the same policy on the response.
 */
export function proxy(request: NextRequest): NextResponse {
  const policy = pageContentSecurityPolicy(newNonce(), process.env.NODE_ENV === 'development')
  const headers = new Headers(request.headers)
  headers.set('Content-Security-Policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

/** Pages only: API routes answer JSON under their own strict policy (next.config.mjs), and static files need none. */
export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|icon.svg|manifest.webmanifest).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
