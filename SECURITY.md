# Security

## Threat model

| Threat | Mitigation | Evidence |
|---|---|---|
| Prompt injection in pasted text | Text is fenced as `<user_input>` and declared data in the system prompt; control characters and our delimiter are stripped; a dedicated `injection` gate trips the breaker; model output is never trusted without Zod | `src/lib/ai/sanitize.ts`, `src/lib/core/breaker.ts`, `tests/pipeline.test.ts` |
| Model invents or corrupts structure | Extraction validated by Zod before use; invalid output means `degraded`, nothing is guessed | `src/lib/core/pipeline.ts` |
| Over-confident AI hides danger | Deterministic emergency floor cannot be downgraded; low confidence withholds dispatch artifacts | `tests/pipeline.test.ts` |
| Tampered handoff packet | ECDSA P-256 signature over the compressed payload; verification endpoint; tamper test | `src/lib/adapters/clinical/packet.ts`, `tests/clinical.test.ts` |
| Tampered audit trail | Hash-chained ledger with `verifyLedger` | `src/lib/core/ledger.ts` |
| Abuse and oversized input | Per-client sliding-window rate limit (20/min), 12 MB body cap, 4 MB per attachment, 6,000-character text cap, content-type check | `src/lib/http/secureRoute.ts`, `rateLimit.ts` |
| Disguised or malicious uploads | Base64 only; the MIME type comes from the file's magic bytes, never from the client; only JPEG/PNG/WebP and OGG/MP3/WAV/AAC/FLAC; files are never written to disk or rendered server-side | `src/lib/core/media.ts`, `tests/multimodal.test.ts`, `e2e/app.spec.ts` |
| Information leakage | Errors return a stable code and request id only; detail goes to server logs; no `err.message` in any response | `tests/routes.test.ts` ("leaks no internal detail") |
| SSRF through lookups | Only fixed HTTPS hosts are called; user text never becomes a URL host or path; non-https is refused | `src/lib/ai/lookup.ts` |
| Browser attacks | CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `nosniff`, referrer policy, HSTS, `Permissions-Policy` with camera disabled and microphone/geolocation limited to this origin (`self`), used only after a button press | `next.config.mjs`, `e2e/app.spec.ts` |
| Secret exposure | Keys only from environment; `.env*` git-ignored; `.env.example` has placeholders; every route and secret-touching module imports `server-only` | `.env.example`, `.gitignore` |
| Vulnerable dependencies | `npm audit --audit-level=high` runs in CI and in the gate | `.github/workflows/ci.yml` |

## Data handling

Inputs, photos and voice notes are processed in memory and cached by hash for one hour in the server process only. Nothing is written to disk or a database. Photos and voice notes are sent to Gemini for analysis; the prompt forbids identifying people. Live dictation uses the browser's speech service (in Chrome this sends audio to Google). Location is requested only when the user presses "Use my location". The FHIR bundle contains no name or identifier. The weather lookup sends rounded coordinates to Open-Meteo. The fact-check lookup sends a claim sentence to Google's Fact Check Tools API and the AQI lookup sends coordinates rounded to three decimals to Open-Meteo.

## Known limits

- A valid signature proves integrity, not identity. Without `PACKET_SIGNING_KEY_B64` an ephemeral key is used per process, so old packets cannot be verified after a restart; set the key for stable verification.
- Rate limiting and caches are per instance, not shared across replicas.
- There is no authentication: the app is a no-login demo. Do not expose it publicly with a paid Gemini key without adding auth or an upstream quota.
- The Fact Check API key is sent in the request URL as that API requires; URLs are never logged.
- Prompt-injection defence is layered and tested with fakes; its behaviour against the real models is checked only by `npm run smoke:live`.
