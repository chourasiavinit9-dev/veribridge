# Testing

## Commands

| Command | What it runs |
|---|---|
| `npm test` | Vitest: unit, API route and component tests (jsdom) |
| `npm run test:coverage` | Same, with V8 coverage |
| `npm run test:e2e` | Playwright against a production build on port 3100 (`PW_CHANNEL=chrome` uses installed Chrome if Playwright's browser cannot be downloaded) |
| `npm run smoke:live` | Real calls through the app's own extractor and decider: text, photo and optional voice note (needs `GEMINI_API_KEY` in `.env.local` and a Node release with `module.registerHooks`, 22.15 or later); not part of CI |
| `npm run score` | Lint, typecheck, tests, E2E, build, audit and static checks |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests, build, E2E and `npm audit --audit-level=high` on every push to `main` and every pull request.

## Suite map: 192 Vitest tests in 11 files, plus 25 Playwright tests

| File | Tests | Covers |
|---|---|---|
| `tests/multimodal.test.ts` | 20 | Magic-byte detection for 9 formats, disguised files rejected, photo-only and voice-only requests, attachments reach both extractor and gates, per-attachment caching, **speech-only emergency triggers 112**, photo-only degraded safety net, flood photo with weather corroboration, floor merging |
| `tests/traffic-weather.test.ts` | 13 | IMD heavy-rain and heat thresholds at their boundaries, weather parsing and failures, accident-with-injury rule and Good Samaritan action, plain jams not flagged, heatstroke in both adapters, traffic Open311, heat CAP, uncorroborated flood stays Possible, advice table |
| `tests/pipeline.test.ts` | 22 | Happy path, hash chain, AQI lookup and failure, circuit breaker (low confidence, injection, gate failure), degraded mode (model error, bad schema, non-JSON), emergency floor under total AI failure, floor not downgradable, caching, sanitising, civic Open311, rumour hold, fact-check false verdict, USGS corroboration, not-credible report, adapter build failure falls back to the floor |
| `tests/clinical.test.ts` | 41 | CPCB AQI at every band boundary and interpolation, CO unit conversion, response parsing, interaction table and brand aliases, nine emergency phrases, FHIR bundle validity and rejection, signed packet round-trip, tamper, wrong key, QR size limit |
| `tests/civic.test.ts` | 18 | CAP escaping, UTC timestamp, draft status and mappings, Open311 payload, civic floor, fact-check mapping, USGS distance and corroboration |
| `tests/core.test.ts` | 22 | Decisions response mapping and rejection, breaker thresholds, ledger chain, request schema, sanitiser, LRU cache, rate limiter, registry, JSON-schema generation |
| `tests/routes.test.ts` | 10 | `/api/bridge/analyze` success, 400, 415, 413, generic 500 with no leak, invalid service output, rate limit 429; `/api/packet/verify`; GET routes |
| `tests/ai.test.ts` | 12 | Gemini extractor request shape (SDK mocked), photo and voice note sent as inline data and as Decisions content blocks, model override, empty and keyless failure, Decisions request and response, `fetchJson`, service wiring, configured signing key, logger |
| `tests/fallback.test.ts` | 7 | Model order (always two different models), transient versus permanent errors, one call in the normal case, 503 then success on the fallback, all models failing leaves the 112 safety net with no upstream error text, no retry on 400 or on a schema failure |
| `tests/home.test.tsx` | 7 | New bento home: one h1, `tel:112` link, live counts from the registry, step order, decorative graphics hidden from assistive tech, nav links resolve to real sections, axe on the whole page, installable manifest |
| `tests/ui.test.tsx` | 20 | axe on form and result, labels and descriptions, submit payload, focus moves to the result, error alerts per status, network and malformed-response failure, photo upload with preview alt text, wrong type and > 4 MB rejected with linked alerts, remove attachment, example buttons, device location granted, refused and unsupported, dictation unsupported, dictation with `aria-pressed`, Hindi language and transcript appended, status shown as text, QR alt text |
| `e2e/app.spec.ts` | 12 | axe (WCAG 2.2 AA tags) on home, emergency, degraded and photo results and at 320 px; skip link; emergency number with AI failing; honest degraded result; keyboard adapter selection; photo-only submit with focus on the result; traffic accident example → 112 + Good Samaritan; disguised file rejected; reflow at 320 px; full keyboard-only flow; API validation; security headers incl. Permissions-Policy |
| `e2e/responsive.spec.ts` | 13 | Six viewports (320, 390, 844x390 landscape, 820, 1280, 1920 px): no horizontal scroll and zero axe violations; every button, link and radio target >= 44 px; grid is 1, 2 then 12 columns; `prefers-reduced-motion` removes all animation and motion is present otherwise; nav pills jump to sections; manifest, icon and zoom-friendly viewport; the emergency result reflows on a 360 px phone |

Every test calls real code or renders a real component; model calls and network are replaced by injected fakes (`tests/helpers.ts`), never by asserting on literals.

## Coverage (V8, `src/lib` and `src/components`)

Statements 98.79%, branches 90.79%, functions 98.39%, lines 99.68%. Real output: [test-results.txt](test-results.txt).

## Live deployment checks

Vercel production, https://veribridge-five.vercel.app, commit `45c8e6b`, 7 December 2026 14:07 UTC, **with `GEMINI_MODEL` set and no `GEMINI_API_KEY`**:

| Check | Result |
|---|---|
| `GET /api/health` | HTTP 200, `{"status":"ok"}` |
| Home page | HTTP 200, with Content-Security-Policy and `X-Frame-Options: DENY` |
| Traffic accident example (API request with the button's input) | HTTP 200, `emergency`, from the deterministic rules; no gate answers |
| Photo-only submit (`samples/prescription.png`, API request) | HTTP 200, `degraded`; no gate answers |

Photo reading and every other Gemini feature are **not verified** on the live URL. The browser buttons were not clicked on the live site.

## What is NOT covered

- **Most live Gemini behaviour.** On 7 December 2026 the Decisions smoke test passed (including its one prompt-injection sample), the app's block-list input was accepted with text and with a 1x1 placeholder image, and simplified text extraction passed once on `gemini-3.5-flash-lite` (other Flash models tried, including the default, returned HTTP 503). Still untested live: the app's full extraction request, extraction quality, transcription and photo reading, audio input to the Decisions API, and behaviour under prompt injection beyond that one sample. None of this runs in CI; use `npm run smoke:live`.
- Real microphone dictation (the Web Speech API is replaced by a fake in tests) and real device location.
- Live Open-Meteo (air and weather), Fact Check and USGS responses are tested through fixtures shaped from their documentation, not through live calls.
- Docker image build (no Docker daemon in the sandbox).
- Manual screen-reader testing, and non-English input.
- jsdom prints a harmless "HTMLCanvasElement getContext not implemented" message from axe; it does not affect results.
