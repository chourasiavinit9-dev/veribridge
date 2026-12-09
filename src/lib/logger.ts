// Structured server-side logging that never reaches a client.

import 'server-only'

type Fields = Record<string, unknown>

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error'
}

/** Structured server-side logging. Error detail stays here and is never returned to clients. */
export const logger = {
  info(event: string, fields: Fields = {}): void {
    process.stdout.write(`${JSON.stringify({ level: 'info', event, ...fields })}\n`)
  },
  error(event: string, fields: Fields & { error?: unknown } = {}): void {
    const { error, ...rest } = fields
    const described = error === undefined ? undefined : describe(error)
    process.stderr.write(`${JSON.stringify({ level: 'error', event, ...rest, error: described })}\n`)
  },
}
