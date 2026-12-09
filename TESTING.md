# Testing

## Commands

| Command | What it runs |
|---|---|
| `npm test` | Vitest: unit, API route and component tests (jsdom) |
| `npm run test:coverage` | Same, with V8 coverage |
| `npm run test:e2e` | Playwright against a production build on port 3100, whose Gemini calls go to a local mock (`e2e/mock-gemini.mjs`) so runs are offline and repeatable (`PW_CHANNEL=chrome` uses installed Chrome if Playwright's browser cannot be downloaded) |
| `npm run smoke:build` | `tools/smoke-build.mts`: starts the existing production build on port 3300, checks home, health, adapters, security headers, 400, 415 and the emergency floor with AI unconfigured, and fails if the home page's first-load JS passes 220 KB or its CSS 5 KB (gzip) |
| `npm run check:exports` | `tools/check-exports.mts`: fails on an export in `src/lib`, `src/hooks` or `src/components` that no other file uses |
| `npm run check:unused` | knip, then `tools/check-css.mts`: fails on unused files, exports, dependencies or CSS classes |
| `npm run check:links` | `tools/check-links.mts`: fails on a relative Markdown link whose file or heading does not exist, or a web link that is not https |
| `npm run format:check` | Prettier: fails if any code file is not formatted |
| `npm run smoke:live` | `tools/smoke-live.mts`: real calls through the app's own extractor and decider with text, the photo and optionally the voice note in `samples/` (needs `GEMINI_API_KEY` in `.env.local`); not part of CI |

CI (`.github/workflows/ci.yml`) runs lint, the format check, typecheck, the export, unused-code and link checks, the unit tests with the 100% coverage thresholds, build, the build smoke test with its budget, E2E and `npm audit --audit-level=high` on every push to `main` and every pull request. The scripts in `tools/` are typed `.mts` files run directly by Node 22.18 or later, and are typechecked and linted with the app.

## Suite map: 268 Vitest tests in 18 files, plus 66 Playwright tests in 4 files

| File | Tests | Covers |
|---|---|---|
| `tests/multimodal.test.ts` | 20 | Magic-byte detection for 9 formats, disguised files rejected, photo-only and voice-only requests, attachments reach both extractor and gates, per-attachment caching, **speech-only emergency triggers 112**, photo-only degraded safety net, flood photo with weather corroboration, floor merging |
| `tests/traffic-weather.test.ts` | 13 | IMD heavy-rain and heat thresholds at their boundaries, weather parsing and failures, accident-with-injury rule and Good Samaritan action, plain jams not flagged, heatstroke in both adapters, traffic Open311, heat CAP, uncorroborated flood stays Possible, advice table |
| `tests/pipeline.test.ts` | 22 | Happy path, hash chain, AQI lookup and failure, circuit breaker (low confidence, injection, gate failure), degraded mode (model error, bad schema, non-JSON), emergency floor under total AI failure, floor not downgradable, caching, sanitising, civic Open311, rumour hold, fact-check false verdict, USGS corroboration, not-credible report, an adapter whose plan throws falls back to the floor |
| `tests/clinical.test.ts` | 41 | CPCB AQI at every band boundary and interpolation, CO unit conversion, response parsing, interaction table and brand aliases, nine emergency phrases, FHIR bundle validity and rejection, signed packet round-trip, tamper, wrong key, QR size limit |
| `tests/civic.test.ts` | 18 | CAP escaping, UTC timestamp, draft status and mappings, Open311 payload, civic floor, fact-check mapping, USGS distance and corroboration |
| `tests/core.test.ts` | 24 | Decisions response mapping and rejection, rate-limit key ignores a forged X-Forwarded-For prefix, idle clients forgotten, breaker thresholds, ledger chain, request schema, sanitiser, LRU cache, rate limiter, registry, JSON-schema generation |
| `tests/routes.test.ts` | 12 | Exact keys of both 400 shapes (`{ error, issues, requestId }` and `{ error, requestId }`); `/api/bridge/analyze` success, 400, 415, 413, generic 500 with no leak, invalid service output, rate limit 429; `/api/packet/verify`; GET routes |
| `tests/ai.test.ts` | 13 | Gemini extractor request shape (SDK mocked), photo and voice note sent as inline data and as Decisions content blocks, model override, empty and keyless failure, Decisions request and response, `fetchJson` (https and the four allow-listed hosts only, refused before any request), service wiring, configured signing key, logger |
| `tests/fallback.test.ts` | 8 | Non-numeric error status is not transient; Model order (always two different models), transient versus permanent errors, one call in the normal case, 503 then success on the fallback, all models failing leaves the 112 safety net with no upstream error text, no retry on 400 or on a schema failure |
| `tests/schemas.test.ts` | 20 | Valid, invalid and edge cases for the clinical and civic extraction schemas, request coordinates and text length, the verify request and the plan shape |
| `tests/routes-service.test.ts` | 3 | The analyze route with the real service and pipeline (only the Gemini SDK mocked): success, every model failing gives a degraded plan with no upstream text, identical repeat served from the cache |
| `tests/edges.test.ts` | 19 | Air action from AQI 201 and not at 200, none without an index value; traffic report with a location makes no weather or quake lookup; Fact-check and USGS parsing edges, CO unit conversion, no-AQI and non-respiratory air advice, "no interaction" headline, QR withheld for oversized packets, wrongly shaped signed packet, network-failure fallback log, LRU order, one-byte media, declared oversize body, client file errors |
| `tests/components.test.tsx` | 8 | Server render shows the dictation fallback; Degraded result view (unverified actions, flagged ledger steps, no empty sections), unverified evidence, CAP output without QR, voice-note preview and removal, default adapter, dictation appending and interim results, dictation disappearing |
| `tests/home.test.tsx` | 7 | New bento home: one h1, `tel:112` link, live counts from the registry, step order, decorative graphics hidden from assistive tech, nav links resolve to real sections, axe on the whole page, installable manifest |
| `tests/ui.test.tsx` | 22 | axe on form and result, labels and descriptions, submit payload, focus moves to the result, error alerts per status, network and malformed-response failure, photo upload with preview alt text, voice note sent as base64, an empty final speech result adds nothing, wrong type and > 4 MB rejected with linked alerts, remove attachment, example buttons, device location granted, refused and unsupported, dictation unsupported, dictation with `aria-pressed`, Hindi language and transcript appended, status shown as text, QR alt text |
| `tests/security.test.ts` | 10 | Page CSP (nonce, `'strict-dynamic'`, no `'unsafe-*'` in production, `'unsafe-eval'` only in development), fresh nonce per view, proxy forwards the policy, matcher skips API and static files; prompt injection cannot downgrade an emergency, close the fence early or reach the model outside it |
| `tests/location.test.tsx` | 4 | Device location says what went wrong and what to do: location services off, a timeout, refused permission, and plain http (where the browser is not even asked) |
| `tests/shell.test.tsx` | 4 | Root layout: `lang`, skip link first and pointing at `<main>`, landmark order, footer emergency note; attachment hook with no file and before the input mounts |
| `e2e/app.spec.ts` | 18 | "Use my location" in a real browser fills the coordinates when location is allowed and explains how to allow it when refused; happy path through the local Gemini mock (first model 503 twice, fallback answers, interaction warning and QR shown); a voice note alone is transcribed and the red flag in the transcript brings "Call 112 now"; every input type has a visible control; axe (WCAG 2.2 AA tags) on home, emergency, degraded and photo results and at 320 px; skip link; emergency number with AI failing; honest degraded result; keyboard adapter selection; photo-only submit with focus on the result; traffic accident example → 112 + Good Samaritan; disguised file rejected; reflow at 320 px; full keyboard-only flow; API validation; page nonce CSP with no unsafe source and a fresh nonce per request, COOP, CORP and the API's `default-src 'none'`; the whole flow with zero CSP issues reported by Chrome |
| `e2e/states.spec.ts` | 28 | Seven states (home, emergency, degraded, review, act, loading, error) at 320, 390, 820 and 1280 px: zero axe violations (WCAG 2.2 AA and best-practice tags) and no horizontal scroll |
| `e2e/a11y.spec.ts` | 7 | Tab order equals reading order from the skip link; every focus ring solid, at least 2 px and 3:1 against its surroundings; forced colours (borders, Highlight focus, all text at 4.5:1); more contrast; text-spacing overrides at 320 and 1280 px clip nothing; the keyboard flow at 400% zoom |
| `e2e/responsive.spec.ts` | 13 | Six viewports (320, 390, 844x390 landscape, 820, 1280, 1920 px): no horizontal scroll and zero axe violations; every button, link and radio target >= 44 px; grid is 1, 2 then 12 columns; `prefers-reduced-motion` removes all animation and motion is present otherwise; nav pills jump to sections; manifest, icon and zoom-friendly viewport; the emergency result reflows on a 360 px phone |

Every test calls real code or renders a real component; model calls and network are replaced by injected fakes (`tests/test-doubles.ts`), never by asserting on literals.

## Coverage (V8, every `.ts` and `.tsx` file in `src`)

Statements 100% (957/957), branches 100% (451/451), functions 100% (320/320), lines 100% (829/829), over 69 files. `vitest.config.mts` sets all four thresholds to 100%, so a change that leaves code untested fails `npm run test:coverage` and CI. Real output: [test-results.txt](test-results.txt).

## Live deployment checks

Recorded by hand as text from real runs; the raw JSON replies are not kept in the repository. Vercel production, https://veribridge-five.vercel.app, with `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` set in the host's environment settings, using the synthetic files in `samples/`.

**8 December 2026, commit `b2b8267`** (the app code of the current `main`; later commits only rename and regroup files).

- Security headers checked with `curl`: the page's nonce CSP with no `'unsafe-*'` source, COOP, CORP and HSTS; `default-src 'none'` on the API.
- One input of each of the six types sent twice through the API, every reply HTTP 200 with three gate answers. The first run (04:51 UTC, nothing cached) had one rate limit: Google answered HTTP 429 for the voice note, so it came back `degraded` with the "call 112" safety net, and a retry gave `emergency`.

| Input | First run | Second run (cached) | Drafts released |
|---|---|---|---|
| Voice note | `degraded` 6,928 ms; retry `emergency` 9,269 ms | `emergency` 1,347 ms | signed packet and QR |
| Traffic accident | `emergency` 4,505 ms | `emergency` 382 ms | CAP 1.2 |
| Flood report | `act` 4,856 ms | `act` 2,515 ms (fresh weather lookup) | CAP 1.2 |
| News forward | `review` 3,976 ms | `review` 352 ms | none (withheld) |
| Photo | `act` 6,190 ms | `act` 617 ms | signed packet and QR |
| Messy medical history | `review` 5,086 ms | `review` 720 ms | none (withheld) |

- Every visible feature driven in a real browser (installed Chrome) on the live site: 10 of 10 checks passed. Home page with zero axe violations (WCAG 2.2 AA and best-practice) and zero CSP issues; the four example buttons; the traffic example to an emergency with focus on the result and the rule in the ledger; a photo alone (alt text, both medicines read, interaction warning, signed QR); a voice note alone (emergency from the transcript); "Use my location" allowed and refused; the skip link and the dictation button; a signed packet from a live plan verifying and a tampered copy failing; and 400, 415 and disguised-file rejections.

**Per-call numbers, 7 December 2026, commit `de9f700`** (a fresh deployment, nothing cached, no fallback needed), from the app's `ai_call` log lines:

| Case | HTTP, status | Total | Extraction (`gemini-3.5-flash-lite`) | Gates (`gemini-decision-1`) |
|---|---|---|---|---|
| Traffic accident example | 200, `emergency` | 6,965 ms | 5,809 ms, 277 tokens | 359 ms, 379 tokens |
| Medicine text | 200, `act` | 2,356 ms | 1,445 ms, 269 tokens | 186 ms, 375 tokens |
| Photo only | 200, `act` | 5,888 ms | 5,266 ms, 1,412 tokens | 409 ms, 1,445 tokens |
| Voice only | 200, `emergency` | 5,888 ms | 4,015 ms, 422 tokens | 321 ms, 574 tokens |

**Google overload, 7 December 2026, commit `1c40c47`:** Google answered HTTP 503 for both extraction models. The traffic accident still returned `emergency` with "Call 112 now" from the deterministic rules; the other inputs returned `degraded` with "If anyone is in danger, call 112", and no error text reached the client.

**Lighthouse 12.6.1** on the production build, run locally on 8 December 2026: the scores are in [EFFICIENCY.md](EFFICIENCY.md#client).

Gemini's reading can differ between runs: the same traffic text was read as a jam on commit `9cfe4d3` (an Open311 draft) and as an accident on `b2b8267` (a CAP draft); the emergency rule fired both times because it does not depend on the model. `npm run smoke:live` needs a real key in `.env.local` and has not been run on the development machine, which holds only the placeholder.

## What is NOT covered

- **Live Gemini quality beyond the checks above.** One synthetic photo and one synthetic voice clip were tested live; real handwriting, noisy recordings, other languages and prompt injection beyond one sample were not. Live calls never run in CI (E2E uses the local mock in `e2e/mock-gemini.mjs`).
- Real microphone dictation (the Web Speech API is replaced by a fake in tests) and real device location.
- Live Open-Meteo (air and weather), Fact Check and USGS responses are tested through fixtures shaped from their documentation, not through live calls.
- Manual screen-reader testing, and non-English input.
- jsdom prints a harmless "HTMLCanvasElement getContext not implemented" message from axe; it does not affect results.
