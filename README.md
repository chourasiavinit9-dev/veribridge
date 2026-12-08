# VeriBridge

**Live demo:** https://veribridge-five.vercel.app (no login, Gemini key set on the host). When Google's models are overloaded the AI results show as unavailable and the emergency rules still work ([TESTING.md](TESTING.md#live-deployment-checks)).

**Problem:** in a medical emergency, a road accident, a flood or a heat wave, the information people have is messy (a pile of prescriptions, a panicked voice note, a blurry photo, a viral forward) and the systems that can help (hospitals, disaster authorities, city services) need structured, trustworthy input. That gap costs time when time saves lives.
**Solution:** VeriBridge is a Gemini-powered universal bridge. It takes **text, voice, photos, traffic and weather reports, news forwards and messy medical history**, turns them into structured data, verifies every claim against deterministic rules and public data sources, and returns ranked, life-saving actions plus ready-to-file outputs in the formats those systems use (FHIR, CAP 1.2, Open311). When confidence is low it stops and asks for a human instead of guessing.

[![CI](https://github.com/chourasiavinit9-dev/veribridge/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)

## Chosen vertical

**Societal benefit: health and public safety for people in India**, built as one universal engine with pluggable adapters:

1. **Clinical adapter**: messy medical history, a photo of a prescription or a voice note about symptoms → emergency check, medicine-interaction warnings, air-quality advisory, and a signed FHIR handoff (QR) for the next clinician.
2. **Civic adapter**: a road accident or traffic report, a flood or heat emergency, or a viral news forward → emergency check, safety advice, weather/quake corroboration or fact-check evidence, and a draft CAP 1.2 alert or Open311 request for the authority to review.

## Every input named in the problem statement

| Input from the problem statement | How VeriBridge accepts it | What turns it into a verified action |
|---|---|---|
| **Voice** | Live dictation (Web Speech API, English or Hindi) into the text box, or an attached voice note (OGG/WhatsApp, MP3, WAV, AAC, FLAC) sent to Gemini | Gemini transcribes into `mediaText`; the deterministic emergency rules then run on the transcript, so "my husband has chest pain" spoken aloud triggers 112 |
| **Traffic** | Road accident or jam reports by text, voice or photo | Accident-with-injury rule → 112 + Good Samaritan guidance (MV Act s.134A); jams → avoid-route advice + Open311 road report |
| **Weather** | Flood or heat reports, plus the person's location | Open-Meteo daily rain and temperature checked against IMD thresholds (heavy rain ≥ 64.5 mm; heat ≥ 40 °C plains baseline, ≥ 45 °C heat-wave level); corroboration raises CAP certainty |
| **News** | A pasted or photographed forward | Google Fact Check Tools lookup; a false rating → "do not forward"; no rating → "hold until confirmed" (never treated as true) |
| **Photos** | JPEG, PNG or WebP up to 4 MB, file type checked from its bytes | Gemini reads prescriptions, strips, screenshots and scenes; visible text goes through the same rules |
| **Messy medical history** | Free text, prescription photo or voice note | Medicine-interaction table (brand → generic), emergency rules, air quality, signed FHIR bundle |

## Societal benefit

- **Faster, safer first action**: the emergency number comes first whenever a red flag is present, even if every AI call fails.
- **Fewer medication harms**: dangerous combinations such as warfarin with aspirin or ibuprofen are flagged for a pharmacist or doctor to confirm.
- **Less misinformation**: forwards are checked before they spread; "no fact-check found" is never presented as true.
- **Authorities get usable data**: reports become draft CAP 1.2 alerts and Open311 requests instead of unstructured messages.
- **Inclusive**: voice and photo input for people who cannot type easily, Hindi dictation, no login, works at 320 px, full keyboard and screen-reader support (WCAG 2.2 AA).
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

## Assumptions

- India focus: 112, 108, 101, Tele-MANAS 14416; CPCB air-quality and IMD weather thresholds. Emergency rules match English text (Hindi speech is handled through Gemini's transcript only when it is transcribed into words the rules recognise).
- The interaction table is a small curated seed, **not** a drug database; a missing pair never means "safe".
- Weather and air values are model estimates for one point (Open-Meteo), not official IMD or CPCB declarations; the UI says so.
- Traffic means people's reports of accidents and jams; there is no live traffic-speed feed.
- A signed QR proves the packet was not altered, not who the patient is.
- CAP and Open311 outputs are drafts. Nothing is transmitted.
- Inputs, photos and voice notes are not stored; caches are in memory per server instance.

## Not verified here (read before judging)

Live checks on the deployed app, 7 and 8 December 2026, most recently on commit `9cfe4d3` ([TESTING.md](TESTING.md#live-deployment-checks)): the traffic accident example, a medicine list, a synthetic prescription photo and a synthetic voice note all produced verified plans through Gemini (`gemini-3.5-flash-lite` for extraction, `gemini-decision-1` for gates). During one 12-minute window on 7 December, Google answered HTTP 503 for both extraction models; the app then returned the emergency floor or the "call 112" safety net, as designed.

**Not verified:** real handwriting, noisy or non-English voice notes, a manual screen-reader session, and the browser buttons on the live site (the live checks sent the same JSON through the API).
Not implemented: live video, live translation of the output, Google Maps routing, a full offline PWA, GRAP restrictions, openFDA label lookups.

## Setup

```bash
npm install
cp .env.example .env.local     # add GEMINI_API_KEY
npm run dev                    # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run lint` | ESLint, zero warnings |
| `npm run typecheck` | `tsc --noEmit`, strict |
| `npm test` / `npm run test:coverage` | Vitest unit, API and component (axe) tests |
| `npm run test:e2e` | Playwright E2E against a production build, with Gemini replaced by a local mock (`PW_CHANNEL=chrome` uses installed Chrome) |
| `npm run smoke:build` | Starts the production build and checks the key routes (run after `npm run build`) |
| `npm run check:exports` | Fails on exported names no other file uses |
| `npm run check:unused` | knip, then a CSS check: fails on unused files, exports, dependencies or CSS classes |
| `npm run check:links` | Fails on a relative Markdown link whose file or heading does not exist |
| `npm run check:mutations` | Breaks 12 safety rules one at a time; every break must fail a test |
| `npm run format` / `npm run format:check` | Prettier: format the code, or fail if it is not formatted |
| `npm run smoke:live` | Real Gemini calls through the app's own extractor and decider (needs a key in `.env.local`) |
| `node tools/check-live.mts <url>` | Sends the four sample inputs to a deployment and saves the replies |
| `npm run score` | Hack2Skill pre-submit gate |

**No-login demo path:** open the app and press one of the four example buttons (messy medical history, viral news forward, traffic accident, weather emergency), or attach a photo or voice note.
Gemini model documentation used for these choices: https://ai.google.dev/gemini-api/docs/changelog

## Documentation

This README is the entry point; every other document is one level down and covers one topic.

| Document | What it covers |
|---|---|
| [SCORECARD.md](SCORECARD.md) | Proof and command per judged criterion, plus the self-audit history with before and after numbers |
| [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | Requirement → feature → file → test matrix |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, request flow, failure modes, design decisions, how to add an adapter |
| [AI.md](AI.md) | Models, prompts, schemas, fallback, sanitising |
| [API_DOCS.md](API_DOCS.md) | Every route: input, responses, error codes |
| [SECURITY.md](SECURITY.md) | Threat model, validation, headers, rate limits, known limits |
| [CODE_QUALITY.md](CODE_QUALITY.md) | Standards, the rule that enforces each, measured numbers |
| [TESTING.md](TESTING.md) | Commands, suite map, coverage, live checks, what is not covered; real output in [test-results.txt](test-results.txt) |
| [EFFICIENCY.md](EFFICIENCY.md) | Model calls, caching, bundle size, live latency and tokens |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | WCAG 2.2 AA work, axe coverage, manual checks |
| [UI_CONTRACT.md](UI_CONTRACT.md) | The one API contract a replacement UI needs |
| [tools/README.md](tools/README.md) | The gate and the helper scripts |

The UI is a lime-and-blue bento layout (1, 2 or 12 columns), tested at six viewports from 320 to 1920 px and installable via `src/app/manifest.ts`.
