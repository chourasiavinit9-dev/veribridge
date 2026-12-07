# Security

## Threat model

| Threat | Mitigation | Evidence |
|---|---|---|
| Prompt injection in pasted text | Text is fenced as `<user_input>` and declared data in the system prompt; control characters and our delimiter are stripped; a dedicated `injection` gate trips the breaker; model output is never trusted without Zod | `src/lib/ai/sanitize.ts`, `src/lib/core/breaker.ts`, `tests/pipeline.test.ts` |
| Model invents or corrupts structure | Extraction validated by the adapter's Zod schema and Decisions answers by `DecisionResponseSchema` before use; public-data replies (Open-Meteo, USGS, Fact Check) are parsed with Zod too; invalid output means `degraded` or an unverified evidence item, nothing is guessed | `src/lib/core/models.ts`, `src/lib/ai/decisions.ts`, adapter lookup files |
| Over-confident AI hides danger | Deterministic emergency floor cannot be downgraded; low confidence withholds dispatch artifacts | `tests/pipeline.test.ts` |
| Tampered handoff packet | ECDSA P-256 signature over the compressed payload; verification endpoint; tamper test | `src/lib/adapters/clinical/packet.ts`, `tests/clinical.test.ts` |
| Tampered audit trail | Hash-chained ledger with `verifyLedger` | `src/lib/core/ledger.ts` |
| Abuse and oversized input | Per-client sliding-window rate limit (20/min) on every POST route, keyed by `x-real-ip` or the last `X-Forwarded-For` hop (a forged prefix cannot dodge it) and forgetting idle clients above 10,000 tracked, 12 MB body cap, 4 MB per attachment, 6,000-character text cap, packet and key length caps on `/api/packet/verify`, content-type check | `src/lib/http/secureRoute.ts`, `rateLimit.ts`, `src/lib/core/types.ts`; `tests/routes.test.ts` (413, 415, 429), `tests/core.test.ts` (forged header, idle clients) |
| Disguised or malicious uploads | Base64 only; the MIME type comes from the file's magic bytes, never from the client; only JPEG/PNG/WebP and OGG/MP3/WAV/AAC/FLAC; files are never written to disk or rendered server-side | `src/lib/core/media.ts`, `tests/multimodal.test.ts`, `e2e/app.spec.ts` |
| Information leakage | Errors return a stable code and request id only; detail goes to server logs; no `err.message` in any response. Model failures are logged as `ai_model_failed` with the model name and HTTP status only, never the upstream message or the key | `tests/routes.test.ts` ("leaks no internal detail"), `tests/fallback.test.ts` ("exposing no error text") |
| SSRF through lookups | Only fixed HTTPS hosts are called; user text never becomes a URL host or path; non-https is refused | `src/lib/ai/lookup.ts` |
| Browser attacks | CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `nosniff`, referrer policy, HSTS, `Permissions-Policy` with camera disabled and microphone/geolocation limited to this origin (`self`), used only after a button press | `next.config.mjs`, `e2e/app.spec.ts` |
| Secret exposure | Keys only from environment (on the live deployment, only in Vercel's environment settings); `.env*` git-ignored; `.env.example` has placeholders; every route and every module that reads a secret (`gemini.ts`, `decisions.ts`, `fallback.ts`, `packet.ts`, `civic/index.ts`) imports `server-only`; saved live output is redacted and contains no key | `.env.example`, `.gitignore`, `smoke-output/` |
| Vulnerable dependencies | `npm audit --audit-level=high` runs in CI and in the gate | `.github/workflows/ci.yml` |

## Data handling

Inputs, photos and voice notes are processed in memory and cached by hash for one hour in the server process only. Nothing is written to disk or a database. Photos and voice notes are sent to Gemini for analysis; the prompt forbids identifying people. Live dictation uses the browser's speech service (in Chrome this sends audio to Google). Location is requested only when the user presses "Use my location". The FHIR bundle contains no name or identifier. The weather lookup sends rounded coordinates to Open-Meteo. The fact-check lookup sends a claim sentence to Google's Fact Check Tools API and the AQI lookup sends coordinates rounded to three decimals to Open-Meteo.

## Known limits

- `npm audit` reports two moderate advisories in `minimatch` 10.2.6, used only by the lint plugin `eslint-plugin-sonarjs` 4.2.2 (a development dependency; nothing ships to users). The fixed plugin, 4.2.3, was released on 25 November 2026 and is not used before it is two weeks old. `npm audit --audit-level=high` (the CI and gate check) reports no high or critical issue.

- The CSP allows inline scripts (`script-src 'self' 'unsafe-inline'`) because the statically prerendered Next.js page uses inline bootstrap scripts; a nonce-based CSP would force every page to render dynamically. Everything else is `'self'` only, `object-src 'none'` and `frame-ancestors 'none'`.
- The live demo holds a real Gemini key and has no login; the per-instance rate limit is the only abuse control, so the key owner should set a quota on the key.

- A valid signature proves integrity, not identity. Without `PACKET_SIGNING_KEY_B64` an ephemeral key is used per process, so old packets cannot be verified after a restart; set the key for stable verification.
- Rate limiting and caches are per instance, not shared across replicas.
- There is no authentication: the app is a no-login demo. Do not expose it publicly with a paid Gemini key without adding auth or an upstream quota.
- The Fact Check API key is sent in the request URL as that API requires; URLs are never logged.
- Prompt-injection defence is layered and tested with fakes; against the real Decisions model only one injection sample has been checked (P(true) 0.98 on 7 December 2026). `npm run smoke:live` repeats that check.
