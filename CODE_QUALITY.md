# Code quality

## Annotated tree

```text
src/
├─ app/                          Next.js App Router
│  ├─ layout.tsx, page.tsx       page shell; home page (rendered per request for the CSP nonce)
│  ├─ manifest.ts                web app manifest
│  └─ api/                       four routes: parse, call one service, shape the reply
│     ├─ bridge/analyze/         POST: bridgeService.analyze
│     ├─ packet/verify/          POST: bridgeService.verifyHandoff
│     └─ adapters/, health/      GET: input types; liveness
├─ proxy.ts                      per-request Content Security Policy nonce
├─ components/                   presentation only
│  ├─ workbench/                 the input form: AnalysisForm (entry), BridgeForm, MessyTextBox, attachments, location, dictation
│  ├─ results/                   ResultRegion, PlanView, ArtifactView
│  └─ layout/                    SiteHeader, Hero, AboutCard, HowItWorks, WaveformStrip, Starburst
├─ hooks/                        client state: useAnalyzeRequest, useAnalysisForm, useAttachmentInput, useDeviceLocation, useDictation
├─ styles/                       CSS by purpose: tokens, base, cards, forms, plan, motion, responsive
└─ lib/
   ├─ constants.ts               every enum, limit, threshold and error code
   ├─ contentCache.ts, logger.ts LRU cache and its hash key; server logging
   ├─ core/                      the domain pipeline (no UI, no network of its own)
   │  ├─ bridgeService.ts        entry: runs the pipeline with live providers
   │  ├─ analysisPipeline.ts     intake, model calls, floor, gates, verify, plan, ledger
   │  ├─ adapterContract.ts, adapterRegistry.ts     what an adapter is; the list of adapters
   │  ├─ bridgeSchemas.ts        Zod schemas and types shared by API, pipeline and UI
   │  └─ circuitBreaker, emergencyFloor, hashChainedLedger, parallelModelCalls, signedPacket, mediaValidation, unverifiedEvidence
   ├─ adapters/clinical/         clinicalAdapter (entry), Rules, ExtractSchema, verifyClinicalInput, buildClinicalPlan,
   │                             matchMedicineInteractions, airQualityIndex, fhirBundle
   ├─ adapters/civic/            civicAdapter (entry), Rules, ExtractSchema, verifyCivicReport, buildCivicPlan,
   │                             factCheckLookup, earthquakeFeedCheck, weatherThresholdCheck, dispatchDrafts
   ├─ ai/                        Gemini extraction and decisions, model fallback, sanitizing, public-data lookup, provider interfaces
   ├─ data/                      reference tables, no logic
   ├─ http/                      secureRoute, rateLimit, contentSecurityPolicy
   └─ client/                    readAttachmentFile
```

## Layer rules

Each rule held in the code before it was written down, and is enforced by `npm run lint` (`eslint.config.mjs`). A probe file that breaks each rule is rejected by ESLint.

| Rule | Check by hand | ESLint |
|---|---|---|
| `lib/core`, `lib/adapters`, `lib/data`: no React, no framework import | `grep -rnE "from '(react\|next)" src/lib/core src/lib/adapters src/lib/data` prints nothing | `no-restricted-imports` |
| The same folders: no DOM and no direct network (providers are injected) | `grep -rnE "\b(window\|document\|navigator\|localStorage\|FileReader)\b\|fetch\(" src/lib/core src/lib/adapters src/lib/data` prints nothing | `no-restricted-globals` |
| Adapters never import the pipeline, the service or the registry | `grep -rnE "analysisPipeline\|bridgeService\|adapterRegistry" src/lib/adapters` prints nothing | `no-restricted-imports` |
| Nothing under `lib` imports a component or a hook | `grep -rnE "from '@/(components\|hooks)" src/lib` prints nothing | `no-restricted-imports` |
| Routes parse, call one service and shape the reply: they import no adapter, model, data table or UI code (the routes are 11 to 21 lines) | `grep -rnE "@/lib/(adapters\|ai\|data)\|@/components\|@/hooks" src/app/api` prints nothing | `no-restricted-imports` |
| Components present: no `useState` or `useReducer`, no `fetch`, no server code | `grep -rnE "use(State\|Reducer)\b\|fetch\(" src/components` prints nothing | `no-restricted-imports`, `no-restricted-globals` |
| Hooks import no component and no server code | `grep -rnE "from '@/components" src/hooks` prints nothing | `no-restricted-imports` |
| Inside `src`, another folder is imported with `@/`, never `../` | `grep -rn "from '\.\./" src` prints nothing | `no-restricted-imports` |

The check by hand found one exception, which is fixed: `AboutCard` read the adapter registry itself, so `page.tsx` now passes it the count.

