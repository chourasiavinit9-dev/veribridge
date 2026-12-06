# UI contract

The bundled UI (`src/components`, `src/hooks`, `src/app/page.tsx`) is a responsive, animated lime-and-blue "bento" interface (styles in `src/styles/*.css`, tokens in `tokens.css`). It is replaceable: a different UI needs only this:

1. **Adapters**: `GET /api/adapters` (or `listAdapters()` on the server) gives `id`, `label`, `description` and `placeholder` for each input type.
2. **Submit**: `POST /api/bridge/analyze` with `{ adapter, text?, image?, audio?, lat?, lon? }` (`image`/`audio` are base64 without a data-URL prefix; `src/lib/client/files.ts` reads and checks a `File`). The reusable client hook is `src/hooks/useVeriBridge.ts`; it validates the response with the shared `PlanSchema`.
3. **Render a `Plan`** (see [API_DOCS.md](API_DOCS.md)). Required behaviour for any UI:
   - Show `status` as text plus an icon, never colour alone.
   - For `emergency`, make the first action (the emergency number) the most prominent element.
   - Show `verified` on every action and evidence item; show `unverified` honestly.
   - For `review` and `degraded`, say that a person must confirm before acting.
   - Show the `disclaimer`.
   - Offer the `ledger` ("glass box") and `gates` for transparency.
   - Render artifacts only if present: `qrSvg` as an image with alt text, `packet`, `capXml`, `open311` as text. Do not inject the SVG as raw HTML; use an `<img>` data URL as `ArtifactView` does.
4. **Announce** loading with `role="status"` and failures with `role="alert"`; move focus to the result heading when it arrives.
4b. **Inputs**: keep voice optional (typing must always work), request location only on a button press, label file inputs with formats and size, and keep reflow at 320 px.
5. **Optional**: `POST /api/packet/verify` for a clinician-facing "check this QR" screen.

Keep the security headers in `next.config.mjs`. If the new UI needs other origins (fonts, analytics), widen the CSP deliberately and update [SECURITY.md](SECURITY.md).
