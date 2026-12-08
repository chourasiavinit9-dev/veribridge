# Accessibility

Target: **WCAG 2.2 AA**. No AAA claim is made, and no manual screen-reader result is claimed: the template at the end is empty until a person fills it in.

## WCAG 2.2 AA, criterion by criterion

| Criterion | How it is met | File | Test |
|---|---|---|---|
| 1.1.1 Non-text content | The attached photo has alt text ("Attached: name"); a voice note is named on screen; the QR code has an accessible name and its packet is also given as focusable text; decorative graphics (starburst, waveform, loading dots) are `aria-hidden`. Every voice or photo input has a text alternative: everything can be typed, and dictation falls back to a text hint where the browser has no speech API | `AttachmentField.tsx`, `ArtifactView.tsx`, `Starburst.tsx`, `WaveCard.tsx`, `VoiceDictation.tsx` | `tests/ui.test.tsx`, `tests/home.test.tsx`, `tests/components.test.tsx` |
| 1.3.1 Info and relationships | Landmarks (header, nav, main, footer), one `h1`, ordered headings, radios in a `fieldset` with a `legend`, help text linked with `aria-describedby` | `layout.tsx`, `page.tsx`, `AdapterPicker.tsx`, `AttachmentField.tsx` | `tests/shell.test.tsx` (landmark order), `tests/home.test.tsx`, axe |
| 1.3.2 Meaningful sequence | Reading order equals tab order equals source order; no positive `tabindex` | all components | `e2e/a11y.spec.ts` ("Tab reaches every control once, in reading order") |
| 1.4.1 Use of colour | Status is an icon plus text (Emergency, Ready, Needs human review, AI unavailable); every action and evidence item says "verified" or "not verified" in words | `PlanView.tsx` | `tests/ui.test.tsx` ("shows status as text, not colour alone") |
| 1.4.3 Contrast (minimum) | Text colours checked in a real browser at six widths and in every result state; in forced-colours mode every visible text is measured against its rendered background (4.5:1) | `src/styles/tokens.css` | axe in `e2e/*.spec.ts`; `e2e/a11y.spec.ts` (forced colours) |
| 1.4.4 Resize text | Zoom is never disabled; layout uses relative units | `layout.tsx` (`viewport`) | `e2e/responsive.spec.ts` (zoom-friendly viewport), `e2e/a11y.spec.ts` (400%) |
| 1.4.10 Reflow | No horizontal scrolling at 320 CSS px, including at 400% zoom of a 1280 x 1024 window (320 x 256 CSS px), where the whole flow still works by keyboard | `src/styles/*.css` | `e2e/states.spec.ts` (seven states at 320 px), `e2e/a11y.spec.ts` |
| 1.4.11 Non-text contrast | Every focus ring is solid, at least 2 px, and at least 3:1 against what surrounds it; the ring colour adapts per card (navy on lime, lime on blue, and navy again on the selected lime choice) | `base.css`, `cards.css`, `forms.css` | `e2e/a11y.spec.ts` ("every focus ring is solid, at least 2 px wide and 3:1"); this test found the 1:1 ring on the selected choice, now fixed |
| 1.4.12 Text spacing | With line height 1.5, letter spacing 0.12em, word spacing 0.16em and paragraph spacing 2em forced on, no visible text is clipped and nothing scrolls sideways | `src/styles/*.css` | `e2e/a11y.spec.ts` (at 320 and 1280 px) |
| 1.4.13 Content on hover or focus | No hover-only or focus-only content | — | — |
| 2.1.1 Keyboard | Every feature works with the keyboard alone, including the result's ledger and the packet text | all components | `e2e/app.spec.ts` ("the whole flow works with the keyboard alone"), `e2e/a11y.spec.ts` |
| 2.1.2 No keyboard trap | Tab moves through every control once and leaves the page | all components | `e2e/a11y.spec.ts` (tab order) |
| 2.3.1 Three flashes | Nothing flashes | `motion.css` | — |
| 2.3.3 Animation from interactions (supported, not claimed as AAA) | `prefers-reduced-motion` removes every animation and transition | `motion.css` | `e2e/responsive.spec.ts` |
| 2.4.1 Bypass blocks | The skip link is the first focusable element and targets `main` | `layout.tsx` | `tests/shell.test.tsx`, `e2e/app.spec.ts`, `e2e/a11y.spec.ts` |
| 2.4.3 Focus order | Source order; when a result arrives, focus moves to its heading | `PlanView.tsx` | `tests/ui.test.tsx`, `e2e/states.spec.ts` |
| 2.4.6 Headings and labels | Descriptive headings and visible labels on every control | components | axe, `tests/ui.test.tsx` |
| 2.4.7 Focus visible | 3 px ring on every focusable element; forced colours use `Highlight` | `base.css`, `responsive.css` | `e2e/a11y.spec.ts` |
| 2.4.11 Focus not obscured (minimum) | No sticky header or overlay covers the focused element; `scroll-padding-top` keeps it clear | `base.css`, `responsive.css` | `e2e/a11y.spec.ts` (keyboard flow at 320 x 256) |
| 2.5.3 Label in name | Accessible names start with the visible label text | components | axe |
| 2.5.8 Target size (minimum) | Every button, link and radio is at least 44 CSS px tall; 48 px on coarse pointers | `base.css`, `forms.css`, `responsive.css` | `e2e/responsive.spec.ts` |
| 3.1.1 Language of page | `<html lang="en">`; the dictation language can be set to Hindi | `layout.tsx`, `VoiceDictation.tsx` | `tests/shell.test.tsx`, `tests/ui.test.tsx` |
| 3.2.2 On input | Nothing changes context on input; location is requested only when "Use my location" is pressed | `LocationButton.tsx` | `tests/ui.test.tsx` |
| 3.3.1 Error identification | Wrong type or over 4 MB is rejected before upload with a plain message in `role="alert"`, linked to the input, which gets `aria-invalid` | `AttachmentField.tsx`, `src/lib/client/files.ts` | `tests/ui.test.tsx`, `e2e/states.spec.ts` (error state) |
| 3.3.2 Labels or instructions | Every input has a label and format help | components | `tests/ui.test.tsx` |
| 4.1.2 Name, role, value | Native controls; the dictation toggle uses `aria-pressed` | `VoiceDictation.tsx` | `tests/ui.test.tsx` |
| 4.1.3 Status messages | Loading in `role="status"` with `aria-live="polite"` and `aria-atomic`, the form sets `aria-busy`; errors in `role="alert"`; "Listening" and location results are announced | `ResultRegion.tsx`, `Workbench.tsx`, `VoiceDictation.tsx`, `LocationButton.tsx` | `tests/ui.test.tsx`, `e2e/states.spec.ts` (loading state) |

