# Audit

A strict self-review of commit `4782393` against the six Hack2Skill dimensions, written before any fix in this round. It is written for a reader who has only this repository. Scores are estimates, not the official result. Judge feedback for this round: none available (the last official score for Code Quality was 89, before the two code quality passes recorded in [SCORECARD.md](SCORECARD.md#audit-history)).

## Baseline counts (8 December 2026)

Every number below is real output from this machine (local runtime 25.2.1, above the `engines` minimum of 22.18; Chrome via `PW_CHANNEL=chrome`).

| Measure | Count | Command |
|---|---|---|
| Lint violations, project rules plus every rule this round names (`consistent-type-assertions` set to `never`, `no-non-null-assertion`, `no-unreachable`, `no-empty`, `no-useless-return`, `no-useless-catch`) | 0 | ESLint with a temporary config that spreads `eslint.config.mjs` and adds those rules, `-f json`, counted by `ruleId` |
| Of which `no-magic-numbers`, `no-nested-ternary`, `sonarjs/*`, `max-depth`, `max-params`, `sonarjs/cognitive-complexity`, `max-lines-per-function`, `max-lines`, `no-explicit-any`, `no-console` | 0 each | same |
| Rules this round names that the project config does **not** yet enforce | 6 (the six above) | reading `eslint.config.mjs` |
| Unused files, exports, dependencies | 0, 0, 0 | `npm run check:unused` (knip), `npm run check:exports`, `npx depcheck@1.4.7` |
| CSS selectors reported unused | 8 reported; 2 really unused (`.span-all`, `.sr-only`); 6 false positives (`.plan-act`, `.plan-review`, `.plan-degraded`, `.plan-emergency` are built as `` `plan-${plan.status}` ``; `:focus-visible` twice is a pseudo-class) | `npx purgecss@7.0.2 --css 'src/styles/*.css' --content 'src/**/*.tsx' 'src/**/*.ts' --rejected` |
| Failing npm scripts | 0 of 15. `smoke:live` cannot run here: `.env.local` holds the placeholder key, and the script exits 2 with "Set GEMINI_API_KEY in .env.local first." | every script run once; `dev` and `start` checked with `curl` on `/` and `/api/health` (200 and `{"status":"ok"}`); `format` left the tree unchanged |
| Failing tools | 0 of 8 (`make-samples.mts` run in a copy; `check-live.mts` run against the live site on 8 December) | each file in `tools/` run once |
| Broken Markdown links | 0 of 51 in 13 files | link checker written for this audit (becomes `tools/check-links.mts`) |
| Commented-out code, TODO/FIXME, `console.log`/`debugger` in `src`, empty files | 0, 0, 0, 0 | `grep` patterns for commented statements, notes and debug calls; `git ls-files` size check |
| Secrets in the working tree and full git history (`AIza…`, `AQ.…`, `sk-…`, private keys, `.env` files) | 0 | `git log -p --all \| grep -cE <pattern>` per pattern; counts only, nothing printed |
| Unit tests; E2E tests | 245; 43 | `npm run test:coverage`, `npm run test:e2e` |
| Coverage as documented (`src/lib`, `src/components`) | statements 100%, branches 98.78% (407/412), functions 100%, lines 100% | `npm run test:coverage` |
| Coverage over all of `src` | statements 99.46% (929/934), branches 98.21% (439/447), functions 99.68% (314/315), lines 99.5% (809/813) | `vitest run --coverage --coverage.include='src/**'` |
| Files below 95% branch coverage (all of `src`) | 6: `useAttachmentInput.ts` 75%, `drugs.ts` 87.5%, `clinical/actions.ts` 90%, `aqi.ts` 91.66%, `VoiceDictation.tsx` 92.85%, `useWorkbenchForm.ts` 93.33%; `app/layout.tsx` has 0% statement coverage | same |
| `npm audit` | 0 high or critical; 2 moderate in a development-only lint dependency | `npm audit --audit-level=high` |
| CI on `main` | passing | `gh run list --limit 1` |

## Scores

| Dimension | Score | Evidence | Weakest point | Exact fix |
|---|---|---|---|---|
| Code Quality | 96 | ESLint with sonarjs and strict limits at zero warnings; 0 casts, `any` or non-null assertions; typed adapters; [CODE_QUALITY.md](CODE_QUALITY.md) | Several clean-code claims (no casts, no non-null assertions, no unreachable code, no empty blocks) hold today but are not enforced by a rule, so a future change could break them silently. 2 unused CSS selectors | Add `consistent-type-assertions: never`, `no-non-null-assertion`, `no-unreachable`, `no-empty`, `no-useless-return`, `no-useless-catch`; delete `.span-all` and `.sr-only` |
| Testing | 95 | 245 unit and 43 E2E tests; mock Gemini; axe; build smoke test in CI | Coverage leaves out `src/hooks` and `src/app` (layout untested, `useAttachmentInput` 75% branches); 6 files under 95% branches; no voice-note E2E; no recorded mutation check | Measure all of `src`; test the layout, hooks and reachable fallbacks; restructure unreachable `??` fallbacks out of the code; add a voice-note E2E; run and record a 10-rule mutation check |
| Security | 95 | Zod on every input and AI answer, magic bytes, caps, rate limit, generic errors, CSP and HSTS ([SECURITY.md](SECURITY.md)) | CSP allows `'unsafe-inline'` for scripts and styles; no `Cross-Origin-Opener-Policy` or `Cross-Origin-Resource-Policy`; no test proving an injected instruction leaves the plan unchanged | Nonce-based CSP through a Next.js proxy with no `'unsafe-*'` in production; add COOP and CORP; header tests; prompt-injection tests on the floor, the fence and the breaker |
| Problem Alignment | 97 | Traceability matrix, input-type matrix, live checks for text, photo, voice and traffic ([PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md)) | No real example input and output for each input type in the README; weather and news have no live example | Run the weather and news examples against the live site and show every input type's real (redacted) output in the README |
| Efficiency | 96 | Parallel cached calls, fallback, measured bundle and live latency ([EFFICIENCY.md](EFFICIENCY.md)) | No Lighthouse score; the first-load JS size is measured but no budget stops it growing | Commit a Lighthouse summary; add `npm run check:bundle` with a budget, in CI and the gate |
| Accessibility | 95 | axe at WCAG 2.2 AA tags on four states and six viewports, keyboard E2E, reduced motion ([ACCESSIBILITY.md](ACCESSIBILITY.md)) | axe runs without the `best-practice` tag; the review, error and loading states are never axe-checked; forced colours, more contrast, text spacing and 400% zoom have CSS but no test; no criterion-by-criterion WCAG table; no Lighthouse accessibility score | Add `best-practice`; axe on all seven states at four widths; tests for forced colours, contrast, text spacing, 400% zoom and tab order; WCAG 2.2 AA table; Lighthouse accessibility |

One requested change is deliberately not made: an Evidence `kind` of `'unverified'`. Whether evidence was checked is already the separate `verified` boolean, so an unverified weather lookup stays `kind: 'weather'` with `verified: false`. Merging the two would lose what the evidence is about and change the API.

## Fixes ranked by score impact

1. **Testing (95)**: coverage over all of `src`, the untested layout and hook branches, voice-note E2E, the mutation check.
2. **Security (95)**: nonce CSP without `'unsafe-*'`, COOP and CORP, prompt-injection tests.
3. **Accessibility (95)**: `best-practice`, the three missing states, forced colours, contrast, text spacing, zoom and tab order, WCAG table, Lighthouse.
4. **Code Quality (96, highest impact)**: enforce the unenforced rules, remove the dead CSS, `check:links` in the gate and CI.
5. **Efficiency (96)**: Lighthouse summary and a first-load JS budget in CI.
6. **Problem Alignment (97)**: real example per input type in the README.

The work follows the order the brief sets (Code Quality first), because Code Quality carries the most weight.
