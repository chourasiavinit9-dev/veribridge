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

Measured from the production build (`npm run build`, Next 16.5 with Turbopack):

| Metric | Value |
|---|---|
| Routes | `/` is statically prerendered; four API routes are dynamic |
| Scripts referenced by `/` | about 208 KB gzip (includes the React and Next runtime); all built chunks together are 206 KB gzip; the redesign added no client JavaScript libraries |
| Styles | 3.8 KB gzip of CSS in total; animations use only `transform` (compositor-friendly) and none run under `prefers-reduced-motion` |
| Result view (QR, ledger, evidence) | Separate chunk loaded with `next/dynamic` after the first answer; it is not in the initial scripts |
| Images | One inline SVG QR code rendered as a data-URL `<img>`; no raster assets |

## Not measured

Cost per request and live latency need real Gemini calls. After `npm run smoke:live` the `usage` object in `smoke-output/decisions.json` gives measured token counts to compute cost from current published pricing.
