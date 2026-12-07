# Code quality

Standards below are enforced by tooling, not by convention.

| Standard | Enforcement |
|---|---|
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess` | `tsconfig.json`, `npm run typecheck` |
| ESLint with typescript-eslint, jsx-a11y, react-hooks, zero warnings, over `src`, `tests`, `e2e` and `scripts` | `npm run lint` (`eslint . --max-warnings 0`); scripts may print to the console, nothing else may |
| No `any` | `@typescript-eslint/no-explicit-any` |
| Function length <= 60 lines, complexity <= 12, file <= 300 lines | `max-lines-per-function`, `complexity`, `max-lines` in `eslint.config.mjs` (test files are exempt from function length only) |
| No `console` in source | `no-console`; structured `logger` instead |
| One place for enums, limits, thresholds, error codes | `src/lib/constants.ts` |
| One place for shared schemas and inferred types | `src/lib/core/types.ts`; adapter schemas beside their adapter |
| One route wrapper | `src/lib/http/secureRoute.ts` |
| No dead exports: every exported name in `src/lib`, `src/hooks` and `src/components` is used by another file | `npm run check:exports` (`scripts/check-exports.mjs`), run in CI |

## Structure

Routes only parse, call a service and shape the response: `/api/bridge/analyze` calls `analyze` and `/api/packet/verify` calls `verifyHandoff`, both in `src/lib/core/service.ts`. Request schemas live in `src/lib/core/types.ts`. Domain knowledge lives in adapters; policy (breaker, ledger) in `core`; model and network access behind interfaces in `ai`. Components are small and presentational; client logic lives in hooks (`useVeriBridge`, `useWorkbenchForm`, `useAttachmentInput`, `useDeviceLocation`).

Measured on 7 December 2026:

| Measure | Value | Command |
|---|---|---|
| Source files and lines in `src` (`.ts`, `.tsx`) | 64 files, 2,825 lines | `find src \( -name '*.ts' -o -name '*.tsx' \) -print0 \| xargs -0 cat \| wc -l` |
| Largest source file | `src/lib/adapters/clinical/index.ts`, 111 lines | `find src ... \| xargs wc -l \| sort -n` |
| Longest function in `src` and `scripts` | 24 lines (`Workbench.tsx`, `useWorkbenchForm.ts`), counted by ESLint without blank lines and comments | ESLint `max-lines-per-function` with `max: 1`, JSON output |
| Functions over 25 lines | 0 | same, with `max: 25` |

## Clean-code practices applied

- Meaningful names (`evaluateBreaker`, `verifyLedger`, `evidenceFromFactCheck`), no abbreviations that need a glossary.
- Pure functions for anything testable without I/O (`subIndex`, `findInteractions`, `buildCapXml`, `evidenceFromFeed`).
- Unused scaffolding removed; dead exports are caught by `npm run check:exports`.
- Comments explain why (limits, assumptions), not what.
