# Problem alignment

> Build a Gemini-powered App that solves for societal benefit by acting as a universal bridge between human intent and complex systems. Participants must create a functional interface that takes unstructured, messy, real-world inputs that can be anything (voice, traffic, weather, news, photos or a messy stack of medical history) and instantly converts them into structured, verified, and life-saving actions.

Paths are under `src/` unless they start with `tests/` or `e2e/`.

## Traceability matrix

| Phrase | Feature | Files | Tests |
|---|---|---|---|
| Gemini-powered | Multimodal structured extraction with fallback, plus Decisions gates | `lib/ai/` | `tests/ai.test.ts`, `tests/fallback.test.ts` |
| universal bridge, societal benefit | One pipeline, a clinical and a civic adapter | `lib/core/analysisPipeline.ts`, `lib/core/adapterRegistry.ts` | `tests/pipeline.test.ts` |
| complex systems | FHIR R4, CAP 1.2 and Open311 outputs | `lib/adapters/clinical/buildClinicalPlan.ts`, `lib/adapters/civic/buildCivicPlan.ts` | `tests/clinical.test.ts`, `tests/civic.test.ts` |
| functional interface | Form, examples, attachments, dictation, location, result view | `components/`, `hooks/` | `tests/ui.test.tsx`, `e2e/app.spec.ts` |
| unstructured, messy | Any mix of free text, photo and voice note | `lib/core/bridgeSchemas.ts`, `lib/core/mediaValidation.ts` | `tests/multimodal.test.ts`, `tests/schemas.test.ts` |
| voice | Dictation (en-IN, hi-IN) and voice notes; rules run on the transcript | `components/workbench/VoiceDictation.tsx`, `lib/core/analysisPipeline.ts` | `tests/ui.test.tsx`, `tests/multimodal.test.ts`, `e2e/app.spec.ts` |
| traffic | Accident rule → 112 and Good Samaritan advice; jam → route advice and a draft report | `lib/adapters/civic/civicRules.ts`, `lib/adapters/civic/buildCivicPlan.ts` | `tests/traffic-weather.test.ts`, `e2e/app.spec.ts` |
| weather | Flood and heat reports checked against IMD thresholds; air quality for health | `lib/adapters/civic/weatherThresholdCheck.ts`, `lib/adapters/clinical/airQualityIndex.ts` | `tests/traffic-weather.test.ts`, `tests/clinical.test.ts` |
| news | Claims looked up; hold or "do not forward" | `lib/adapters/civic/factCheckLookup.ts`, `lib/adapters/civic/verifyCivicReport.ts` | `tests/civic.test.ts`, `tests/pipeline.test.ts` |
| photos | Type checked from bytes; read by Gemini; visible text goes through the rules | `lib/core/mediaValidation.ts`, `lib/ai/geminiExtraction.ts` | `tests/multimodal.test.ts`, `e2e/app.spec.ts` |
| medical history | Medicines, conditions, allergies; brand names mapped; interaction warnings | `lib/adapters/clinical/matchMedicineInteractions.ts`, `lib/data/drugInteractions.ts` | `tests/clinical.test.ts` |
| instantly | Parallel calls, content-hash cache, rules before any AI | `lib/core/parallelModelCalls.ts` | `tests/pipeline.test.ts` |
| structured | Zod schemas for model output and for every plan | `lib/core/bridgeSchemas.ts`, `clinicalExtractSchema.ts`, `civicExtractSchema.ts` | `tests/schemas.test.ts` |
| verified | Rules and public data; sources shown; unverified marked; hash-chained ledger | `lib/core/unverifiedEvidence.ts`, `lib/core/hashChainedLedger.ts`, `lib/core/circuitBreaker.ts` | `tests/core.test.ts`, `tests/pipeline.test.ts` |
| life-saving actions | 112 first on red flags, Tele-MANAS, ranked actions, signed handoff | `lib/core/emergencyFloor.ts`, `clinicalRules.ts`, `civicRules.ts` | `tests/clinical.test.ts`, `e2e/app.spec.ts` |

## Covered only partly

| Area | Limit |
|---|---|
| Traffic | People's reports only; there is no live traffic or speed feed, and no routing |
| Weather and air | Open-Meteo estimates for one point, not official IMD or CPCB declarations |
| News | Needs a Fact Check key; the live site has none, so claims stay unverified and are held |
| Voice and photos | Live checks used synthetic samples; real handwriting and noisy audio are untested |
| Languages | Emergency rules match English; Hindi works only as far as the transcript matches them |
| Medical history | The interaction table is a small seed; a missing pair never means safe |
| Actions | CAP and Open311 are drafts for a person to file; nothing is sent |

Live evidence for each input type: [README](README.md#real-example-for-each-input-type).
