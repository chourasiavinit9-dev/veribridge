// The hash-chained record of every pipeline step.

import { createHash } from 'node:crypto'

import type { LEDGER_SOURCES } from '@/lib/constants'

import type { LedgerEntry } from './bridgeSchemas'

/** One decision to record: which stage made it, what kind of source it rests on, whether it passed, and why. */
export interface LedgerNote {
  stage: string
  source: (typeof LEDGER_SOURCES)[number]
  ok: boolean
  detail: string
}

const GENESIS = 'genesis'

export function ledgerNote(stage: string, source: LedgerNote['source'], ok: boolean, detail: string): LedgerNote {
  return { stage, source, ok, detail }
}

function entryHash(previous: string, index: number, note: LedgerNote): string {
  return createHash('sha256')
    .update(`${previous}|${index}|${note.stage}|${note.source}|${note.ok}|${note.detail}`)
    .digest('hex')
}

/** Chains a run's notes, in order, into the hash-linked "glass box" shown to users and judges. */
export function chainLedger(notes: readonly LedgerNote[]): LedgerEntry[] {
  return notes.reduce<LedgerEntry[]>((entries, note, index) => {
    const previous = entries.at(-1)?.hash ?? GENESIS
    const { stage, source, ok, detail } = note
    return [...entries, { index, stage, source, ok, detail, hash: entryHash(previous, index, note) }]
  }, [])
}

/** Recomputes the chain; false means an entry was edited, removed or reordered after the fact. */
export function verifyLedger(entries: readonly LedgerEntry[]): boolean {
  let previous = GENESIS
  for (const [index, entry] of entries.entries()) {
    if (entry.index !== index || entry.hash !== entryHash(previous, index, entry)) return false
    previous = entry.hash
  }
  return true
}
