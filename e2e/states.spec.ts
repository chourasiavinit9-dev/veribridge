import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/**
 * Every main screen and result state, at four widths: no axe violations (WCAG 2.2 AA tags)
 * and no horizontal scroll.
 */

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']
/** Small phone, phone, tablet and laptop widths, in CSS px. */
const WIDTHS = Object.values({ smallPhone: 320, phone: 390, tablet: 820, laptop: 1280 })

async function submit(page: Page, text: string, expected: RegExp): Promise<void> {
  await page.getByLabel('Type, paste or dictate the messy input').fill(text)
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  await expect(page.getByRole('heading', { level: 2, name: expected })).toBeFocused({ timeout: 25_000 })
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
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
      expect(violations).toEqual([])
    })
  }
}
