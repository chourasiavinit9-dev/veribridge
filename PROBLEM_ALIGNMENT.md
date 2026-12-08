# Problem alignment

Problem statement (Societal Benefit): *Build a Gemini-powered App that solves for societal benefit by acting as a universal bridge between human intent and complex systems. Participants must create a functional interface that takes unstructured, messy, real-world inputs that can be anything (voice, traffic, weather, news, photos or a messy stack of medical history) and instantly converts them into structured, verified, and life-saving actions.*

Live evidence refers to the runs on https://veribridge-five.vercel.app on 8 December 2026: the API replies in [smoke-output/live-deployment-final.json](smoke-output/live-deployment-final.json) (summarised in the [README](README.md#real-example-for-each-input-type)) and a real-browser check of every visible feature in [smoke-output/live-deployment-features.json](smoke-output/live-deployment-features.json).

## Every phrase of the statement

| Requirement (quoted) | Feature | Visible UI control | Code | Test | Live evidence |
|---|---|---|---|---|---|
| "Gemini-powered" | One multimodal Gemini structured-output call (text, photo and audio together) with an ordered model fallback, and one Decisions API call that answers every gate | Every submit | `src/lib/ai/gemini.ts`, `fallback.ts`, `decisions.ts` | `tests/ai.test.ts`, `tests/fallback.test.ts`, `e2e/app.spec.ts` (first model 503, fallback answers) | All six inputs answered through `gemini-3.5-flash-lite` and `gemini-decision-1` |
| "solves for societal benefit" | Emergency-first actions, medication safety, misinformation holds, disaster and road reports; voice, photo and Hindi dictation for people who cannot type easily | The whole page | Adapters in `src/lib/adapters/` | `tests/pipeline.test.ts`, `tests/traffic-weather.test.ts` | Six plans in the live run |
| "universal bridge" | One pipeline; each domain is an adapter that plugs in without changing it | "Medical history, medicines or symptoms" and "Disaster, traffic, weather or news report" choices | `src/lib/core/pipeline.ts`, `adapter.ts`, `registry.ts`, [ARCHITECTURE.md](ARCHITECTURE.md#adding-an-adapter) | `tests/pipeline.test.ts`, `tests/core.test.ts` | Clinical and civic inputs through the same endpoint |
| "between human intent and complex systems" | Output in the formats those systems use: FHIR R4 (health records), OASIS CAP 1.2 (public alerts), Open311 (city services) | "Ready-to-use outputs" section of the result | `clinical/fhir.ts`, `clinical/packet.ts`, `civic/dispatch.ts` | `tests/clinical.test.ts`, `tests/civic.test.ts` | Signed packet and QR (voice, photo), CAP (traffic, weather); an Open311 draft for the traffic text in an earlier run |
| "functional interface" | Accessible form with examples, photo and voice-note fields, dictation and location; result with actions, evidence, ledger and outputs | Home page | `src/components/*`, `src/hooks/*` | `tests/ui.test.tsx`, `e2e/app.spec.ts`, `e2e/states.spec.ts` | The live site |
| "unstructured, messy, real-world inputs that can be anything" | Any mix of free text, a photo and a voice note; at least one is required | Text box, "Photo", "Voice note" | `src/lib/core/types.ts`, `src/lib/core/media.ts` | `tests/multimodal.test.ts`, `tests/schemas.test.ts` | Photo-only and voice-only requests answered |
| "instantly" | Extraction and gates in parallel; content-hash cache (zero model calls on a repeat); emergency rules run before any AI | Submit | `src/lib/core/models.ts`, `pipeline.ts` | `tests/pipeline.test.ts` ("calls each model once"), `tests/multimodal.test.ts` | 4 to 9 s for a new input, 0.35 to 2.5 s for a repeat served from the cache ([EFFICIENCY.md](EFFICIENCY.md)) |

## Every input type the statement names

| Input | Feature | Visible UI control | Code | Test | Live evidence |
|---|---|---|---|---|---|
| Voice | Live dictation (en-IN, hi-IN) into the text box, or a voice note transcribed by Gemini; the emergency rules run on the transcript | "Start dictation" button; "Voice note" file field (shows "Attached: name") | `components/VoiceDictation.tsx`, `AttachmentField.tsx`, `core/media.ts`, `core/pipeline.ts` (`mediaFloor`) | `tests/ui.test.tsx` (dictation, voice note sent), `tests/multimodal.test.ts` (speech-only emergency), `e2e/app.spec.ts` (voice note alone → "Call 112 now") | `samples/voice-note.wav` → `emergency`, chest-pain rule fired on the transcript |
| Traffic | Accident with injured people → 112 and Good Samaritan guidance; jam → avoid-route advice and an Open311 draft | "Traffic accident" example | `civic/emergency.ts`, `civic/advice.ts`, `civic/dispatch.ts` | `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (traffic example) | `emergency`, Good Samaritan action, CAP draft (an Open311 draft when an earlier run read it as a jam) |
| Weather | Flood and heat reports checked against Open-Meteo with IMD thresholds; air quality on the CPCB scale for health | "Weather emergency" example (fills text and location); "Use my location" | `civic/weather.ts`, `clinical/aqi.ts`, `src/lib/data/cpcb.ts` | `tests/traffic-weather.test.ts` (thresholds at their boundaries), `tests/clinical.test.ts` (every AQI band) | Flood report checked against real rainfall (0.0 mm: not corroborated, so CAP certainty stays Possible); AQI 135 near Anand Vihar |
| News | Claims checked with Google Fact Check Tools; a false rating means "do not forward", no rating means "hold until confirmed" | "Viral news forward" example | `civic/factcheck.ts`, `civic/plan.ts` | `tests/civic.test.ts`, `tests/pipeline.test.ts` (false verdict), `tests/edges.test.ts` | `review`, "Do not forward until an official source confirms it" (no Fact Check key on the live site, so the claim stayed unverified) |
| Photos | JPEG, PNG or WebP, type checked from the bytes; sent to Gemini and the gates; text in the photo goes through the rules | "Photo" file field with a preview and alt text | `core/media.ts`, `ai/gemini.ts`, `ai/decisions.ts` | `tests/multimodal.test.ts`, `tests/ui.test.tsx`, `e2e/app.spec.ts` (photo-only submit) | `samples/prescription.png` → both medicines read, warfarin + aspirin warning |
| Messy medical history | Medications, conditions, allergies and symptoms extracted as written; brand names mapped to generics | "Messy medical history" example; free text | `clinical/schema.ts`, `clinical/drugs.ts` | `tests/clinical.test.ts`, `tests/schemas.test.ts`, `e2e/app.spec.ts` (happy path → interaction warning and QR) | Ecosprin and Brufen read as aspirin + ibuprofen, interaction flagged, air quality looked up |

## "Structured, verified, and life-saving actions"

| Part | How it is met | Code | Test | Live evidence |
|---|---|---|---|---|
| Structured | Zod schemas sent to Gemini as JSON Schema and used to validate its reply; FHIR R4 bundle, OASIS CAP 1.2 and Open311 GeoReport v2 drafts; every plan is checked against `PlanSchema` before it leaves the server | adapter `schema.ts` files, `clinical/fhir.ts`, `civic/dispatch.ts`, `core/types.ts` | `tests/schemas.test.ts`, `tests/clinical.test.ts` (FHIR validity), `tests/civic.test.ts` (CAP, Open311) | Packet, CAP and Open311 drafts released |
| Verified | Deterministic rules (emergency floor, interaction table, IMD and CPCB thresholds) and public data (Open-Meteo, USGS, Fact Check); every evidence item names its source and says whether it was verified; a lookup that fails is shown as unverified, never as a pass; a hash-chained ledger records every step; the circuit breaker stops low-confidence plans | `core/evidence.ts`, `core/ledger.ts`, `core/breaker.ts`, adapter `evidence.ts` files | `tests/pipeline.test.ts`, `tests/core.test.ts`; `npm run check:mutations` (12 of 12 rule breaks caught) | Evidence with `kind` and `verified` in every reply; two plans held for review |
| Life-saving actions | Emergency number first on any red flag, typed, spoken or photographed, even with every AI call failing; Tele-MANAS for self-harm; Good Samaritan guidance; ranked actions; signed handoff for the next clinician; drafts for authorities. Nothing is sent automatically: CAP and Open311 are drafts for a person to file | `core/floor.ts`, adapter `emergency.ts` and `actions.ts` files, `core/pipeline.ts` | `tests/clinical.test.ts`, `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (emergency with AI down) | "Call 112 now" first for the voice note and the accident |

## Safety beyond the statement

| Risk | Handling | Test |
|---|---|---|
| AI unavailable or overloaded (HTTP 503) | One retry, then the next model; if all fail, a `degraded` plan with floor actions or the fixed 112 safety net, never invented data | `tests/fallback.test.ts`, `tests/routes-service.test.ts`, `e2e/app.spec.ts`, `e2e/states.spec.ts`; live overload in [TESTING.md](TESTING.md#live-deployment-checks) |
| AI over-confident or manipulated | Circuit breaker; injection gate; floor cannot be downgraded | `tests/pipeline.test.ts`, `tests/security.test.ts` |
| Disguised uploads | File type from the bytes; mismatches rejected | `tests/multimodal.test.ts`, `e2e/app.spec.ts` |

## Honest scope notes

Traffic input is human reports (text, voice, photo), not a live traffic-speed feed. Weather values are point model estimates checked against IMD thresholds, not IMD declarations. The photo and voice inputs tested live are synthetic; real handwriting and noisy recordings were not tested. CI uses a local mock of the Gemini API; live behaviour comes from the runs in [TESTING.md](TESTING.md#live-deployment-checks).
