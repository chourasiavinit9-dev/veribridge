# VeriBridge

> **Messy input in, verified life-saving actions out.** A Gemini-powered bridge for health and public safety in India: voice, traffic, weather, news, photos and medical history become checked, ranked actions and ready-to-file drafts.

In an emergency the information people hold is messy (a pile of prescriptions, a panicked voice note, a blurry photo, a viral forward) while hospitals, disaster authorities and city services need structured, trustworthy input, and that gap costs time when time saves lives. VeriBridge is a Gemini-powered universal bridge that turns **voice, traffic and weather reports, news forwards, photos and messy medical history** into structured data, verifies every claim against deterministic rules and public data, and returns ranked, life-saving actions plus ready-to-file drafts (FHIR, CAP 1.2, Open311), stopping for a human whenever confidence is low.

**Live demo:** https://veribridge-five.vercel.app (no login, Gemini key set on the host). When Google's models are overloaded the AI results show as unavailable and the emergency rules still work ([TESTING.md](TESTING.md#live-deployment-checks)).

[![CI](https://github.com/chourasiavinit9-dev/veribridge/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)

## Chosen vertical

**Societal benefit: health and public safety for people in India**, built as one universal engine with pluggable adapters:

1. **Clinical adapter**: messy medical history, a photo of a prescription or a voice note about symptoms → emergency check, medicine-interaction warnings, air-quality advisory, and a signed FHIR handoff (QR) for the next clinician.
2. **Civic adapter**: a road accident or traffic report, a flood or heat emergency, or a viral news forward → emergency check, safety advice, weather/quake corroboration or fact-check evidence, and a draft CAP 1.2 alert or Open311 request for the authority to review.

## Societal benefit

- **Faster, safer first action**: the emergency number comes first whenever a red flag is present, even if every AI call fails.
- **Fewer medication harms**: dangerous combinations such as warfarin with aspirin or ibuprofen are flagged for a pharmacist or doctor to confirm.
- **Less misinformation**: forwards are checked before they spread; "no fact-check found" is never presented as true.
- **Authorities get usable data**: reports become draft CAP 1.2 alerts and Open311 requests instead of unstructured messages.
- **Inclusive**: voice and photo input for people who cannot type easily, Hindi dictation, no login, works at 320 px, full keyboard operation and screen-reader semantics (WCAG 2.2 AA, checked with axe; no manual screen-reader session yet).
- **Honest under uncertainty**: low confidence routes to a human; nothing is invented when the AI is unavailable.

## Approach and logic

Design rule: **AI proposes, rules and sources decide, and AI can only add caution, never remove it.**

| Situation | Decided by | Outcome |
|---|---|---|
| Red-flag words in typed text (chest pain, stroke signs, anaphylaxis, heatstroke, accident with injured, trapped people) | Deterministic rules, before any AI | `emergency`; "Call 112" first, even if every AI call fails |
| Same red flags in a transcribed voice note or text in a photo | Same rules, run on Gemini's `mediaText` | `emergency` |
| Gemini model overloaded or rate-limited (HTTP 503, 429), timeout or network error | Model fallback (`src/lib/ai/fallback.ts`) | One retry after 500 ms, then the next model (`GEMINI_MODEL`, then `gemini-3.5-flash-lite`); 45 s overall limit |
| Gemini extraction fails on every model or returns invalid JSON | Zod validation | `degraded`: floor actions, or the fixed "If anyone is in danger, call 112" safety net; nothing invented |
| Any gate has confidence below 0.7, the injection gate fires, or the gate call fails | Decisions API gates + circuit breaker | `review`; QR packet, CAP and Open311 drafts withheld |
| Two listed medicines match the interaction table | Curated seed table | "Do not combine until a pharmacist or doctor confirms" |
| Location given and AQI ≥ 201 | Open-Meteo values on the CPCB scale | Air advisory, stronger with a stated respiratory condition |
| Flood or heat report with location | Open-Meteo vs IMD thresholds | Weather evidence; corroboration → CAP certainty `Likely` |
| Earthquake report with a USGS event within 500 km | USGS feed | CAP certainty `Likely` |
| Forward matches a false fact-check / has none | Google Fact Check Tools | "Do not forward" / "Hold until an official source confirms" |
| Traffic jam or blocked road | Rule | Avoid-route advice + Open311 draft |

Every step is written to a hash-chained **ledger** that the UI shows and the API returns.

## How it works

```
 text | voice (dictation or voice note) | photo | location
        |
        v
 [1 Sanitise + validate (file type from bytes) + deterministic floor on typed text]
        |
        +---------------------------------+
        v                                 v
 [2a Gemini multimodal extraction]   [2b Decisions API gates]      parallel, cached by content hash
  Zod JSON incl. mediaText            yes/no + confidence on the same text, photo and audio
  (503/429: retry, then next model)
        |                                 |
        v                                 |
 [floor again on mediaText]               |
        v                                 |
 [3 Deterministic verification]  drug table · CPCB AQI · IMD weather · USGS · Fact Check
        |                                 |
        +----------------+----------------+
                         v
 [4 Circuit breaker -> plan]  emergency | act | review | degraded
                         v
 ranked actions + evidence + ledger + (only if confident) signed FHIR QR / CAP 1.2 / Open311 drafts
```

Adding a domain = one adapter registered in `src/lib/core/registry.ts` ([ARCHITECTURE.md](ARCHITECTURE.md#adding-an-adapter)). The pipeline does not change.

## Every input named in the problem statement

| Input from the problem statement | How VeriBridge accepts it | What turns it into a verified action | Code · tests |
|---|---|---|---|
| **Voice** | Live dictation (Web Speech API, English or Hindi) into the text box, or an attached voice note (OGG/WhatsApp, MP3, WAV, AAC, FLAC) sent to Gemini | Gemini transcribes into `mediaText`; the deterministic emergency rules then run on the transcript, so "my husband has chest pain" spoken aloud triggers 112 | `VoiceDictation.tsx`, `AttachmentField.tsx`, `core/media.ts`, `core/pipeline.ts` (`mediaFloor`) · `tests/ui.test.tsx`, `tests/multimodal.test.ts`, `e2e/app.spec.ts` (voice note alone) |
| **Traffic** | Road accident or jam reports by text, voice or photo | Accident-with-injury rule → 112 + Good Samaritan guidance (MV Act s.134A); jams → avoid-route advice + Open311 road report | `adapters/civic/rules.ts`, `plan.ts` · `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (traffic example) |
| **Weather** | Flood or heat reports, plus the person's location | Open-Meteo daily rain and temperature checked against IMD thresholds (heavy rain ≥ 64.5 mm; heat ≥ 40 °C plains baseline, ≥ 45 °C heat-wave level); corroboration raises CAP certainty | `adapters/civic/corroborate.ts`; air quality in `adapters/clinical/verify.ts` · `tests/traffic-weather.test.ts`, `tests/clinical.test.ts` |
| **News** | A pasted or photographed forward | Google Fact Check Tools lookup; a false rating → "do not forward"; no rating → "hold until confirmed" (never treated as true) | `adapters/civic/verify.ts`, `plan.ts` · `tests/civic.test.ts`, `tests/pipeline.test.ts` |
| **Photos** | JPEG, PNG or WebP up to 4 MB, file type checked from its bytes | Gemini reads prescriptions, strips, screenshots and scenes; visible text goes through the same rules | `core/media.ts`, `ai/gemini.ts`, `ai/decisions.ts` · `tests/multimodal.test.ts`, `e2e/app.spec.ts` (photo alone) |
| **Messy medical history** | Free text, prescription photo or voice note | Medicine-interaction table (brand → generic), emergency rules, air quality, signed FHIR bundle | `adapters/clinical/verify.ts`, `plan.ts`, `data/drug-interactions.ts` · `tests/clinical.test.ts`, `tests/schemas.test.ts` |

## The rest of the problem statement

| Requirement (quoted) | How VeriBridge meets it | Code · tests |
|---|---|---|
| "Gemini-powered" | One multimodal Gemini structured-output call with an ordered model fallback, and one Decisions API call that answers every gate | `src/lib/ai/` · `tests/ai.test.ts`, `tests/fallback.test.ts`, `e2e/app.spec.ts` (first model 503, fallback answers) |
| "universal bridge" | One pipeline; each domain is an adapter that plugs in without changing it ([ARCHITECTURE.md](ARCHITECTURE.md#adding-an-adapter)) | `core/pipeline.ts`, `core/adapter.ts`, `core/registry.ts` · `tests/pipeline.test.ts` |
| "between human intent and complex systems" | Output in the formats those systems use: FHIR R4, OASIS CAP 1.2, Open311 GeoReport v2 | `adapters/*/plan.ts` · `tests/clinical.test.ts`, `tests/civic.test.ts` |
| "functional interface" | Accessible form with examples, photo and voice-note fields, dictation and location; result with actions, evidence, ledger and outputs | `src/components`, `src/hooks` · `tests/ui.test.tsx`, `e2e/*.spec.ts` |
| "instantly" | Extraction and gates in parallel; a content-hash cache (no model call on a repeat); emergency rules before any AI | `core/models.ts` · `tests/pipeline.test.ts` ("calls each model once for repeated identical input") |
| "structured" | Zod schemas sent to Gemini as JSON Schema and used to validate its reply; every plan checked against `PlanSchema` before it leaves | adapter `schema.ts`, `core/types.ts` · `tests/schemas.test.ts` |
| "verified" | Rules and public data; every evidence item names its source and says whether it was verified; failed lookups are shown as unverified; a hash-chained ledger; a circuit breaker for low confidence | `core/evidence.ts`, `core/ledger.ts`, `core/breaker.ts` · `tests/pipeline.test.ts`, `tests/core.test.ts` |
| "life-saving actions" | The emergency number first on any red flag (typed, spoken or photographed), even with every AI call failing; Tele-MANAS for self-harm; Good Samaritan guidance; a signed handoff; drafts for authorities, never sent automatically | `core/floor.ts`, `adapters/*/rules.ts` · `tests/clinical.test.ts`, `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (emergency with AI down) |

## Real example for each input type

Real replies from the live site on 8 December 2026 (commit `b2b8267`), saved with their full ledgers in [smoke-output/live-deployment-final.json](smoke-output/live-deployment-final.json). The text inputs are the app's own example buttons; the photo and voice note are the synthetic files in `samples/`. Signed outputs are listed by name only. The same features were also driven in a real browser on the live site: 10 of 10 checks passed ([smoke-output/live-deployment-features.json](smoke-output/live-deployment-features.json)).

| Input type | What was sent | Status | Actions, in order | Evidence (`kind`, verified?) | Drafts released |
|---|---|---|---|---|---|
| Voice | `samples/voice-note.wav`, synthetic speech: "This is a test recording. My father has chest pain and is sweating. He takes Coumadin." | `emergency` (ledger: "On transcribed or photographed text: Emergency rules fired: Chest pain or pressure") | Call 112 now · Show the signed summary to your clinician | none | signed packet, QR |
| Traffic | "Truck overturned on NH48 near Manesar toll, two bikers injured and bleeding, traffic stuck for 3 km" (with location) | `emergency` (ledger: "Emergency rules fired: Road accident with injured people") | Call 112 now · You can help the injured without fear of legal trouble · Keep a safe distance from the accident and keep the lane clear · Pass the prepared CAP alert to your district disaster management authority | Fact check not configured (`fact-check`, no) | CAP 1.2 |
| Weather | "Heavy rain since morning in Velachery, water entering ground floor homes, road under 2 feet of water" (with location) | `act` | Do not walk or drive through flood water · Pass the prepared CAP alert to your district disaster management authority | No heavy rain (0.0 mm max in a day) (`weather`, yes): the real rainfall that day did not corroborate the report, so the CAP certainty stays `Possible` | CAP 1.2 |
| News | "FORWARDED MANY TIMES: Dam gates will open tonight at 2am!! Whole Sector 9 will flood, evacuate NOW, share with everyone" | `review` (the `credible` gate answered no) | Have a qualified person confirm this before acting on it · Do not forward until an official source confirms it | Fact check not configured (`fact-check`, no) | none (withheld) |
| Photo | `samples/prescription.png`, a synthetic prescription listing Ecosprin 75 mg and Coumadin 5 mg | `act` | Do not combine warfarin + aspirin until a pharmacist or doctor confirms · Show the signed summary to your clinician | warfarin + aspirin: major (`interaction`, yes) | signed packet, QR |
| Messy medical history | "papa 68, BP+sugar. tabs: Ecosprin 75 daily, Brufen 400 for knee since last week, Glycomet 500 twice. allergic penicillin. breathless on morning walk, lives near Anand Vihar" (with location) | `review` (the `urgent` gate's confidence was 0.65, below 0.7) | Have a qualified person confirm this before acting on it · Do not combine aspirin + ibuprofen until a pharmacist or doctor confirms · Show the signed summary to your clinician | aspirin + ibuprofen: moderate (`interaction`, yes) · Air quality index 135 (Moderate) (`air-quality`, yes) | none (withheld) |

The Fact Check key is not set on the live site, so news claims show as unverified and are held, never treated as true. Gemini's reading can differ between runs: on commit `9cfe4d3` the same traffic text was read as a jam and produced an Open311 request instead of a CAP alert (`git show 9ab9504:smoke-output/live-deployment-final.json`). The emergency rule fired both times, because it does not depend on the model.

## Assumptions

- India focus: 112, 108, 101, Tele-MANAS 14416; CPCB air-quality and IMD weather thresholds. Emergency rules match English text (Hindi speech is handled through Gemini's transcript only when it is transcribed into words the rules recognise).
- The interaction table is a small curated seed, **not** a drug database; a missing pair never means "safe".
- Weather and air values are model estimates for one point (Open-Meteo), not official IMD or CPCB declarations; the UI says so.
- Traffic means people's reports of accidents and jams; there is no live traffic-speed feed.
- A signed QR proves the packet was not altered, not who the patient is.
- CAP and Open311 outputs are drafts. Nothing is transmitted.
- Inputs, photos and voice notes are not stored; caches are in memory per server instance.

## Not verified here (read before judging)

Live checks on the deployed app, 7 and 8 December 2026 ([TESTING.md](TESTING.md#live-deployment-checks)): one input of each of the six types produced a plan through Gemini (`gemini-3.5-flash-lite` for extraction, `gemini-decision-1` for gates). On 7 December Google answered HTTP 503 for both extraction models; the app returned the emergency floor or the "call 112" safety net, as designed ([smoke-output/live-deployment-overload.json](smoke-output/live-deployment-overload.json)).

**Not verified:** real handwriting, noisy or non-English voice notes, live dictation with a real microphone, a real phone's GPS (the live browser check used Chrome's location emulation), and a manual screen-reader session.
Not implemented: live video, live translation of the output, Google Maps routing, a full offline PWA, GRAP restrictions, openFDA label lookups.

## Setup

```bash
npm install
cp .env.example .env.local     # add GEMINI_API_KEY
npm run dev                    # http://localhost:3000
```

"Use my location" works only on a secure address (the https live site, or `localhost` on your own computer; not a network address such as `http://192.168.x.x`), after you allow location for the site, and with location services on for the browser (on a Mac: System Settings, Privacy & Security, Location Services). If any of these is missing, the app says which one; you can always type coordinates instead.

| Command | Purpose |
|---|---|
| `npm run lint` | ESLint, zero warnings |
| `npm run typecheck` | `tsc --noEmit`, strict |
| `npm test` / `npm run test:coverage` | Vitest unit, API and component (axe) tests; coverage must stay at 100% |
| `npm run test:e2e` | Playwright E2E against a production build, with Gemini replaced by a local mock (`PW_CHANNEL=chrome` uses installed Chrome) |
| `npm run smoke:build` | Starts the production build, checks the key routes and enforces the first-load budget (run after `npm run build`) |
| `npm run check:exports` | Fails on exported names no other file uses |
| `npm run check:unused` | knip, then a CSS check: fails on unused files, exports, dependencies or CSS classes |
| `npm run check:links` | Fails on a relative Markdown link whose file or heading does not exist |
| `npm run format` / `npm run format:check` | Prettier: format the code, or fail if it is not formatted |
| `npm run smoke:live` | Real Gemini calls through the app's own extractor and decider (needs a key in `.env.local`) |

**No-login demo path:** open the app and press one of the four example buttons (messy medical history, viral news forward, traffic accident, weather emergency), or attach a photo or voice note.
Gemini model documentation used for these choices: https://ai.google.dev/gemini-api/docs/changelog

## Documentation and evidence

This README is the entry point; each other document covers one topic, and every claim in them points to a file or a command.

| Document | What it covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, request flow, failure modes, AI calls and fallback, performance (bundle budget, Lighthouse, live latency), code standards with measured numbers, how to add an adapter |
| [SECURITY.md](SECURITY.md) | Assets, actors, each attack with its mitigation, code and test; data handling; known limits |
| [TESTING.md](TESTING.md) | Commands, the suite map, coverage, live deployment checks, what is not covered |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | WCAG 2.2 AA criterion by criterion, automated evidence, the manual-check template |
| [API_DOCS.md](API_DOCS.md) | Every route with its input, responses and error codes, and what a replacement UI needs |

Saved real output: [test-results.txt](test-results.txt) (every check, one full run) and [smoke-output/](smoke-output/) (live replies, the live browser check, Lighthouse).

The UI is a lime-and-blue bento layout (1, 2 or 12 columns), tested at six viewports from 320 to 1920 px and installable via `src/app/manifest.ts`.
