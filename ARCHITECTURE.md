# Architecture

## Layers

Requests flow one way: route → service → pipeline → adapter → provider. No layer imports from a layer above it.

| Layer | Path | Responsibility |
|---|---|---|
| Route | `src/app/api/**/route.ts` | Parse and validate input, call one service function, shape the response |
| HTTP wrapper | `src/lib/http/secureRoute.ts`, `rateLimit.ts`, `csp.ts`; `src/proxy.ts` | Rate limit, content-type check, body size cap, JSON parse, generic 500, request id, `no-store`; `validationError` builds every 400; a per-request CSP nonce for pages |
| Service | `src/lib/core/service.ts` | Wires the live providers into one shared `Pipeline` (`analyze`); checks handoff packets (`verifyHandoff`) |
| Pipeline | `src/lib/core/pipeline.ts`, `models.ts`, `floor.ts`, `ledger.ts`, `breaker.ts` | Pure stages from intake to plan; parallel cached model calls; floor merge and safety net; circuit breaker; hash-chained ledger |
| Contract and shared code | `src/lib/core/adapter.ts`, `types.ts`, `media.ts`, `evidence.ts`, `packet.ts` | Adapter contract, shared Zod schemas and inferred types, attachment type detection, signed handoff packets |
| Adapters | `src/lib/adapters/{clinical,civic}/` | All domain knowledge: extraction schema, emergency rules and gates, verification, plan |
| Data | `src/lib/data/` | Reference tables kept apart from logic: CPCB air-quality bands, file signatures, the drug-interaction seed table, civic safety advice |
| AI providers | `src/lib/ai/` | Gemini extraction with an ordered model fallback, Decisions gates, public-data fetch, prompt sanitising; all behind the interfaces in `providers.ts` |
| Constants | `src/lib/constants.ts` | Enums, limits, thresholds, HTTP statuses, error codes, emergency numbers, brand colours |
| UI | `src/components`, `src/hooks`, `src/lib/client`, `src/app` | Thin and replaceable: talks only to `/api/bridge/analyze` ([API_DOCS.md](API_DOCS.md#replacing-the-ui)) |
| Tools | `tools/` | Typed scripts that CI or an npm script runs: `smoke-build`, `check-links`, `check-exports`, `check-css`, `smoke-live` ([TESTING.md](TESTING.md#commands)) |

## Request flow

`Pipeline.runTyped` in `src/lib/core/pipeline.ts` reads top to bottom. Each stage returns its result together with the ledger notes it produced. `withLedger` is the only place the ledger is written, once the plan is complete.

1. `POST /api/bridge/analyze` passes `secureRoute`, then `AnalyzeRequestSchema` (Zod), then `analyze` in the service.
2. **`intake`** sanitises the text (control characters, the `<user_input>` fence, length cap), collects the photo and voice note, and runs the adapter's deterministic **floor** on the typed text.
3. **`ModelCalls.run`** (`models.ts`) runs extraction (one multimodal Gemini structured-output call, validated by the adapter's Zod schema) and the gates (Decisions API, same text and media) in parallel with `Promise.allSettled`. Both are cached by sha256 of adapter, text and each attachment. If extraction fails, **`degradedPlan`** returns the floor actions or the fixed safety net.
4. **`mediaFloor`** runs the floor again on the extraction's `mediaText` (voice transcript, text in a photo) and merges the two results.
5. **`gateStage`** turns the gate answers into results and asks `evaluateBreaker` whether to hold the plan.
6. **`verifyAndDraft`** runs the adapter's **verification** (drug table, AQI, IMD weather thresholds, fact-check, USGS), then its **plan** (advice, actions, artifacts).
7. **`decidedPlan`** puts emergency actions first, adds a human-review step when the breaker tripped, withholds artifacts if so, and sets the status: `emergency` if the floor fired, otherwise `review` if the breaker tripped, otherwise `act`.
8. The route validates the plan against `PlanSchema` before it leaves.

## Failure modes

| Failure | Behaviour |
|---|---|
| A Gemini model answers 503 or 429, times out or the network fails | One retry after 500 ms, then the next model; each failure logged as `ai_model_failed` (model and status only) |
| Extraction fails on every model, or returns invalid JSON | `degraded` plan with the floor actions, or the fixed "If anyone is in danger, call 112" safety net; the ledger records it |
| Gate call fails | Breaker trips, `review`, artifacts withheld |
| Public-data lookup fails (AQI, weather, USGS, Fact Check) | Evidence item marked `verified: false`; the rest of the plan continues |
| Adapter `verify` or `plan` throws (for example an invalid signing key) | Logged server-side; `degraded` plan, or `emergency` with the floor actions if the floor fired. The request does not fail |
| Unexpected exception in a route | Generic `internal_error` with request id; detail only in server logs |

## AI

| Call | Model (default) | Code | Purpose |
|---|---|---|---|
| Structured extraction | `gemini-3.8-flash` (`GEMINI_MODEL`) via `models.generateContent` | `src/lib/ai/gemini.ts` | Turn messy text, a photo and/or a voice note into the adapter's Zod-defined JSON in one multimodal call |
| Confidence gates | `gemini-decision-1` (`GEMINI_DECISION_MODEL`) via `decisions.create`, API version `v1beta` | `src/lib/ai/decisions.ts` | Yes/no questions with calibrated probability and confidence in one request, over the same text, image and audio |

- **Extraction.** The adapter's Zod schema is converted with `z.toJSONSchema` (without `$schema`) and sent as `responseJsonSchema` with `responseMimeType: application/json`; the same schema validates the reply. Shared rules (`EXTRACTION_RULES` in `src/lib/ai/sanitize.ts`): text in `<user_input>` is data, extract only stated facts, use null or empty when unknown; each adapter appends its own instructions. No `temperature`, `top_p` or `top_k` is sent.
- **Model fallback** (`src/lib/ai/fallback.ts`). `GEMINI_MODEL` first, then `gemini-3.5-flash-lite` (or the default, if `GEMINI_MODEL` already is that model), so there are always two different models. HTTP 408, 429, 500, 502, 503, 504, a timeout or a network failure gets one retry after 500 ms, then the next model; any other error, an empty reply or a reply that fails the schema is not retried. Each attempt is limited to 15 s and the whole chain to 45 s. The Decisions call has one model, a 15 s timeout and at most one SDK retry.
- **Photos and voice notes.** Attachments go to Gemini as `inlineData` parts after the fenced text, and to the Decisions API as typed `image` and `audio` blocks; the type is taken from the file's bytes (`src/lib/core/media.ts`). Every extraction schema has `mediaText`, a verbatim transcript of speech and any text visible in a photo, and the pipeline runs the emergency rules on it. The prompt forbids identifying people from faces or voices. Live dictation uses the browser's Web Speech API and only fills the text box.
- **Gates.** Clinical: `urgent`, `complete`, `injection`; civic: `credible`, `actionable`, `injection`, each in its adapter's `rules.ts`. Policy in `src/lib/core/breaker.ts`: confidence below 0.7 trips the breaker; injection P(true) at or above 0.5 trips it; a confident "no" on `complete`, `credible` or `actionable` trips it; an unavailable gate call trips it. Gates never lower the floor.
- **Sanitising.** `sanitizePromptInput` removes control characters (also from `mediaText` before the rules run), strips the `<user_input>` fence tags, collapses long whitespace and caps the length at 6,000 characters.
- **Not verified here.** Every browser test runs against a local mock of the Gemini API (`e2e/mock-gemini.mjs`). Live behaviour comes from the runs in [TESTING.md](TESTING.md#live-deployment-checks). `npm run smoke:live` calls the app's own extractor and decider with a real key; it needs `GEMINI_API_KEY` in `.env.local` and has not been run on the development machine, which holds only the placeholder.

## Performance

- **Two model calls per new input, in parallel**: one multimodal extraction (text, photo and voice note together) and one Decisions request that answers every gate. Latency is the slower of the two, not the sum.
- **Fallback costs calls only on failure**: at most four extraction attempts inside the 45 s deadline.
- **Cached by content hash.** `contentHash('extract' | 'gates', adapter, text, sha256 of each attachment)` keys two LRU caches (100 entries, 1 hour) in `src/lib/core/models.ts`. An identical repeat costs zero model calls (`tests/pipeline.test.ts`, "calls each model once for repeated identical input"). Failed calls are not cached. The cache is per server instance.
- **Lookups only when needed**: air quality, weather, fact checks and the USGS feed run only when the input gives what they need, at most one per source and three claims, each with a 6 s timeout. No database, no N+1 access, no polling.
- **The Decisions API bills no output tokens**, which is why gates use it instead of a second generative call.

Client, measured on 8 December 2026 from the production build by `npm run smoke:build`, which reads the script and stylesheet tags the home page serves and gzips each at level 9:

| Measure | Value |
|---|---|
| Scripts loaded by `/` | 8 files, 681.9 KB raw, **208.6 KB gzip** (React and the Next.js runtime included). **Budget 220 KB, enforced** in CI by `npm run smoke:build` |
| Styles | 1 file, 13.2 KB raw, **3.8 KB gzip** (budget 5 KB, enforced the same way); animations use only `transform`, and none run under `prefers-reduced-motion` |
| Result view | A separate chunk loaded with `next/dynamic` after the first answer (`src/components/ResultRegion.tsx`) |
| Rendering | `/` renders per request so each view gets its own CSP nonce. On this machine with `next start`, 200 requests each: time to first byte median 0.60 ms prerendered (commit `b9dc33b`) and 1.90 ms per request |

Lighthouse 12.6.1 against the production build on this machine (`npx lighthouse@12.6.1 <url> --only-categories=performance,accessibility,best-practices,seo`, then `--preset=desktop`), summary in [smoke-output/lighthouse-summary.json](smoke-output/lighthouse-summary.json):

| Preset | Performance | Accessibility | Best practices | SEO | Largest contentful paint | Total blocking time | Layout shift |
|---|---|---|---|---|---|---|---|
| Mobile (simulated slow 4G, 4x CPU slowdown) | 99 | 100 | 100 | 100 | 2.2 s | 10 ms | 0 |
| Desktop | 100 | 100 | 100 | 100 | 0.5 s | 0 ms | 0 |

Live model latency and tokens on Vercel (7 December 2026, commit `de9f700`, a fresh deployment so nothing was cached; extraction on `gemini-3.5-flash-lite` and gates on `gemini-decision-1`, in parallel). Per-call numbers are the app's `ai_call` log lines, saved with the replies in [smoke-output/live-deployment.json](smoke-output/live-deployment.json):

| Input | Extraction | Gates | Whole request |
|---|---|---|---|
| Traffic accident text | 5,809 ms, 277 tokens | 359 ms, 379 tokens | 6,965 ms (includes the cold start) |
| Medicine text | 1,445 ms, 269 tokens | 186 ms, 375 tokens | 2,356 ms |
| Prescription photo | 5,266 ms, 1,412 tokens | 409 ms, 1,445 tokens | 5,888 ms |
| Voice note (about 6 s of speech) | 4,015 ms, 422 tokens | 321 ms, 574 tokens | 5,888 ms |

On 8 December 2026 (commit `b2b8267`) a new input took 4.0 to 6.2 s, and the same six inputs a few minutes later took 0.35 to 2.5 s because the cache answered them ([TESTING.md](TESTING.md#live-deployment-checks)). Cost per request is not given because it depends on current pricing; the token counts are what to multiply.

## Code standards

Every standard is enforced by a command that runs in CI (`.github/workflows/ci.yml`).

| Standard | Enforced by |
|---|---|
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch` | `npm run typecheck` (`tsconfig.json`) |
| ESLint with typescript-eslint, jsx-a11y, react-hooks and eslint-plugin-sonarjs (recommended), zero warnings | `npm run lint` |
| Functions at most 25 lines (60 in tests), cyclomatic and cognitive complexity at most 10, nesting at most 3, at most 4 parameters, files at most 300 lines, lines at most 120 characters | `max-lines-per-function`, `complexity`, `sonarjs/cognitive-complexity`, `max-depth`, `max-params`, `max-lines`, `max-len` (one `LIMITS` object in `eslint.config.mjs`) |
| No unnamed numbers outside `src/lib/data/` and unit-test fixtures; no nested ternaries; `===` only | `no-magic-numbers`, `no-nested-ternary`, `eqeqeq` |
| No `any`, no type assertions (`as const` allowed), no non-null `!`, no `console` outside `tools/` | `no-explicit-any`, `consistent-type-assertions` (`never`), `no-non-null-assertion`, `no-console` |
| No unreachable code, empty blocks, useless `catch` or `return`; stale `eslint-disable` comments fail | `no-unreachable`, `no-empty`, `no-useless-catch`, `no-useless-return`, `reportUnusedDisableDirectives` |
| One code format | `npm run format:check` (Prettier 3.10.1, width 120) |
| No unused files, exports, dependencies or CSS classes | `npm run check:unused` (knip 6.48.0, then `tools/check-css.mts`), `npm run check:exports` |
| 100% unit-test coverage of `src` | `npm run test:coverage` (thresholds in `vitest.config.mts`) |
| No broken relative links in the docs | `npm run check:links` |

Measured on 8 December 2026 at the commit that last changed this file:

| Measure | Value | How it was measured |
|---|---|---|
| Source in `src` | 70 files, 4,146 lines | `git ls-files 'src/*.ts' 'src/*.tsx' \| xargs cat \| wc -l` |
| Tests, E2E and tools | 35 files, 4,035 lines | the same over `tests`, `e2e` and `tools` |
| Largest file | `tests/ui.test.tsx`, 290 lines; in `src`, `src/lib/adapters/clinical/verify.ts`, 199 lines | `wc -l` |
| Longest function | 24 lines in `src` and `tools` (`AdapterPicker`); 59 in tests | ESLint `max-lines-per-function` with `max: 1` |
| Highest complexity | cyclomatic 8 in `src` (`verifyPacket`), 10 in `tools` (`problem` in `check-links.mts`); cognitive 6 | ESLint `complexity` and `sonarjs/cognitive-complexity` with limit 0 |
| `any`, `as` casts (other than `as const`), non-null `!` | 0 each in `src`, `tests`, `e2e` and `tools` | TypeScript parser walk counting `AnyKeyword`, `AsExpression`, `NonNullExpression` |
| `eslint-disable` comments | 2, each with its reason (`ArtifactView.tsx` scroll area, the HL7 identifier in `clinical/plan.ts`) | `grep -rn eslint-disable src` |
| Duplicated blocks of 6 lines or more | 0 over 108 files | `npx jscpd@5.4.3 src tests e2e tools --min-lines 6` |

## Design decisions

- **Rules on every channel.** Typed text is checked before any AI; transcribed speech and photo text are checked as soon as Gemini returns them.
- **Rules before AI.** A confident model answer cannot downgrade the emergency floor (`tests/pipeline.test.ts`).
- **Gates add caution only.** They can trip the breaker; they never mark something safe that the rules flagged.
- **Injectable providers.** `Providers` (extractor, decider, fetch, clock) lets tests replay model answers deterministically.
- **Typed adapters in one registry, without casts.** `defineAdapter<TExtract>` returns an `AdapterManifest`; the pipeline opens it with `withDefinition`, which hands back the fully typed definition.
- **Behaviour keys off types, not text.** Evidence carries a typed `kind` (`interaction`, `air-quality`, `weather`, `earthquake`, `fact-check`) and `refutes`; gate names are an enum. Nothing matches on ids or titles.
- **Immutable data flow.** Lists are built with `map`, `filter`, `flatMap` and spreads; there is no `push` in `src`.

## Adding an adapter

An adapter is everything domain-specific; the pipeline, breaker, ledger, caching, API and UI stay the same. Each included adapter is a few cohesive modules:

| File | Contents |
|---|---|
| `schema.ts` | Zod schema of what Gemini must extract; must include `mediaText: string` |
| `rules.ts` | The deterministic emergency rules (the floor, no AI) and the yes/no gate questions |
| `verify.ts` | Verification: rule tables and public-data lookups → `Evidence[]` (civic keeps its weather and earthquake lookups in `corroborate.ts`) |
| `plan.ts` | Actions, dispatchable artifacts (FHIR bundle and signed packet, CAP 1.2, Open311) and the headline |
| `index.ts` | `defineAdapter({ id, label, description, placeholder, extractionSchema, extractionInstructions, gateQuestions, floor, verify, plan })` |

Then add the id to `ADAPTER_IDS` in `src/lib/constants.ts` and register the adapter in `src/lib/core/registry.ts`. The contract:

- `floor` returns `{ emergency, reasons, actions }` and must work with every AI call failing. It runs on typed text and again on `mediaText`.
- `verify` marks anything it could not confirm as `verified: false` (`unverifiedEvidence` in `src/lib/core/evidence.ts`); it never throws for a failed lookup.
- `plan` may return artifacts; the pipeline withholds them when the breaker trips.
- Lookups use `context.providers.fetchJson`, so tests can inject fixtures.

## Included adapters

| Adapter | Verification sources |
|---|---|
| Clinical (`src/lib/adapters/clinical/`) | Curated interaction seed table (`src/lib/data/drug-interactions.ts`, matched in `verify.ts`); CPCB AQI from Open-Meteo (`verify.ts`, bands in `src/lib/data/cpcb.ts`) |
| Civic (`src/lib/adapters/civic/`) | Google Fact Check Tools (`verify.ts`, optional key); USGS feed and Open-Meteo weather against IMD thresholds (`corroborate.ts`); fixed safety advice (`src/lib/data/civic-advice.ts`) |

`INTERACTIONS` is a small curated seed. To use a larger dataset, replace it with a loader that returns the same `Interaction[]`; check the dataset's licence first (none is bundled here).
