# Scorecard

Where to find the proof for each judged criterion. Real command output is in [test-results.txt](test-results.txt).

| Criterion | Proof | Command |
|---|---|---|
| Problem alignment | [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md), [README.md](README.md) decision table | |
| Security | [SECURITY.md](SECURITY.md); `src/lib/http/secureRoute.ts`; `next.config.mjs`; `tests/routes.test.ts` | `npm audit --audit-level=high` |
| Code quality | [CODE_QUALITY.md](CODE_QUALITY.md); `eslint.config.mjs` | `npm run lint`, `npm run typecheck` |
| Testing | [TESTING.md](TESTING.md); `tests/`, `e2e/`; `.github/workflows/ci.yml` | `npm test`, `npm run test:e2e` |
| Efficiency | [EFFICIENCY.md](EFFICIENCY.md); cache in `src/lib/core/pipeline.ts` | `npm run build` |
| Accessibility | [ACCESSIBILITY.md](ACCESSIBILITY.md); axe in `tests/ui.test.tsx` and `e2e/app.spec.ts` | `npm run test:e2e` |
| Everything at once | `scripts/score-check.mjs` | `npm run score` |

Honest limits are listed in [README.md](README.md) ("Not verified here"), [AI.md](AI.md) and [TESTING.md](TESTING.md).
