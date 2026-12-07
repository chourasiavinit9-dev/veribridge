import { createHash } from 'node:crypto'

import type { LEDGER_SOURCES } from '../constants'
import type { LedgerEntry } from './types'

type Source = (typeof LEDGER_SOURCES)[number]

const GENESIS = 'genesis'

/** Append-only, hash-chained record of every pipeline decision (the "glass box" shown to users and judges). */
export class Ledger {
  private readonly entries: LedgerEntry[] = []

  record(stage: string, source: Source, ok: boolean, detail: string): void {
    const previous = this.entries.at(-1)?.hash ?? GENESIS
    const index = this.entries.length
    const hash = createHash('sha256').update(`${previous}|${index}|${stage}|${source}|${ok}|${detail}`).digest('hex')
    this.entries.push({ index, stage, source, ok, detail, hash })
  }

  snapshot(): LedgerEntry[] {
    return this.entries.map((entry) => ({ ...entry }))
  }
}

/** Recomputes the chain; false means an entry was edited, removed or reordered after the fact. */
export function verifyLedger(entries: readonly LedgerEntry[]): boolean {
  let previous = GENESIS
  for (const [index, entry] of entries.entries()) {
    const expected = createHash('sha256')
      .update(`${previous}|${index}|${entry.stage}|${entry.source}|${entry.ok}|${entry.detail}`)
      .digest('hex')
    if (entry.index !== index || entry.hash !== expected) return false
    previous = entry.hash
  }
  return true
}
