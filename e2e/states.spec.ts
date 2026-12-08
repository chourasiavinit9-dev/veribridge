import { expect, type Page, test } from '@playwright/test'

import { expectNoAxeViolations, horizontalOverflow, RESULT_TIMEOUT_MS, submitText } from './page-steps'

/**
 * Every main screen and result state, at four widths: no axe violations (WCAG 2.2 AA and best-practice tags)
 * and no horizontal scroll. Loading and error are produced by holding or failing the API call in the browser.
 */

/** Small phone, phone, tablet and laptop widths, in CSS px. */
const WIDTHS = Object.values({ smallPhone: 320, phone: 390, tablet: 820, laptop: 1280 })

/** Submits the text and waits until focus lands on the result heading. */
async function submit(page: Page, text: string, expected: RegExp): Promise<void> {
  await submitText(page, text)
  await expect(page.getByRole('heading', { level: 2, name: expected })).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
}

const ANALYZE = '**/api/bridge/analyze'

/** Holds the analyze request open, so the page stays in its loading state while it is checked. */
async function loading(page: Page): Promise<void> {
  await page.route(ANALYZE, () => undefined)
  await submitText(page, 'My father has chest pain and is sweating')
  await expect(page.getByRole('status').getByText(/checking and verifying/i)).toBeVisible()
}

/** Answers the analyze request with a server error, so the page shows its error alert. */
async function failing(page: Page): Promise<void> {
  await page.route(ANALYZE, (route) => route.fulfill({ status: 500, json: { error: 'internal_error' } }))
  await submitText(page, 'My father has chest pain and is sweating')
  await expect(page.getByRole('alert').filter({ hasText: /emergency, call 112/i })).toBeVisible()
}

/** Low-confidence gates (the mock's "not sure" scenario) send the plan to human review. */
async function review(page: Page): Promise<void> {
  await submit(page, 'Mom takes Ecosprin and Coumadin daily, I am not sure of the doses', /interaction/i)
  await expect(page.getByText('Have a qualified person confirm this before acting on it')).toBeVisible()
}

const STATES: ReadonlyArray<{ name: string; reach: (page: Page) => Promise<void> }> = [
  { name: 'home', reach: async () => undefined },
  {
    name: 'emergency result',
    reach: (page) => submit(page, 'My father has chest pain and is sweating', /emergency signs detected/i),
  },
  {
    name: 'degraded result',
    reach: (page) => submit(page, 'I have had a mild headache since yesterday', /AI service is unavailable/i),
  },
  {
    name: 'verified plan (act)',
    reach: (page) => submit(page, 'Mom, 72, takes Ecosprin 75 mg and Coumadin daily. She has asthma.', /interaction/i),
  },
  { name: 'review result', reach: review },
  { name: 'loading', reach: loading },
  { name: 'error', reach: failing },
]

let client = 0

for (const width of WIDTHS) {
  for (const state of STATES) {
    client += 1
    const forwardedFor = `203.0.113.${client}`
    test(`${state.name} at ${width}px: no axe violations, no horizontal scroll`, async ({ page }) => {
      // Each test is its own client so 28 extra submits do not trip the 20-per-minute rate limit meant for real users.
      await page.setExtraHTTPHeaders({ 'x-forwarded-for': forwardedFor })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await state.reach(page)
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expectNoAxeViolations(page)
    })
  }
}
