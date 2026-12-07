# Scorecard

Where to find the proof for each judged criterion. Real command output is in [test-results.txt](test-results.txt).

| Criterion | Proof | Command |
|---|---|---|
| Problem alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) (requirement and input-type matrices), [README.md](README.md) decision table, live checks in [TESTING.md](TESTING.md#live-deployment-checks) | `node scripts/check-live.mjs <url>` |
| Security | [SECURITY.md](SECURITY.md); `src/lib/http/secureRoute.ts`; `next.config.mjs`; `tests/routes.test.ts` | `npm audit --audit-level=high` |
| Code quality | [CODE_QUALITY.md](CODE_QUALITY.md) (measured numbers); `eslint.config.mjs`; `.prettierrc.json`; `knip.json`; `scripts/check-exports.mjs` | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run check:unused`, `npm run check:exports` |
| Testing | [TESTING.md](TESTING.md); `tests/` (245 tests), `e2e/` (43 tests, local Gemini mock); `scripts/smoke-build.mjs`; `.github/workflows/ci.yml` | `npm run test:coverage`, `npm run test:e2e`, `npm run smoke:build` |
| Efficiency | [EFFICIENCY.md](EFFICIENCY.md) (measured bundle and live latency); cache in `src/lib/core/models.ts`; fallback in `src/lib/ai/fallback.ts` | `npm run build` |
| Accessibility | [ACCESSIBILITY.md](ACCESSIBILITY.md); axe in `tests/ui.test.tsx`, `tests/home.test.tsx`, `e2e/app.spec.ts`, `e2e/responsive.spec.ts`, `e2e/states.spec.ts` | `npm run test:e2e` |
| Everything at once | `scripts/score-check.mjs`; self-audit in [AUDIT.md](AUDIT.md) | `npm run score` |

Honest limits are listed in [README.md](README.md) ("Not verified here"), [AI.md](AI.md) and [TESTING.md](TESTING.md).
