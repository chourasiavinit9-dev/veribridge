# tools

Checks and helpers for working on VeriBridge. None of this ships with the app: the product is `src`, `tests` and `e2e`.
Every file is typed TypeScript (`.mts`), run directly by Node 22.18 or later, and is typechecked and linted with the app.

| File | What it does | Run with |
|---|---|---|
| `score-check.mts` and `score/` | The pre-submit gate: runs lint, format, unused-code, typecheck, tests, E2E, build and audit, then static checks per judged dimension (one module per dimension in `score/`) | `npm run score` (`-- --static` skips the commands) |
| `check-links.mts` | Fails on a relative Markdown link whose file or heading does not exist, or a web link that is not https | `npm run check:links` |
| `check-css.mts` | Fails on a class in `src/styles` that no file in `src` uses (classes built as `prefix-${value}` count) | part of `npm run check:unused` |
| `check-mutations.mts` | Breaks 12 safety rules one at a time, runs the unit tests, restores each file, and fails if a break goes unnoticed | `npm run check:mutations` (by hand; one test run per rule) |
| `check-exports.mts` | Fails on an export in `src/lib`, `src/hooks` or `src/components` that no other file uses | `npm run check:exports` |
| `smoke-build.mts` | Starts the production build and checks the key routes with AI unconfigured | `npm run smoke:build` (after `npm run build`) |
| `smoke-live.mts` and `ts-hooks.mts` | Calls the real Gemini API through the app's own extractor and decider | `npm run smoke:live` (needs a key in `.env.local`) |
| `check-live.mts` | Sends the four sample inputs to a deployment and saves the replies to `smoke-output/` | `node tools/check-live.mts https://your-deployment` |
| `make-samples.mts` | Regenerates the synthetic photo and voice note in `samples/` (macOS) | `node tools/make-samples.mts` |
