// Runs extraction and the gates in parallel, caching what passed validation.

import type { GateAnswer, Providers } from '@/lib/ai/aiProviders'
import { LIMITS } from '@/lib/constants'
import { contentHash, LruCache } from '@/lib/contentCache'

import type { AdapterDefinition, Extraction } from './adapterContract'
import { type LedgerNote, ledgerNote } from './hashChainedLedger'
import type { Media } from './mediaValidation'

/** Settled outcome of the two model calls that run in parallel. */
interface ModelOutcome<TExtract extends Extraction> {
  extract: TExtract | undefined
  gates: GateAnswer[] | undefined
  notes: LedgerNote[]
}

function mediaKey(media: readonly Media[]): string[] {
  return media.map((item) => contentHash(item.mimeType, item.data))
}

function outcomeNotes(extract: PromiseSettledResult<unknown>, gates: PromiseSettledResult<GateAnswer[]>): LedgerNote[] {
  const extracted = extract.status === 'fulfilled'
  const answered = gates.status === 'fulfilled'
  return [
    ledgerNote('extract', 'ai', extracted, extracted ? 'Structured extraction validated.' : 'Extraction failed.'),
    ledgerNote('gates', 'gate', answered, answered ? `${gates.value.length} gate answers.` : 'Gate call failed.'),
  ]
}

/**
 * Runs Gemini extraction and the Decisions gates in parallel. Results that passed validation are cached by a sha256
 * content hash of adapter, text and attachments (per server instance); failures are never cached. The extraction cache
 * keeps the model's JSON text and re-validates it with the adapter's schema, so it stays typed for every adapter.
 */
export class ModelCalls {
  private readonly extraction = new LruCache<string>(LIMITS.CACHE_ENTRIES, LIMITS.CACHE_TTL_MS)
  private readonly gates = new LruCache<GateAnswer[]>(LIMITS.CACHE_ENTRIES, LIMITS.CACHE_TTL_MS)

  constructor(private readonly providers: Providers) {}

  async run<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    text: string,
    media: readonly Media[],
  ): Promise<ModelOutcome<TExtract>> {
    const [extract, gates] = await Promise.allSettled([
      this.extract(adapter, text, media),
      this.decide(adapter, text, media),
    ])
    return {
      extract: extract.status === 'fulfilled' ? extract.value : undefined,
      gates: gates.status === 'fulfilled' ? gates.value : undefined,
      notes: outcomeNotes(extract, gates),
    }
  }

  private async extract<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    text: string,
    media: readonly Media[],
  ): Promise<TExtract> {
    const key = contentHash('extract', adapter.id, text, ...mediaKey(media))
    const cached = this.extraction.get(key)
    const raw =
      cached ??
      (await this.providers.extractor.extract({
        text,
        media,
        instructions: adapter.extractionInstructions,
        schema: adapter.extractionSchema,
      }))
    const parsed = adapter.extractionSchema.parse(JSON.parse(raw))
    if (cached === undefined) this.extraction.set(key, raw)
    return parsed
  }

  private async decide<TExtract extends Extraction>(
    adapter: AdapterDefinition<TExtract>,
    text: string,
    media: readonly Media[],
  ): Promise<GateAnswer[]> {
    const key = contentHash('gates', adapter.id, text, ...mediaKey(media))
    const cached = this.gates.get(key)
    if (cached) return cached
    const answers = await this.providers.decider.decide(text, adapter.gateQuestions, media)
    this.gates.set(key, answers)
    return answers
  }
}
