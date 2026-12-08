# Code quality

## Code map

| Folder | One responsibility | Entry file |
|---|---|---|
| `src/app` | Pages, page shell and API routes | `src/app/page.tsx` |
| `src/components` | Presentational React components | `src/components/Workbench.tsx` |
| `src/hooks` | Client state and browser APIs | `src/hooks/useVeriBridge.ts` |
| `src/lib/core` | Pipeline, breaker, ledger, shared schemas | `src/lib/core/service.ts` |
| `src/lib/adapters` | Domain logic, one folder per domain | `index.ts` in each folder |
| `src/lib/ai` | Model and public-data access behind interfaces | `src/lib/ai/providers.ts` |
| `src/lib/data` | Reference tables, no logic | `src/lib/data/cpcb.ts` |
| `src/lib/http` | Route wrapper, rate limit, CSP | `src/lib/http/secureRoute.ts` |
| `tools` | Scripts that CI or npm run | `tools/smoke-build.mts` |

## Measured size

| Measure | Value | How |
|---|---|---|
| Source files in `src` (`.ts`, `.tsx`) | 70 files, 4,159 lines | `git ls-files 'src/*.ts' 'src/*.tsx'`, `wc -l` |
| Median source file | 42.5 lines | median of the same list |
| Longest source file | 199 lines, `src/lib/adapters/clinical/verify.ts` | `wc -l` |
| Longest function in `src` | 24 lines (`AdapterPicker`) | ESLint `max-lines-per-function` with `max: 1` |
| Duplicated blocks of 6 lines or more | 0 | `npx jscpd@5.4.3 src tests e2e tools --min-lines 6` |
| `eslint-disable` comments in `src` | 2, each with its reason | `grep -rn eslint-disable src` |

## Enforced rules

All run in CI (`.github/workflows/ci.yml`).

| Rule | Command |
|---|---|
| TypeScript `strict` plus unused, unchecked-index, implicit-return and fallthrough checks | `npm run typecheck` |
| Zero warnings: typescript-eslint, jsx-a11y, react-hooks, sonarjs | `npm run lint` |
| Functions ≤ 25 lines (60 in tests), complexity ≤ 10, depth ≤ 3, parameters ≤ 4, files ≤ 300 lines, lines ≤ 120 | `npm run lint` (limits in `eslint.config.mjs`) |
| No `any`, type assertions (except `as const`), non-null `!`, unnamed numbers (outside `src/lib/data` and unit tests), nested ternaries | `npm run lint` |
| One format (Prettier, width 120) | `npm run format:check` |
| No unused files, exports, dependencies or CSS classes | `npm run check:unused`, `npm run check:exports` |
| 100% unit-test coverage of `src` | `npm run test:coverage` |
| No broken doc links | `npm run check:links` |

## Naming and style

- Functions start with a verb (`evaluateBreaker`, `buildCapXml`); components are nouns and match their file name.
- Booleans read as questions or states (`isTransient`, `hasInput`, `tripped`).
- Behaviour depends on typed fields (`evidence.kind`, gate names), never on ids or display text.
- Outside data is parsed with Zod, not asserted.
- Comments say why; source files start with or carry a short note on what they own.
- Guard clauses over nesting; lists are built with `map`, `filter` and spreads.
