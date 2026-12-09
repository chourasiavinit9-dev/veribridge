// Turns off Zod's code generation, which the page security policy forbids.

import { z } from 'zod'

/**
 * Zod compiles its fastest parsers with `new Function`, which the page's CSP forbids (it has no 'unsafe-eval').
 * Jitless mode skips even the attempt, so the browser reports no CSP issue; every parse gives the same result.
 * Imported first by `bridgeSchemas.ts`, the module every schema user loads, so it runs before any parse.
 */
z.config({ jitless: true })
