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
