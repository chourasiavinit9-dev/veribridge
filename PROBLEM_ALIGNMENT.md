# Problem alignment

Problem statement (Societal Benefit): *Build a Gemini-powered App that solves for societal benefit by acting as a universal bridge between human intent and complex systems. Participants must create a functional interface that takes unstructured, messy, real-world inputs that can be anything (voice, traffic, weather, news, photos or a messy stack of medical history) and instantly converts them into structured, verified, and life-saving actions.*

## Traceability matrix: every phrase of the statement

| Requirement (quoted) | Feature | Files | Tests |
|---|---|---|---|
| "Gemini-powered" | One multimodal Gemini structured-output call (text + photo + audio) with an ordered model fallback, and one Decisions API call for calibrated gates | `src/lib/ai/gemini.ts`, `fallback.ts`, `decisions.ts` | `tests/ai.test.ts`, `tests/fallback.test.ts`; live: deployment checks in [TESTING.md](TESTING.md#live-deployment-checks), `tools/smoke-live.mts` |
| "solves for societal benefit" | Emergency-first actions, medication safety, misinformation checks, disaster and road-safety reporting; voice, photo, Hindi dictation and full accessibility for inclusion | README "Societal benefit", adapters | `tests/pipeline.test.ts`, `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` |
| "universal bridge" | One four-stage pipeline; domains plug in as adapters | `src/lib/core/pipeline.ts`, `adapter.ts`, `registry.ts`, [ARCHITECTURE.md](ARCHITECTURE.md#adding-an-adapter) | `tests/pipeline.test.ts`, `tests/core.test.ts` |
| "between human intent and complex systems" | Output in the formats complex systems use: FHIR R4 (health records), OASIS CAP 1.2 (public alerts), Open311 (city services) | `clinical/fhir.ts`, `civic/dispatch.ts` | `tests/clinical.test.ts`, `tests/civic.test.ts` |
| "functional interface" | Accessible form with examples, photo and voice inputs, dictation, location; result view with actions, evidence, ledger and QR | `src/components/*`, `src/hooks/*` | `tests/ui.test.tsx`, `e2e/app.spec.ts` |
| "unstructured, messy, real-world inputs that can be anything" | Any mix of free text, photo and voice note; at least one required | `src/lib/core/types.ts`, `src/lib/core/media.ts` | `tests/multimodal.test.ts` |
| "(voice," | Web Speech dictation (en-IN, hi-IN) and voice-note upload transcribed by Gemini; rules run on the transcript | `components/VoiceDictation.tsx`, `AttachmentField.tsx`, `core/pipeline.ts` (`mediaFloor`) | `tests/ui.test.tsx` (dictation), `tests/multimodal.test.ts` (speech-only emergency) |
| "traffic," | Road accident and jam reports: injury rule → 112 + Good Samaritan; jam → avoid-route advice + Open311 | `civic/emergency.ts`, `civic/advice.ts`, `civic/index.ts` | `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (traffic example) |
| "weather," | Flood and heat reports checked against Open-Meteo with IMD thresholds; air quality on the CPCB scale for health | `civic/weather.ts`, `clinical/aqi.ts` | `tests/traffic-weather.test.ts`, `tests/clinical.test.ts` |
| "news," | Forwarded claims checked with Google Fact Check Tools; hold or do-not-forward | `civic/factcheck.ts` | `tests/civic.test.ts`, `tests/pipeline.test.ts` |
| "photos" | JPEG/PNG/WebP, type verified from bytes, sent to Gemini and to the gates; text in the photo goes through the rules | `core/media.ts`, `ai/gemini.ts`, `ai/decisions.ts` | `tests/multimodal.test.ts`, `e2e/app.spec.ts` (photo-only submit) |
| "or a messy stack of medical history)" | Medications, conditions, allergies, symptoms; brand → generic mapping | `clinical/schema.ts`, `clinical/drugs.ts` | `tests/clinical.test.ts` |
| "instantly" | Extraction and gates in parallel; content-hash cache (zero model calls on repeat); emergency rules run before any AI | `core/models.ts`, `core/pipeline.ts` | `tests/pipeline.test.ts`, `tests/multimodal.test.ts` (caching) |
| "converts them into structured" | Zod schemas sent to Gemini as JSON Schema and used to validate the reply | adapter `schema.ts` files | `tests/core.test.ts`, `tests/pipeline.test.ts` |
| "verified" | Verification stage (rules and public data), `verified` on every action and evidence item, hash-chained ledger, signed packet, confidence circuit breaker | `core/ledger.ts`, `core/breaker.ts`, `clinical/packet.ts` | `tests/core.test.ts`, `tests/clinical.test.ts` |
| "and life-saving actions" | 112 first on red flags (typed, spoken or photographed), Tele-MANAS for self-harm, heatstroke and accident guidance, interaction warnings, flood and heat advice, CAP drafts | `clinical/emergency.ts`, `civic/emergency.ts`, `civic/advice.ts`, `core/floor.ts` | `tests/clinical.test.ts`, `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` |

## Every input type: what a judge can click, the code path, the test

| Input named in the statement | Visible UI path (home page) | Code path | Tests |
|---|---|---|---|
| Voice | "Start dictation" button (English or Hindi; a text alternative where the browser has no speech API) and the "Voice note" file field | `VoiceDictation.tsx`, `AttachmentField.tsx` → `media.ts` → `gemini.ts` (`mediaText`) → `pipeline.ts` (`mediaFloor`) | `tests/ui.test.tsx`, `tests/components.test.tsx`, `tests/multimodal.test.ts` (speech-only emergency); live: synthetic voice note → `emergency` ([TESTING.md](TESTING.md#live-deployment-checks)) |
| Traffic | "Traffic accident" example; "Disaster, traffic, weather or news report" choice | `civic/emergency.ts`, `civic/advice.ts`, `civic/dispatch.ts` | `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` (traffic example → 112 and Good Samaritan); live: `emergency` |
| Weather | "Weather emergency" example (fills the text and location) | `civic/weather.ts` (Open-Meteo vs IMD thresholds), `clinical/aqi.ts` | `tests/traffic-weather.test.ts`, `tests/clinical.test.ts`, `e2e/app.spec.ts` ("every input … has a visible control") |
| News | "Viral news forward" example | `civic/factcheck.ts`, `civic/index.ts` (hold or do-not-forward) | `tests/civic.test.ts`, `tests/pipeline.test.ts`, `tests/edges.test.ts` |
| Photos | "Photo" file field with preview | `media.ts` (magic bytes) → `gemini.ts`, `decisions.ts` | `tests/multimodal.test.ts`, `e2e/app.spec.ts` (photo-only submit); live: synthetic prescription photo → both medicines read |
| Messy medical history | "Messy medical history" example; "Medical history, medicines or symptoms" choice; free text | `clinical/schema.ts`, `clinical/drugs.ts`, `clinical/fhir.ts`, `clinical/packet.ts` | `tests/clinical.test.ts`, `tests/schemas.test.ts`, `e2e/app.spec.ts` (happy path → interaction warning and QR) |

## Safety beyond the statement

| Risk | Handling | Test |
|---|---|---|
| AI unavailable or overloaded (HTTP 503) | One retry, then the next model; if all fail, a `degraded` plan with floor actions or the fixed 112 safety net, never invented data | `tests/fallback.test.ts`, `tests/routes-service.test.ts`, `tests/pipeline.test.ts`, `e2e/app.spec.ts`, `e2e/states.spec.ts`; live overload in [TESTING.md](TESTING.md#live-deployment-checks) |
| AI over-confident or manipulated | Circuit breaker; injection gate; floor cannot be downgraded | `tests/pipeline.test.ts` |
| Disguised uploads | File type from magic bytes; mismatches rejected | `tests/multimodal.test.ts`, `e2e/app.spec.ts` |

## Honest scope notes

Traffic input is human reports (text, voice, photo), not a live traffic-speed feed. Weather values are point model estimates checked against IMD thresholds, not IMD declarations. Live Gemini behaviour was checked on the deployment on 7 December 2026 ([TESTING.md](TESTING.md#live-deployment-checks)); CI uses a local mock of the Gemini API.
