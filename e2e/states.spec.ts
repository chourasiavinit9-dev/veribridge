import { expect, type Page, test } from '@playwright/test'

import { expectNoAxeViolations, horizontalOverflow, RESULT_TIMEOUT_MS, submitText } from './helpers'

/**
 * Every main screen and result state, at four widths: no axe violations (WCAG 2.2 AA tags)
 * and no horizontal scroll.
 */

/** Small phone, phone, tablet and laptop widths, in CSS px. */
const WIDTHS = Object.values({ smallPhone: 320, phone: 390, tablet: 820, laptop: 1280 })

/** Submits the text and waits until focus lands on the result heading. */
async function submit(page: Page, text: string, expected: RegExp): Promise<void> {
  await submitText(page, text)
  await expect(page.getByRole('heading', { level: 2, name: expected })).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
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
]

let client = 0

for (const width of WIDTHS) {
  for (const state of STATES) {
    client += 1
    const forwardedFor = `203.0.113.${client}`
    test(`${state.name} at ${width}px: no axe violations, no horizontal scroll`, async ({ page }) => {
      // Each test is its own client so 16 extra submits do not trip the 20-per-minute rate limit meant for real users.
      await page.setExtraHTTPHeaders({ 'x-forwarded-for': forwardedFor })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await state.reach(page)
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expectNoAxeViolations(page)
    })
  }
}
