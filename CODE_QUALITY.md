# Code quality

## Code map

| Folder | One responsibility | Entry file |
|---|---|---|
| `src/app` | Page shell, home page and the four API routes | `src/app/page.tsx` |
| `src/components` | One React component per file; small private sub-components stay beside their parent | `src/components/AnalysisForm.tsx` |
| `src/hooks` | Client state and browser APIs | `src/hooks/useAnalyzeRequest.ts` |
| `src/lib/core` | The analysis pipeline, circuit breaker, ledger, shared schemas | `src/lib/core/bridgeService.ts` |
| `src/lib/adapters/clinical` | Medical logic: rules, verification, plan, FHIR | `src/lib/adapters/clinical/clinicalAdapter.ts` |
| `src/lib/adapters/civic` | Civic logic: rules, verification, plan, CAP and Open311 drafts | `src/lib/adapters/civic/civicAdapter.ts` |
| `src/lib/ai` | Model and public-data access behind interfaces | `src/lib/ai/aiProviders.ts` |
| `src/lib/data` | Reference tables, no logic | `src/lib/data/cpcbAirQualityBands.ts` |
| `src/lib/http` | Route wrapper, rate limit, CSP | `src/lib/http/secureRoute.ts` |
| `tools` | Scripts that CI or an npm script runs | `tools/smoke-build.mts` |

Files are named for what they do (`verifyClinicalInput.ts`, `circuitBreaker.ts`, `hashChainedLedger.ts`). There are no index files.

## Measured size

| Measure | Value | How |
|---|---|---|
| Source files in `src` | 80 files, 4,339 lines | `git ls-files 'src/*.ts' 'src/*.tsx'`, `wc -l` |
| Median and longest source file | 42 lines; 190 (`src/lib/core/analysisPipeline.ts`) | same list |
| Longest function in `src` | 24 lines (`AdapterPicker`) | ESLint `max-lines-per-function` with `max: 1` |
| Files without a purpose comment above the imports | 0 of 80 | first line of each file |
| `../` imports in `src` | 0 | `git grep "from '\.\./" -- src` |
| `any`, type assertions (except `as const`), non-null `!` | 0 each | TypeScript parser walk over `src`, `tests`, `e2e`, `tools` |
| Duplicated blocks of 6 lines or more | 0 | `npx jscpd@5.4.3 src tests e2e tools --min-lines 6` |
| `eslint-disable` comments | 2, each with its reason | `git grep eslint-disable` |

## Enforced rules

All run in CI (`.github/workflows/ci.yml`).

| Rule | Command |
|---|---|
| TypeScript `strict` plus unused, unchecked-index and implicit-return checks | `npm run typecheck` |
| Zero warnings: typescript-eslint, jsx-a11y, react-hooks, sonarjs | `npm run lint` |
| Functions ≤ 25 lines (60 in tests), complexity ≤ 10, depth ≤ 3, parameters ≤ 4, files ≤ 300 lines, lines ≤ 120 | `npm run lint` (limits in `eslint.config.mjs`) |
| No `any`, type assertions, non-null `!`, unnamed numbers (outside `src/lib/data` and unit tests), nested ternaries | `npm run lint` |
| Inside `src`, imports from another folder use `@/`, never `../` | `npm run lint` (`no-restricted-imports`) |
| One format (Prettier, width 120) | `npm run format:check` |
| No unused file, export or dependency | `npm run check:unused` (knip) |
| 100% unit-test coverage of `src` | `npm run test:coverage` |

## Why each script in `tools/` is kept

| Script | Reason |
|---|---|
| `smoke-build.mts` | Boots the production build and enforces the first-load budget; nothing else does |
| `check-css.mts` | Fails on a CSS class no component uses; knip and ESLint do not read CSS (runs inside `npm run check:unused`) |
| `check-links.mts` | Fails on a broken relative link or heading in the docs (`npm run check:links`) |
| `smoke-live.mts`, `sourceLoader.mts` | Real Gemini calls through the app's own code; the loader lets Node load `src` with the `@/` alias |

## Naming and style

- Functions start with a verb (`evaluateBreaker`, `buildCapXml`); components are nouns and match their file name; booleans read as states (`isTransient`, `hasInput`, `tripped`).
- Behaviour depends on typed fields (`evidence.kind`, gate names), never on ids or display text.
- Outside data is parsed with Zod, not asserted. Guard clauses over nesting; lists are built with `map`, `filter` and spreads.
- Every source file starts with one comment saying what it is for; comments elsewhere say why.
