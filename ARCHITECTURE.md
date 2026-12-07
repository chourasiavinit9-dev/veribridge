# Architecture

## Layers

| Layer | Path | Responsibility |
|---|---|---|
| Route | `src/app/api/**/route.ts` | Parse and validate input, call one service function, shape the response |
| HTTP wrapper | `src/lib/http/secureRoute.ts` | Rate limit, content-type check, body size cap, JSON parse, generic 500, request id, `no-store`; `validationError` builds every 400 |
| Service | `src/lib/core/service.ts` | Wires live providers into one shared `Pipeline` (`analyze`); checks handoff packets (`verifyHandoff`) |
| Pipeline | `src/lib/core/pipeline.ts`, `models.ts`, `floor.ts` | The four stages; parallel cached model calls; floor merge and safety net; degraded mode; ledger |
| Media | `src/lib/core/media.ts` | Base64 attachments, type detection from magic bytes, Zod schema shared by server and client |
| Core policy | `src/lib/core/breaker.ts`, `ledger.ts`, `adapter.ts`, `types.ts` | Circuit breaker, hash chain, adapter contract, shared Zod schemas |
| Adapters | `src/lib/adapters/{clinical,civic}/` | All domain knowledge: extraction schema, rules, verification, plan, artifacts |
| AI providers | `src/lib/ai/` | Gemini extraction with an ordered model fallback (`fallback.ts`), Decisions gates, public-data fetch, prompt sanitising; all behind interfaces in `providers.ts` |
| UI | `src/components`, `src/hooks`, `src/lib/client`, `src/app` | Thin, replaceable: examples, text, dictation, photo, voice note, location, result view; talks only to `/api/bridge/analyze` ([UI_CONTRACT.md](UI_CONTRACT.md)) |

## Request flow

1. `POST /api/bridge/analyze` passes through `secureRoute`, then `AnalyzeRequestSchema` (Zod).
2. `Pipeline.run` sanitises the text (control characters, our `<user_input>` fence, length cap), collects the photo and voice note, and runs the adapter's deterministic **floor** on the typed text.
3. Extraction (one multimodal Gemini structured-output call validated by the adapter's Zod schema) and the gates (Decisions API, same text and media) run in parallel with `Promise.allSettled` in `ModelCalls`. Both are cached by sha256 of adapter, text and each attachment.
3b. The floor runs again on the extraction's `mediaText` (voice transcript, text in a photo) and the two results are merged.
4. `adapter.build` re-validates the extraction, runs **verification** (drug table, AQI, IMD weather thresholds, fact-check, USGS), then **plans** advice, actions and artifacts.
5. `evaluateBreaker` decides whether dispatch artifacts are released. The final status is `emergency` if the floor fired, otherwise `review` if the breaker tripped, otherwise `act`.
6. The plan is validated against `PlanSchema` before it leaves the route.

## Failure modes

| Failure | Behaviour |
|---|---|
| A Gemini model answers 503 or 429, times out or the network fails | One retry after 500 ms, then the next model; each failure logged as `ai_model_failed` (model and status only) |
| Extraction fails on every model, or returns invalid JSON | `degraded` plan with the floor actions, or the fixed "If anyone is in danger, call 112" safety net; ledger records it |
| Gate call fails | Breaker trips, `review`, artifacts withheld |
| Public-data lookup fails (AQI, weather, USGS, Fact Check) | Evidence item marked `verified: false`; the rest of the plan continues |
| Adapter `build` throws (for example an invalid signing key) | Logged server-side; `degraded` plan, or `emergency` with the floor actions if the floor fired. The request does not fail |
| Unexpected exception in a route | Generic `internal_error` with request id; detail only in server logs |

## Design decisions

- **Rules on every channel.** Typed text is checked before any AI; transcribed speech and photo text are checked as soon as Gemini returns them.
- **Rules before AI.** A confident model answer cannot downgrade the emergency floor (tested in `tests/pipeline.test.ts`).
- **Gates add caution only.** They can trip the breaker; they never mark something safe that rules flagged.
- **Injectable providers.** `Providers` (extractor, decider, fetch, clock) lets tests replay model answers deterministically.
- **Type-erased registry.** `defineAdapter<T>` keeps adapters strongly typed while the registry stores `AdapterManifest`, so no `any` is needed.
