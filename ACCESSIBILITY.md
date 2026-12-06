# Accessibility

Target: **WCAG 2.2 AA**. No AAA claim is made.

## Implemented

| Practice | WCAG | Where |
|---|---|---|
| `<html lang="en">`, one `h1`, ordered headings, header/main/footer landmarks; examples in a labelled section | 1.3.1, 2.4.6 | `src/app/layout.tsx`, `page.tsx`, `ExampleButtons.tsx` |
| Skip-to-content link is the first focusable element; `main` is focusable | 2.4.1 | `layout.tsx`, `src/styles/*.css` |
| Every control has a visible label: radios in a `fieldset`/`legend`, text box, photo, voice note, dictation language, coordinates | 1.3.1, 3.3.2, 4.1.2 | `Workbench.tsx`, `AdapterPicker.tsx`, `AttachmentField.tsx`, `VoiceDictation.tsx`, `CoordinateFields.tsx` |
| File inputs have help text (formats and size) linked with `aria-describedby`; errors use `role="alert"`, are linked to the input and set `aria-invalid` | 3.3.1, 3.3.3 | `AttachmentField.tsx` |
| Errors are prevented early: wrong type or > 4 MB is rejected before upload with a plain-language message | 3.3.1 | `src/lib/client/files.ts` |
| Dictation toggle uses `aria-pressed`; "Listening…" is announced in a polite live region; unsupported browsers get a text alternative, never a dead button | 4.1.2, 4.1.3 | `VoiceDictation.tsx` |
| Voice is optional: everything can be typed, and voice notes can be attached instead of dictated | 1.1.1 | `Workbench.tsx` |
| Location is only requested when the person presses "Use my location"; the result or refusal is announced | 3.2.2, 4.1.3 | `LocationButton.tsx`, `useDeviceLocation.ts` |
| Loading is announced (`role="status"`, `aria-live="polite"`, `aria-atomic`) and the form sets `aria-busy` | 4.1.3 | `ResultRegion.tsx`, `Workbench.tsx` |
| When the result arrives, focus moves to its heading so keyboard and screen-reader users land on it | 2.4.3, 3.2.2 | `PlanView.tsx` |
| Status never relies on colour: icon + text (Emergency, Ready, Needs human review, AI unavailable); verification state is text on every item | 1.4.1 | `PlanView.tsx` |
| Images have meaningful `alt`: the attached photo and the signed QR; the QR's packet is also given as focusable, labelled text | 1.1.1, 2.1.1 | `AttachmentField.tsx`, `ArtifactView.tsx` |
| Visible 3 px focus ring; buttons, radios, selects, file and text inputs at least 44 px tall | 2.4.7, 2.5.8 | `src/styles/*.css` |
| Reflow at 320 CSS px with no horizontal scrolling (fieldsets and file inputs constrained) | 1.4.10 | `src/styles/*.css`, `e2e/app.spec.ts` |
| `prefers-reduced-motion` removes every animation and transition; entrance animations move only (no opacity fade) so text colours are always final; nothing flashes | 2.3.1, 2.3.3 | `src/styles/motion.css`, `e2e/responsive.spec.ts` |
| Decorative graphics (starburst, waveform strip, loading dots) are `aria-hidden`; the real controls carry the meaning | 1.1.1, 1.3.1 | `Starburst.tsx`, `WaveCard.tsx`, `ResultRegion.tsx` |
| Zoom is never disabled; `viewport-fit=cover` with `env(safe-area-inset-*)` padding keeps content clear of notches; coarse pointers get 48 px targets; high-contrast and forced-colours styles; print styles | 1.4.4, 2.5.8 | `layout.tsx`, `base.css`, `responsive.css` |
| Focus ring colour adapts per card (lime on blue and navy on lime) so it is always visible | 2.4.7, 1.4.11 | `tokens.css`, `cards.css`, `plan.css` |
| Colour contrast checked by axe in a real browser | 1.4.3, 1.4.11 | `e2e/app.spec.ts` |

## Audited by (automated, all passing)

- **vitest-axe**: form (with all inputs) and result view, zero violations (`tests/ui.test.tsx`).
- **@axe-core/playwright** with `wcag2a, wcag2aa, wcag21aa, wcag22aa` on: the home page, the emergency result, the degraded result, the photo-attached result, and the page at 320 px wide (`e2e/app.spec.ts`).
- **Keyboard-only E2E**: example → submit → focus lands on the result heading → focus remains visible (`e2e/app.spec.ts`).
- **Responsive E2E**: six viewports from 320 px to 1920 px, no horizontal scroll, zero axe violations, 44 px targets (`e2e/responsive.spec.ts`).
- **Reflow E2E**: `scrollWidth` equals viewport width at 320 px.
- Component tests assert accessible names, descriptions, `aria-pressed`, `aria-invalid`, alerts and focus (`tests/ui.test.tsx`).

## Limits

Automated tools cover only part of WCAG; no manual screen-reader session (NVDA/VoiceOver) was recorded in this build. Output text is English; Hindi is supported for dictation input. A replacement UI must keep these behaviours ([UI_CONTRACT.md](UI_CONTRACT.md)).
