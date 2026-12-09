# Efficiency

## AI calls per submission

- A new input makes **two calls in parallel**: one multimodal Gemini extraction (text, photo and voice note together) and one Decisions request that answers every gate (`src/lib/core/parallelModelCalls.ts`).
- An identical repeat makes **no model call** (`tests/pipeline.test.ts`, "calls each model once for repeated identical input").
- The deterministic emergency rules use no model call.

## Cache

| Property | Value |
|---|---|
| Kind | Two in-memory LRU caches (extraction, gates), per server instance (`src/lib/contentCache.ts`) |
| Size and time to live | 100 entries each, 1 hour (`LIMITS` in `src/lib/constants.ts`) |
| Key | sha256 of call kind, adapter, text and a hash of each attachment |
| Stored | Validated results only; failures are never cached |

## Retries and timeouts

- Extraction (`src/lib/ai/modelFallback.ts`): on HTTP 408, 429, 500, 502, 503, 504, a timeout or a network error, one retry after 500 ms, then the second model; at most four attempts. 15 s per attempt, 45 s overall.
- Gates: 15 s timeout, at most one SDK retry.
- Public-data lookups: only when the input provides what they need, 6 s timeout, at most three claims. No database, no polling.

## Client

First-load figures come from the production build (`npm run smoke:build`, which fails above the budget in CI).

| Measure | Value |
|---|---|
| First-load JavaScript | **208.6 KB gzip** (budget 220 KB), React and the Next.js runtime included |
| CSS | 3.5 KB gzip (budget 5 KB) |
| Lazy-loaded | The result view (`PlanView`, with QR and ledger) through `next/dynamic` in `src/components/results/ResultRegion.tsx` |

Lighthouse 12.6.1 on the production build, run locally on 8 December 2026:

| Preset | Performance | Accessibility | Best practices | SEO | Largest contentful paint |
|---|---|---|---|---|---|
| Mobile | 99 | 100 | 100 | 100 | 2.2 s |
| Desktop | 100 | 100 | 100 | 100 | 0.5 s |

## Live latency and tokens

Fresh deployment, nothing cached, 7 December 2026 (also in [TESTING.md](TESTING.md#live-deployment-checks)). Extraction: `gemini-3.5-flash-lite`; gates: `gemini-decision-1`.

| Input | Extraction | Gates | Whole request |
|---|---|---|---|
| Traffic text (cold start) | 5,809 ms, 277 tokens | 359 ms, 379 tokens | 6,965 ms |
| Medicine text | 1,445 ms, 269 tokens | 186 ms, 375 tokens | 2,356 ms |
| Prescription photo | 5,266 ms, 1,412 tokens | 409 ms, 1,445 tokens | 5,888 ms |
| Voice note | 4,015 ms, 422 tokens | 321 ms, 574 tokens | 5,888 ms |

## Known limits

- Caches and the rate limit are not shared between server instances.
- The home page renders per request so each view gets a CSP nonce: time to first byte on the build machine went from a median 0.60 ms (prerendered) to 1.90 ms.
- Replies are structured JSON and are not streamed.
- Google can rate-limit or overload the models; the app then shows the safety rules only.
