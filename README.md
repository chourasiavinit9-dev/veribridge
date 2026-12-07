# VeriBridge

**Live demo:** https://veribridge-five.vercel.app (no login). As of 7 December 2026 the host has no Gemini key, so the emergency rules work and AI results show as unavailable.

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
| Gemini extraction fails or returns invalid JSON | Zod validation | `degraded`: floor actions, or the fixed "If anyone is in danger, call 112" safety net; nothing invented |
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

Adding a domain = one adapter registered in `src/lib/core/registry.ts` ([ADAPTERS.md](ADAPTERS.md)). The pipeline does not change.

## Assumptions

- India focus: 112, 108, 101, Tele-MANAS 14416; CPCB air-quality and IMD weather thresholds. Emergency rules match English text (Hindi speech is handled through Gemini's transcript only when it is transcribed into words the rules recognise).
- The interaction table is a small curated seed, **not** a drug database; a missing pair never means "safe".
- Weather and air values are model estimates for one point (Open-Meteo), not official IMD or CPCB declarations; the UI says so.
- Traffic means people's reports of accidents and jams; there is no live traffic-speed feed.
- A signed QR proves the packet was not altered, not who the patient is.
- CAP and Open311 outputs are drafts. Nothing is transmitted.
- Inputs, photos and voice notes are not stored; caches are in memory per server instance.

## Not verified here (read before judging)

Live checks run on 7 December 2026:

- **Passed:** the Decisions API smoke test (response shape and prompt-injection detection). The block-list input format the app sends was also accepted, with text alone and with text plus a 1x1 placeholder image.
- **Passed once:** the smoke test's simplified text extraction on `gemini-3.5-flash-lite`.
- **Not passed:** the same extraction on the default `gemini-3.8-flash`, and on 3.7, 3.6 and 3.5 Flash and 3.1 Flash-Lite, returned HTTP 503 ("high demand"). Set `GEMINI_MODEL` to use another model.

**Still not verified live:** the app's own full extraction request, real photo reading, voice-note transcription and audio input to the Decisions API. These are covered by tests with injected fakes only. Run `GEMINI_API_KEY=... npm run smoke:live` (add `SMOKE_IMAGE=... SMOKE_AUDIO=...` for a real photo and voice note).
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
| `npm run test:e2e` | Playwright E2E against a production build (`PW_CHANNEL=chrome` uses installed Chrome) |
| `npm run smoke:live` | Real Gemini calls (needs a key) |
| `npm run score` | Hack2Skill pre-submit gate |

**No-login demo path:** open the app and press one of the four example buttons (messy medical history, viral news forward, traffic accident, weather emergency), or attach a photo or voice note.
Gemini model documentation used for these choices: https://ai.google.dev/gemini-api/docs/changelog

## Evidence by criterion

| Criterion | Evidence |
|---|---|
| Problem alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) |
| Security | [SECURITY.md](SECURITY.md), `src/lib/http/secureRoute.ts`, `src/lib/core/media.ts`, `next.config.mjs` |
| Code quality | [CODE_QUALITY.md](CODE_QUALITY.md), `eslint.config.mjs` |
| Testing | [TESTING.md](TESTING.md), [test-results.txt](test-results.txt) |
| Efficiency | [EFFICIENCY.md](EFFICIENCY.md) |
| Accessibility | [ACCESSIBILITY.md](ACCESSIBILITY.md) |
| API | [API_DOCS.md](API_DOCS.md) |
| Architecture and AI | [ARCHITECTURE.md](ARCHITECTURE.md), [AI.md](AI.md) |
| Summary scorecard | [SCORECARD.md](SCORECARD.md) |
| Replaceable UI | [UI_CONTRACT.md](UI_CONTRACT.md) |
| Responsive, installable UI | Lime-and-blue bento layout (1, 2 or 12 columns), animated, tested at six viewports from 320 to 1920 px; installable via `src/app/manifest.ts` |
