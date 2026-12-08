# Efficiency

## AI calls

- **Two model calls per new input, in parallel** (`Promise.allSettled`): one multimodal Gemini extraction (text, photo and voice note together, never one call per attachment) and one Decisions request that answers all gate questions together. Latency is the slower of the two, not the sum.
- **Fallback costs calls only on failure** (`src/lib/ai/fallback.ts`): a transient extraction error adds one retry, then a second model (`gemini-3.5-flash-lite`, or the default if that was first) with its own retry, so at most four extraction attempts inside a 45 s deadline. Non-transient errors are not retried.
- Attachments are capped at 4 MB each; Gemini counts audio at 25 tokens per second, so a one-minute voice note is about 1,500 input tokens.
- **Cached by content hash.** `contentHash('extract' | 'gates', adapter, text, sha256 of each attachment)` keys two LRU caches (100 entries, 1 hour) in `src/lib/core/models.ts`. An identical repeat costs zero model calls (`tests/pipeline.test.ts`, "calls each model once"). The cache is per server instance by design.
- **Failed calls are not cached**; successful gate answers and validated extractions are.
- **Decisions API bills no output tokens** and returns calibrated probabilities with no free-text generation, which is why gates use it instead of a second generative call.

## Server

- Public-data lookups (AQI, weather, fact-check, USGS) run only when the input provides what they need (coordinates, claims, a flood/heat/earthquake report), at most one per source and three claims.
- Every outbound lookup has a 6 s timeout; each model attempt has a 15 s timeout.
- No database, no N+1 access, no polling.

## Client

Measured on 8 December 2026, after the second code quality pass, from the production build (`npm run build`, Next 16.5 with Turbopack) by reading the script and stylesheet tags in `.next/server/app/index.html` and gzipping each file at level 9:

| Metric | Value |
|---|---|
| Routes | `/` renders per request so each view gets its own CSP nonce ([SECURITY.md](SECURITY.md#threat-model)); four API routes are dynamic. Measured cost on this machine with `next start`, 200 requests each: time to first byte median 0.60 ms when prerendered (commit `b9dc33b`) and 1.90 ms per request (p90 0.72 and 2.35 ms); HTML 5,451 and 5,538 bytes gzip |
| Scripts loaded by `/` | 8 files, 681.3 KB raw, **208.3 KB gzip** (includes the React and Next runtime); no client libraries beyond React |
| All client chunks | 9 files, 209.5 KB gzip; the extra file is the result view |
| Styles | 1 file, 13.4 KB raw, **3.8 KB gzip**; animations use only `transform` and none run under `prefers-reduced-motion` |
| HTML of `/` | 5.3 KB gzip |
| Result view (QR, ledger, evidence) | Separate chunk loaded with `next/dynamic` (`src/components/ResultRegion.tsx`) after the first answer; not in the initial scripts |
| Images | One inline SVG QR code rendered as a data-URL `<img>`; no raster assets |

## Live latency and tokens

From the app's `ai_call` log lines on the Vercel deployment, 7 December 2026 14:16 UTC, with no cache hits ([TESTING.md](TESTING.md#live-deployment-checks)). Extraction ran on `gemini-3.5-flash-lite`, gates on `gemini-decision-1`, in parallel:

| Input | Extraction | Gates | Whole request (client side) |
|---|---|---|---|
| Traffic accident text | 1,403 ms, 305 tokens | 248 ms, 379 tokens | 2,485 ms |
| Medicine text | 5,923 ms, 269 tokens | 171 ms, 375 tokens | 6,993 ms |
| Prescription photo | 1,515 ms, 1,412 tokens | 324 ms, 1,445 tokens | 2,826 ms |
| Voice note (about 6 s of speech) | 1,359 ms, 422 tokens | 256 ms, 574 tokens | 4,866 ms |

A second fresh run on commit `de9f700` at 14:54 UTC gave extraction 1.4 to 5.8 s and gates 0.19 to 0.41 s; tokens were 269 to 277 for text, 1,412 for the photo and 422 for the voice note. The gates finish well before extraction, so the parallel design hides their cost. A repeat of the same input on the same instance was answered without a model call (for example 440 ms for the traffic text at 14:33 UTC). Cost per request is not given here because it depends on current published pricing; the token counts above are what to multiply.
