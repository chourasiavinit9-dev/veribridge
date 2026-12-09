// Builds the page Content Security Policy and the nonce it uses.

/**
 * Content Security Policy for pages. Scripts and styles run only with this request's nonce, which Next.js adds to
 * every tag it renders, so markup injected into the page cannot execute. `'strict-dynamic'` lets those trusted
 * scripts load the app's own chunks. Development adds `'unsafe-eval'`, which React uses only for dev-time error
 * stacks; production has no `'unsafe-*'` source at all.
 */
export function pageContentSecurityPolicy(nonce: string, development: boolean): string {
  const scriptSources = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(development ? ["'unsafe-eval'"] : [])]
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

/** A fresh, unguessable nonce for one response. */
export const newNonce = (): string => btoa(crypto.randomUUID())
