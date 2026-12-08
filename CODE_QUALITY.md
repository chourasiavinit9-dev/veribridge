# Code quality

Every standard below is enforced by a tool that runs in CI (`.github/workflows/ci.yml`) and in the gate (`npm run score`). The history of how the code got here, with before and after counts, is in [SCORECARD.md](SCORECARD.md#audit-history).

## Standards and the rule behind each

| Standard | Enforcement |
|---|---|
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch` | `tsconfig.json`, `npm run typecheck` |
| ESLint over `src`, `tests`, `e2e` and `tools`, zero warnings: typescript-eslint, jsx-a11y, react-hooks and eslint-plugin-sonarjs (recommended) | `npm run lint` (`eslint . --max-warnings 0`) |
| Functions at most 25 lines (60 in test files), cyclomatic and cognitive complexity at most 10, nesting depth at most 3, at most 4 parameters, files at most 300 lines, lines at most 120 characters | `max-lines-per-function`, `complexity`, `sonarjs/cognitive-complexity`, `max-depth`, `max-params`, `max-lines`, `max-len`; the numbers are in one `LIMITS` object in `eslint.config.mjs` |
| No unnamed numbers: only 0, 1, -1 and 2 may appear bare; everything else is a named constant | `no-magic-numbers`; reference tables live in `src/lib/data/` (exempt, every table named and sourced); unit-test fixtures are exempt |
| No nested ternaries, `===` only | `no-nested-ternary`, `eqeqeq` |
| No type assertions (`as const` allowed) and no non-null `!` | `@typescript-eslint/consistent-type-assertions` (`assertionStyle: 'never'`), `@typescript-eslint/no-non-null-assertion` |
| No unreachable code, empty blocks, useless `catch` or `return`, constant conditions, self-comparisons or unsafe `finally` | `no-unreachable`, `no-empty`, `no-useless-catch`, `no-useless-return`, `no-constant-condition`, `no-self-compare`, `no-unsafe-finally` |
| No `any`, no duplicate imports, sorted imports, no `console` outside `tools/` | `@typescript-eslint/no-explicit-any`, `no-duplicate-imports`, `simple-import-sort`, `no-console` |
| No regexes that can backtrack badly or are hard to read; no commands resolved from `PATH` | `sonarjs/super-linear-regex`, `sonarjs/regex-complexity`, `sonarjs/no-os-command-from-path` |
| Every `eslint-disable` carries its reason; stale ones fail | `reportUnusedDisableDirectives: 'error'` |
| One code format | Prettier 3.10.1 (`.prettierrc.json`, width 120), `npm run format:check`; Markdown and saved output are excluded (`.prettierignore`) |
| No unused files, exports, dependencies or CSS classes | `npm run check:unused` (knip 6.48.0 with `knip.json`, then `tools/check-css.mts`) and `npm run check:exports` (`tools/check-exports.mts`) |
| No broken relative links in the docs | `npm run check:links` (`tools/check-links.mts`) |

## Structure

- **One direction of dependency**: route → service → pipeline → adapter → provider ([ARCHITECTURE.md](ARCHITECTURE.md#layers)). Routes only parse, call a service and shape the response: `/api/bridge/analyze` calls `analyze` and `/api/packet/verify` calls `verifyHandoff`, both in `src/lib/core/service.ts`, and both answer invalid input through `validationError`.
- **One place each**: enums, limits, thresholds, HTTP statuses, error codes, emergency numbers and brand colours in `src/lib/constants.ts`; reference tables (CPCB breakpoints, file signatures) in `src/lib/data/`; shared Zod schemas and inferred types in `src/lib/core/types.ts`; each adapter's extraction schema in its own `schema.ts`.
- **Pure pipeline stages**: `intake`, `mediaFloor`, `gateStage`, `decidedPlan` and `degradedPlan` each return their data plus ledger notes; `withLedger` is the only ledger writer. The only I/O after the model calls is `verifyAndDraft`.
- **One file per job in each adapter**: `schema`, `gates`, `emergency`, `evidence`, `actions`, `artifacts`, `plan`, and an `index.ts` that only wires them.
- **Typed end to end, with no casts**: evidence has a typed `kind`, gate names are an enum, artifacts have a schema, and `defineAdapter` keeps each adapter's extraction type behind `withDefinition`, so the registry needs no `any` and no `as`.
- **Immutable data flow**: lists are built with `map`, `filter`, `flatMap` and spreads; there is no `push` in `src`.
- **Small UI pieces**: components are presentational and split into typed sub-components; client logic lives in hooks (`useVeriBridge`, `useWorkbenchForm`, `useAttachmentInput`, `useDeviceLocation`).
- **Tools are typed too**: the gate is split by dimension under `tools/score/`, and every tool is a `.mts` file that is typechecked and linted with the app ([tools/README.md](tools/README.md)).

## Measured numbers

Measured on 8 December 2026 at the commit that last changed this file.

| Measure | Value | How it was measured |
|---|---|---|
| Source in `src` (`.ts`, `.tsx`) | 81 files, 4,133 lines | `git ls-files 'src/*.ts' 'src/*.tsx' \| xargs cat \| wc -l` |
| Tests, E2E and tools | 47 files, 4,931 lines | same, over `tests`, `e2e` and `tools` |
| Lint findings | 0 errors, 0 warnings | `npm run lint` |
| Unit-test coverage of `src` | 100% statements, branches, functions and lines (enforced as a threshold) | `npm run test:coverage` |
| Longest line in any code file | 120 characters | `awk` over all tracked `.ts`, `.tsx`, `.mts`, `.mjs` and `.css` files |
| Longest function | 24 lines in `src` and `tools` (`AdapterPicker`); 59 in tests (limit 60) | ESLint `max-lines-per-function` with `max: 1`, blank lines and comments skipped |
| Highest cyclomatic complexity | 8 in `src` (`verifyPacket`); 10 in `tools` (`problem` in `check-links.mts`) | ESLint `complexity` with limit 1 over `src`, `tools`, `tests` and `e2e` |
| Highest cognitive complexity | 6 in `src` (`withModelFallback`); 10 in `tools` | `sonarjs/cognitive-complexity` with limit 0 |
| Deepest nesting; most parameters | 3; 4 | `max-depth` and `max-params` with limit 0 |
| Largest file | `tests/ui.test.tsx`, 290 lines; in `src`: `src/lib/core/pipeline.ts`, 183 lines | `wc -l` |
| `any`, `as` casts (other than `as const`), non-null `!` | 0 each, across `src`, `tests`, `e2e` and `tools`, and now forbidden by lint | TypeScript parser walk over every file (counts `AnyKeyword`, `AsExpression`, `NonNullExpression`) |
| `@ts-ignore`, TODO/FIXME, `push` in `src` | 0 each | `grep` |
| `eslint-disable` comments | 2, each with its reason on the directive (`ArtifactView.tsx` scroll area, `fhir.ts` HL7 identifier) | `grep -rn eslint-disable src` |
| Duplicated blocks (6 lines or more) | 0 (0.00%) over 132 files | `npx jscpd@5.4.3 src tests e2e tools --min-lines 6` |
| Unused files, exports, dependencies and CSS classes | 0 | `npm run check:unused`, `npm run check:exports`, `npx depcheck@1.4.7` |
| Broken relative links in the docs | 0 | `npm run check:links` |

## Clean-code practices applied

- Meaningful names (`evaluateBreaker`, `verifyLedger`, `evidenceFromFactCheck`, `unverifiedEvidence`, `firstRatedReview`), no abbreviations that need a glossary.
- Pure functions for anything testable without I/O (`subIndex`, `findInteractions`, `buildCapXml`, `evidenceFromFeed`, `chainLedger`, every pipeline stage).
- Shared helpers instead of repeated code: `unverifiedEvidence` for evidence that could not be checked, `logAiCall` for the one model-call log line, test doubles in `tests/helpers.ts` and E2E steps in `e2e/helpers.ts`.
- No type assertions: JSON from outside is parsed with Zod, and tests read responses and mock calls through `readJson` and `callArg`, which check the shape.
- Behaviour keys off typed fields, never ids or display text.
- Comments explain why (limits, sources, assumptions), not what; each exported function or constant whose purpose is not obvious from its name has one.
