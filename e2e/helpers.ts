import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

/** The axe rule sets for WCAG 2.0 A and AA, 2.1 AA and 2.2 AA. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']

/** How long a submit may take to show its result; the 503-fallback path retries and waits between attempts. */
export const RESULT_TIMEOUT_MS = 25_000

export async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(violations).toEqual([])
}

/** Types the text into the form and presses the submit button. */
export async function submitText(page: Page, text: string): Promise<void> {
  await page.getByLabel('Type, paste or dictate the messy input').fill(text)
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
}

/** Width of the page beyond the viewport; anything above zero means horizontal scrolling. */
export const horizontalOverflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
