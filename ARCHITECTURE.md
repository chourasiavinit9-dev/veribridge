# Architecture

## Layers

Requests flow one way: route → service → pipeline → adapter → provider. No layer imports from a layer above it.

| Layer | Path | Responsibility |
|---|---|---|
| Route | `src/app/api/**/route.ts` | Parse and validate input, call one service function, shape the response |
| HTTP wrapper | `src/lib/http/secureRoute.ts`, `rateLimit.ts`, `contentSecurityPolicy.ts`; `src/proxy.ts` | Rate limit, content-type check, body size cap, JSON parse, generic 500, request id, `no-store`; `validationError` builds every 400; a per-request CSP nonce for pages |
| Service | `src/lib/core/bridgeService.ts` | Wires the live providers into one shared `Pipeline` (`analyze`); checks handoff packets (`verifyHandoff`) |
| Pipeline | `src/lib/core/analysisPipeline.ts`, `parallelModelCalls.ts`, `emergencyFloor.ts`, `hashChainedLedger.ts`, `circuitBreaker.ts` | Pure stages from intake to plan; parallel cached model calls; floor merge and safety net; circuit breaker; hash-chained ledger |
| Contract and shared code | `src/lib/core/adapterContract.ts`, `bridgeSchemas.ts`, `mediaValidation.ts`, `unverifiedEvidence.ts`, `signedPacket.ts` | Adapter contract, shared Zod schemas and inferred types, attachment type detection, signed handoff packets |
| Adapters | `src/lib/adapters/{clinical,civic}/` | All domain knowledge: extraction schema, emergency rules and gates, verification, plan |
| Data | `src/lib/data/` | Reference tables kept apart from logic: CPCB air-quality bands, file signatures, the drug-interaction seed table, civic safety advice |
| AI providers | `src/lib/ai/` | Gemini extraction with an ordered model fallback, Decisions gates, public-data fetch, prompt sanitising; all behind the interfaces in `aiProviders.ts` |
| Constants | `src/lib/constants.ts` | Enums, limits, thresholds, HTTP statuses, error codes, emergency numbers, brand colours |
| UI | `src/components`, `src/hooks`, `src/lib/client`, `src/app` | Thin and replaceable: talks only to `/api/bridge/analyze` ([API_DOCS.md](API_DOCS.md#replacing-the-ui)) |
| Tools | `tools/` | Typed scripts that CI or an npm script runs: `smoke-build`, `check-links`, `check-css`, `smoke-live` ([TESTING.md](TESTING.md#commands)) |

## Request flow

`Pipeline.runTyped` in `src/lib/core/analysisPipeline.ts` reads top to bottom. Each stage returns its result together with the ledger notes it produced. `withLedger` is the only place the ledger is written, once the plan is complete.

1. `POST /api/bridge/analyze` passes `secureRoute`, then `AnalyzeRequestSchema` (Zod), then `analyze` in the service.
2. **`intake`** sanitises the text (control characters, the `<user_input>` fence, length cap), collects the photo and voice note, and runs the adapter's deterministic **floor** on the typed text.
3. **`ModelCalls.run`** (`parallelModelCalls.ts`) runs extraction (one multimodal Gemini structured-output call, validated by the adapter's Zod schema) and the gates (Decisions API, same text and media) in parallel with `Promise.allSettled`. Both are cached by sha256 of adapter, text and each attachment. If extraction fails, **`degradedPlan`** returns the floor actions or the fixed safety net.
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

## Related

Models, prompts and failure behaviour are in [AI.md](AI.md); caching, bundle and latency numbers in [EFFICIENCY.md](EFFICIENCY.md); code rules and measured size in [CODE_QUALITY.md](CODE_QUALITY.md).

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

| File (clinical, civic) | Contents |
|---|---|
| `clinicalExtractSchema.ts`, `civicExtractSchema.ts` | Zod schema of what Gemini must extract; must include `mediaText: string` |
| `clinicalRules.ts`, `civicRules.ts` | The deterministic emergency rules (the floor, no AI) and the yes/no gate questions |
| `verifyClinicalInput.ts`, `verifyCivicReport.ts` | Collects the evidence: rule tables and public-data lookups → `Evidence[]`; each calls the lookup files below |
| `buildClinicalPlan.ts`, `buildCivicPlan.ts` | Actions, the headline and which dispatchable artifacts to release |
| `clinicalAdapter.ts`, `civicAdapter.ts` | `defineAdapter({ id, label, description, placeholder, extractionSchema, extractionInstructions, gateQuestions, floor, verify, plan })` |

Lookup and builder files used by those: clinical `matchMedicineInteractions.ts`, `airQualityIndex.ts`, `fhirBundle.ts`; civic `factCheckLookup.ts`, `earthquakeFeedCheck.ts`, `weatherThresholdCheck.ts`, `dispatchDrafts.ts` (CAP 1.2 and Open311).

Then add the id to `ADAPTER_IDS` in `src/lib/constants.ts` and register the adapter in `src/lib/core/adapterRegistry.ts`. The contract:

- `floor` returns `{ emergency, reasons, actions }` and must work with every AI call failing. It runs on typed text and again on `mediaText`.
- `verify` marks anything it could not confirm as `verified: false` (`unverifiedEvidence` in `src/lib/core/unverifiedEvidence.ts`); it never throws for a failed lookup.
- `plan` may return artifacts; the pipeline withholds them when the breaker trips.
- Lookups use `context.providers.fetchJson`, so tests can inject fixtures.

## Included adapters

| Adapter | Verification sources |
|---|---|
| Clinical (`src/lib/adapters/clinical/`) | Curated interaction seed table (`src/lib/data/drugInteractions.ts`, matched in `matchMedicineInteractions.ts`); CPCB AQI from Open-Meteo (`airQualityIndex.ts`, bands in `src/lib/data/cpcbAirQualityBands.ts`) |
| Civic (`src/lib/adapters/civic/`) | Google Fact Check Tools (`factCheckLookup.ts`, optional key); USGS feed (`earthquakeFeedCheck.ts`) and Open-Meteo weather against IMD thresholds (`weatherThresholdCheck.ts`); fixed safety advice (`src/lib/data/civicSafetyAdvice.ts`) |

`INTERACTIONS` is a small curated seed. To use a larger dataset, replace it with a loader that returns the same `Interaction[]`; check the dataset's licence first (none is bundled here).