User settings beyond WCAG AA are honoured too: `prefers-contrast: more` gives cards a solid 3 px border instead of a shadow, and forced colours keep every control's border (`responsive.css`, tested in `e2e/a11y.spec.ts`).

## Automated evidence

- **axe in a real browser** (`@axe-core/playwright` 4.14.1, tags `wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa` and `best-practice`): the home page, and seven states (home, emergency, degraded, review, act, loading, error) at 320, 390, 820 and 1280 px, 28 tests in `e2e/states.spec.ts`; six viewports in `e2e/responsive.spec.ts`; emergency, degraded, photo and voice-note results in `e2e/app.spec.ts`. Zero violations.
- **Checks axe cannot make** (`e2e/a11y.spec.ts`, 7 tests): tab order, focus-ring width and contrast, forced colours, more contrast, text spacing at two widths, and the keyboard flow at 400% zoom. Each was shown to fail when the behaviour it guards was broken.
- **vitest-axe** on the form and the result view, and component tests for names, descriptions, `aria-pressed`, `aria-invalid`, live regions, alerts and focus (`tests/ui.test.tsx`, `tests/home.test.tsx`, `tests/components.test.tsx`).
- **Lighthouse accessibility 100** on mobile and desktop ([EFFICIENCY.md](EFFICIENCY.md#lighthouse), [smoke-output/lighthouse-summary.json](smoke-output/lighthouse-summary.json)).

## Manual checks

**Status: not performed.** A template for a person to fill in. Blank cells mean untested; nothing here is claimed until a tester records it.

Tester: ____  Date: ____  Device, browser and OS: ____

| # | Check | Expected | NVDA (Windows, Firefox or Chrome) | VoiceOver (macOS Safari or iOS) | TalkBack (Android Chrome) |
|---|---|---|---|---|---|
| 1 | Press Tab once on page load and activate the link | "Skip to main content" is announced and focus moves to the main content | | | |
| 2 | Navigate by headings and by landmarks | One h1, ordered headings; header, navigation, main and footer | | | |
| 3 | Move through the form | Every control is announced with its label, state and help text | | | |
| 4 | Attach a wrong or oversized file | The error is announced and tied to the input | | | |
| 5 | Submit the "Traffic accident" example | "Checking and verifying" is announced, then focus lands on the result heading | | | |
| 6 | Read the emergency result | The status and "Call 112 now" come first | | | |
| 7 | Toggle dictation | The pressed state and "Listening" are announced | | | |
| 8 | Press "Use my location" and deny it | The refusal is announced | | | |
| 9 | Complete the whole flow with the keyboard or swipe gestures only | No trap; focus is always visible | | | |
| 10 | Zoom to 200% and 400% (or the system's largest text size) | No loss of content, no horizontal scrolling | | | |

## Limits

Automated tools cover only part of WCAG, and no screen-reader session has been recorded. Output text is English; Hindi is supported for dictation input. A replacement UI must keep these behaviours ([UI_CONTRACT.md](UI_CONTRACT.md)).
