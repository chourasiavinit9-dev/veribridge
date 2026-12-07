# Code quality

Every standard below is enforced by a tool that runs in CI (`.github/workflows/ci.yml`) and in the gate (`npm run score`).

| Standard | Enforcement |
|---|---|
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noFallthroughCasesInSwitch` | `tsconfig.json`, `npm run typecheck` |
| ESLint (typescript-eslint, jsx-a11y, react-hooks) over `src`, `tests`, `e2e` and `scripts`, zero warnings | `npm run lint` (`eslint . --max-warnings 0`) |
| Functions at most 25 lines, complexity at most 10, files at most 300 lines, lines at most 120 characters | `max-lines-per-function` (test files exempt, because `describe` blocks group cases), `complexity`, `max-lines`, `max-len` in `eslint.config.mjs` |
| No `any`, no duplicate imports, sorted imports, no `console` outside the command-line scripts | `@typescript-eslint/no-explicit-any`, `no-duplicate-imports`, `simple-import-sort`, `no-console` |
| Every `eslint-disable` carries its reason; stale ones fail | `reportUnusedDisableDirectives: 'error'`; the one disable is in `src/components/ArtifactView.tsx` |
| One code format | Prettier 3.10.1 (`.prettierrc.json`, width 120), `npm run format:check`; Markdown and saved output are excluded (`.prettierignore`) |
| No unused files, exports or dependencies | `npm run check:unused` (knip 6.48.0, `knip.json`) and `npm run check:exports` (`scripts/check-exports.mjs`) |
| One place for enums, limits, thresholds, HTTP statuses and error codes | `src/lib/constants.ts` |
| One place for shared schemas and inferred types | `src/lib/core/types.ts`; each adapter's extraction schema beside its adapter |
| One route wrapper and one validation-error shape | `secureRoute`, `validationError` and `fieldIssues` in `src/lib/http/secureRoute.ts` |

## Structure

Routes only parse, call a service and shape the response: `/api/bridge/analyze` calls `analyze` and `/api/packet/verify` calls `verifyHandoff`, both in `src/lib/core/service.ts`, and both answer invalid input through `validationError`. Domain knowledge lives in adapters; policy (breaker, ledger) in `core`; model and network access behind interfaces in `ai`. Components are small and presentational, split into typed sub-components; client logic lives in hooks (`useVeriBridge`, `useWorkbenchForm`, `useAttachmentInput`, `useDeviceLocation`). The gate script is split by dimension under `scripts/score/`.

## Measured numbers

Measured on 8 December 2026 at the commits listed in [AUDIT.md](AUDIT.md#code-quality-pass).

| Measure | Value | How it was measured |
|---|---|---|
| Source in `src` (`.ts`, `.tsx`) | 66 files, 3,771 lines | `git ls-files 'src/*.ts' 'src/*.tsx' \| xargs cat \| wc -l` |
| Longest line in any code file | 120 characters | `awk` over all tracked `.ts`, `.tsx`, `.mts`, `.mjs` and `.css` files |
| Longest function in `src` and `scripts` | 24 lines (`src/components/AdapterPicker.tsx`) | ESLint `max-lines-per-function` with `max: 1`, blank lines and comments skipped |
| Highest complexity | 8 (`evidenceFromFactCheck`, `verifyPacket`, `evaluateBreaker`, the mock server's request handler) | ESLint `complexity` with limit 1 over `src`, `scripts`, `tests` and `e2e` |
| Largest file | `tests/ui.test.tsx`, 260 lines; largest in `src`: `src/lib/adapters/clinical/index.ts`, 156 lines | `wc -l` |
| `any`, `as` casts, `@ts-ignore`, non-null `!`, TODO/FIXME | 0 each, across `src`, `tests`, `e2e` and `scripts` | `grep` (casts counted without `as const`) |
| `eslint-disable` comments | 1, with its reason on the directive | `grep -rn eslint-disable` |
| Duplicated blocks (6 lines or more) | 0 (0.00%) over `src`, `tests`, `e2e` and `scripts` | `npx jscpd@5.4.3 src tests e2e scripts --min-lines 6` |
| Unused files, exports and dependencies | 0 | `npm run check:unused`, `npm run check:exports`, `npx depcheck@1.4.7` |
| Lint warnings | 0 | `npm run lint` |

## Clean-code practices applied

- Meaningful names (`evaluateBreaker`, `verifyLedger`, `evidenceFromFactCheck`, `unverifiedEvidence`), no abbreviations that need a glossary.
- Pure functions for anything testable without I/O (`subIndex`, `findInteractions`, `buildCapXml`, `evidenceFromFeed`, `assemblePlan`).
- Shared helpers instead of repeated code: `unverifiedEvidence` for evidence that could not be checked, `logAiCall` for the one model-call log line, and test doubles in `tests/helpers.ts`.
- No type assertions: JSON from outside is parsed with Zod, and tests read responses and mock calls through `readJson` and `callArg`, which check the shape.
- Comments explain why (limits, assumptions), not what.