## Compiler strictness

From `tsconfig.json`, checked by `npm run typecheck`:

```text
strict                       true      noUnusedLocals               true
noUncheckedIndexedAccess     true      noUnusedParameters           true
noImplicitReturns            true      noFallthroughCasesInSwitch   true
isolatedModules              true      allowJs                      false
```

`skipLibCheck` is `true`, so the type declarations of dependencies are not checked. ESLint also bans `any`, type assertions (except `as const`) and the non-null `!`, and enforces the size limits in `eslint.config.mjs`: functions of 25 lines (60 in tests), complexity 10, nesting depth 3, 4 parameters, files of 300 lines and lines of 120 characters.

## Real output

From a clean clone of commit `9e0b7ae`, the last commit before this document, on 9 December 2026. The outputs are copied exactly, and every command exited 0. The repository has no `npm run knip`; knip is `npm run check:unused`, which then runs `tools/check-css.mts`.

```text
$ npm run lint

> veribridge@1.0.0 lint
> eslint . --max-warnings 0

$ npm run typecheck

> veribridge@1.0.0 typecheck
> tsc --noEmit

$ npm run check:unused

> veribridge@1.0.0 check:unused
> knip --no-progress && node tools/check-css.mts

0 unused CSS classes in src/styles.

=============================== Coverage summary ===============================
Statements   : 100% ( 959/959 )
Branches     : 100% ( 451/451 )
Functions    : 100% ( 320/320 )
Lines        : 100% ( 831/831 )
================================================================================

$ npm run build

> veribridge@1.0.0 build
> next build

▲ Next.js 16.5.0 (Turbopack)
✓ Running next.config.mjs took 7ms

  Creating an optimized production build ...
✓ Compiled successfully in 1011ms
  Running TypeScript ...
  Finished TypeScript in 1558ms ...
  Collecting page data using 9 workers ...
  Generating static pages using 9 workers (0/9) ...
  Generating static pages using 9 workers (2/9) 
  Generating static pages using 9 workers (4/9) 
  Generating static pages using 9 workers (6/9) 
✓ Generating static pages using 9 workers (9/9) in 117ms
  Finalizing page optimization ...

Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /api/adapters
├ ƒ /api/bridge/analyze
├ ƒ /api/health
├ ƒ /api/packet/verify
├ ○ /icon.svg
└ ○ /manifest.webmanifest


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Measured size

| Measure | Value | How |
|---|---|---|
| Source files in `src` | 81 files, 4,345 lines; median 43 lines, longest 190 (`src/lib/core/analysisPipeline.ts`) | `git ls-files 'src/*.ts' 'src/*.tsx'`, `wc -l` |
| Longest function in `src` | 24 lines (`AdapterPicker`) | ESLint `max-lines-per-function` with `max: 1` |
| `any`, type assertions, non-null `!` | 0 each in `src`, `tests`, `e2e`, `tools` | TypeScript parser walk |
| Duplicated blocks of 6 lines or more | 0 | `npx jscpd@5.4.3 src tests e2e tools --min-lines 6` |
| `eslint-disable` comments | 2, each with its reason | `git grep eslint-disable` |

## Conventions

- **File names** in `src`: camelCase modules named for what they do (`circuitBreaker.ts`), PascalCase components, `use…` hooks; the only exceptions are the names Next.js requires (`route.ts`, `page.tsx`, `layout.tsx`, `manifest.ts`, `proxy.ts`). There are no index files.
- **One component per file:** every `.tsx` file exports exactly one component, named like the file. Small private sub-components stay beside their parent.
- **Header comment:** all 81 source files open with one line saying what the file is for (below `'use client'` where there is one).
- **Imports:** `@/` across folders, `./` within one (enforced).
- **Numbers:** named constants in `src/lib/constants.ts` or `src/lib/data` (`no-magic-numbers`).
- **Failures as discriminated unions:** `AttachmentResult` in `readAttachmentFile.ts` (`ok: true` or `ok: false`), `BridgeState` in `useAnalyzeRequest.ts` (a `phase` field), and `Plan['status']`.
- **Outside data** is parsed with Zod, not asserted. Guard clauses over nesting; lists are built with `map`, `filter` and spreads.

## Scripts kept in `tools/`

| Script | Reason |
|---|---|
| `smoke-build.mts` | Boots the production build and enforces the first-load budget |
| `check-css.mts` | Fails on a CSS class no component uses; knip and ESLint do not read CSS |
| `check-links.mts` | Fails on a broken relative link or heading in the docs |
| `smoke-live.mts`, `sourceLoader.mts` | Real Gemini calls through the app's own code; the loader lets Node load `src` with the `@/` alias |
