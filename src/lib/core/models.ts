import type { GateAnswer, Providers } from '../ai/providers'
import { contentHash, LruCache } from '../cache'
import { LIMITS } from '../constants'
import type { AdapterManifest } from './adapter'
import type { Ledger } from './ledger'
import type { Media } from './media'

/** Settled outcome of the two model calls that run in parallel. */
export interface ModelOutcome {
  extract: unknown
  gates: GateAnswer[] | undefined
}

function mediaKey(media: readonly Media[]): string[] {
  return media.map((item) => contentHash(item.mimeType, item.data))
}

/**
 * Runs Gemini extraction and the Decisions gates in parallel. Validated results are cached by a sha256
 * content hash of adapter, text and attachments (per server instance); failures are never cached.
 */
export class ModelCalls {
  private readonly extraction = new LruCache<unknown>(LIMITS.CACHE_ENTRIES, LIMITS.CACHE_TTL_MS)
  private readonly gates = new LruCache<GateAnswer[]>(LIMITS.CACHE_ENTRIES, LIMITS.CACHE_TTL_MS)

  constructor(private readonly providers: Providers) {}

  async run(adapter: AdapterManifest, text: string, media: readonly Media[], ledger: Ledger): Promise<ModelOutcome> {
    const [extract, gates] = await Promise.allSettled([
      this.extract(adapter, text, media),
      this.decide(adapter, text, media),
    ])
    ledger.record(
      'extract',
      'ai',
      extract.status === 'fulfilled',
      extract.status === 'fulfilled' ? 'Structured extraction validated.' : 'Extraction failed.',
    )
    ledger.record(
      'gates',
      'gate',
      gates.status === 'fulfilled',
      gates.status === 'fulfilled' ? `${gates.value.length} gate answers.` : 'Gate call failed.',
    )
    return {
      extract: extract.status === 'fulfilled' ? extract.value : undefined,
      gates: gates.status === 'fulfilled' ? gates.value : undefined,
    }
  }

  private async extract(adapter: AdapterManifest, text: string, media: readonly Media[]): Promise<unknown> {
    const key = contentHash('extract', adapter.id, text, ...mediaKey(media))
    const cached = this.extraction.get(key)
    if (cached !== undefined) return cached
    const raw = await this.providers.extractor.extract({
      text,
      media,
      instructions: adapter.extractionInstructions,
      schema: adapter.extractionSchema,
    })
    const parsed: unknown = adapter.extractionSchema.parse(JSON.parse(raw))
    this.extraction.set(key, parsed)
    return parsed
  }

  private async decide(adapter: AdapterManifest, text: string, media: readonly Media[]): Promise<GateAnswer[]> {
    const key = contentHash('gates', adapter.id, text, ...mediaKey(media))
    const cached = this.gates.get(key)
    if (cached) return cached
    const answers = await this.providers.decider.decide(text, adapter.gateQuestions, media)
    this.gates.set(key, answers)
    return answers
  }
}
