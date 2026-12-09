# API

All mutating routes go through `secureRoute`: `Content-Type: application/json` required (415 otherwise), body at most 12 MB (413), valid JSON (400), 20 requests per minute per client (429). Responses carry `Cache-Control: no-store` and `X-Request-Id`. Errors never include internal messages.

Error body: `{ "error": "<code>", "requestId": "<uuid>" }`. Codes: `validation_failed`, `invalid_json`, `rate_limited`, `payload_too_large`, `unsupported_media_type`, `internal_error`.

## POST /api/bridge/analyze

Turns messy input into a plan. No authentication (demo).

Request (`AnalyzeRequestSchema`):

| Field | Type | Rules |
|---|---|---|
| `adapter` | `"clinical"` or `"civic"` | required |
| `text` | string | trimmed, up to 6,000 characters; may be empty if a photo or voice note is attached |
| `image` | string | optional; base64 (no data-URL prefix), up to 4 MB decoded; must really be JPEG, PNG or WebP (checked from the file's bytes) |
| `audio` | string | optional; base64, up to 4 MB; must really be OGG, MP3, WAV, AAC or FLAC |
| `lat` | number | optional, -90 to 90 |
| `lon` | number | optional, -180 to 180 |

At least one of `text`, `image` or `audio` is required (otherwise `400` with a message on `text`). Coordinates enable the air-quality, weather and earthquake checks.

Success `200`: `{ "plan": Plan, "requestId": string }` where `Plan` (`PlanSchema`) is:

| Field | Meaning |
|---|---|
| `status` | `emergency`, `act`, `review` or `degraded` |
| `headline` | One-line summary |
| `actions[]` | `{ id, kind, label, detail, verified, evidenceIds }`, ordered: emergency floor actions (from typed text and from transcribed voice or photo text), then a human-review step if the breaker tripped, then advice and planned actions. In `degraded` mode without a red flag, the single action is the fixed safety net "If anyone is in danger, call 112" |
| `evidence[]` | `{ id, kind, title, detail, source, verified, value?, corroborates?, refutes? }`. `kind` is one of `interaction`, `air-quality`, `weather`, `earthquake`, `fact-check`; `refutes: true` appears only when a published fact-check rates the claim false or misleading. Ids (`ddi-n`, `aqi`, `weather`, `usgs`, `claim-n`) only link actions to evidence; clients should branch on `kind` |
| `gates[]` | `{ name, probability, confidence }` from the Decisions API |
| `ledger[]` | Hash-chained `{ index, stage, source, ok, detail, hash }` |
| `artifacts` | Released only when the breaker is closed: clinical `packet`, `publicKey`, `keyId`, `qrSvg`; civic `capXml` or `open311` |
| `disclaimer` | Fixed safety text |

Errors: `400 validation_failed` (with `issues: [{ path, message }]`), `413`, `415`, `429`, `500`.
The route returns `200` with `status: "degraded"` or `"emergency"` when the AI service fails, because the deterministic floor still produces a safe answer.

## POST /api/packet/verify

Clinician-side check of a signed packet.
Request: `{ "packet": string (1 to 4000), "publicKey": string (base64 SPKI DER, 1 to 400) }`.
Success `200`: `{ "valid": boolean, "issuedAt": string | null, "keyId": string | null, "requestId": string }`. A tampered or foreign packet yields `valid: false`. Errors: `400`, `413`, `415`, `429`, `500`.

## GET /api/adapters

`200`: `{ "adapters": [{ "id", "label", "description", "placeholder" }] }`. Cacheable for 5 minutes.

## GET /api/health

`200`: `{ "status": "ok" }`.

## Replacing the UI

The bundled UI (`src/components`, `src/hooks`, `src/app/page.tsx`, styles in `src/styles/`) is replaceable. A different UI needs only this:

1. **Adapters**: `GET /api/adapters` gives `id`, `label`, `description` and `placeholder` for each input type.
2. **Submit**: `POST /api/bridge/analyze` with `{ adapter, text?, image?, audio?, lat?, lon? }`; `image` and `audio` are base64 without a data-URL prefix (`src/lib/client/readAttachmentFile.ts` reads and checks a `File`). The reusable client hook is `src/hooks/useAnalyzeRequest.ts`; it validates the reply with the shared `AnalyzeResponseSchema`.
3. **Render a `Plan`** (above), with this behaviour in any UI:
   - Show `status` as text plus an icon, never colour alone.
   - For `emergency`, make the first action (the emergency number) the most prominent element.
   - Show `verified` on every action and evidence item, and show unverified items honestly.
   - For `review` and `degraded`, say that a person must confirm before acting.
   - Show the `disclaimer`, and offer the `ledger` and `gates` for transparency.
   - Render artifacts only when present: `qrSvg` as an `<img>` data URL with alt text (never raw SVG markup), and `packet`, `capXml` and `open311` as text.
4. **Announce** loading with `role="status"` and failures with `role="alert"`, and move focus to the result heading when it arrives.
5. **Inputs**: keep voice optional (typing must always work), request location only on a button press, label file inputs with formats and size, and keep reflow at 320 px.
6. **Optional**: `POST /api/packet/verify` for a clinician-facing "check this QR" screen.

Keep the security headers in `next.config.mjs` and `src/proxy.ts`. If a new UI needs other origins (fonts, analytics), widen the CSP in `src/lib/http/contentSecurityPolicy.ts` deliberately and update [SECURITY.md](SECURITY.md).
