# Code quality

Standards below are enforced by tooling, not by convention.

| Standard | Enforcement |
|---|---|
| TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess` | `tsconfig.json`, `npm run typecheck` |
| ESLint with typescript-eslint, jsx-a11y, react-hooks, zero warnings | `npm run lint` (`eslint . --max-warnings 0`) |
| No `any` | `@typescript-eslint/no-explicit-any` |
| Function length <= 60 lines, complexity <= 12, file <= 300 lines | `max-lines-per-function`, `complexity`, `max-lines` in `eslint.config.mjs` (test files are exempt from function length only) |
| No `console` in source | `no-console`; structured `logger` instead |
| One place for enums, limits, thresholds, error codes | `src/lib/constants.ts` |
| One place for shared schemas and inferred types | `src/lib/core/types.ts`; adapter schemas beside their adapter |
| One route wrapper | `src/lib/http/secureRoute.ts` |

## Structure

Routes only parse, call a service and shape the response. Domain knowledge lives in adapters; policy (breaker, ledger) in `core`; model and network access behind interfaces in `ai`. Largest source file is `src/lib/adapters/clinical/index.ts` (111 lines). Components are small and presentational; client logic lives in hooks (`useVeriBridge`, `useWorkbenchForm`, `useAttachmentInput`, `useDeviceLocation`, and the dictation hook inside `VoiceDictation.tsx`).

## Clean-code practices applied

- Meaningful names (`evaluateBreaker`, `verifyLedger`, `evidenceFromFactCheck`), no abbreviations that need a glossary.
- Pure functions for anything testable without I/O (`subIndex`, `findInteractions`, `buildCapXml`, `evidenceFromFeed`).
- Unused scaffolding removed; no dead exports (checked with `grep` for every exported name before submission).
- Comments explain why (limits, assumptions), not what.
