import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { z } from 'zod'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']
const VIEWPORTS = [
  { name: 'small phone', width: 320, height: 568 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'large phone landscape', width: 844, height: 390 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'laptop', width: 1280, height: 800 },
  { name: 'wide desktop', width: 1920, height: 1080 },
] as const

async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

for (const viewport of VIEWPORTS) {
  test(`${viewport.name} (${viewport.width}x${viewport.height}): no horizontal scroll, no axe violations`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
    expect(violations).toEqual([])
  })
}

/** Touch targets at least 44 CSS px tall (touch guidance; WCAG 2.5.8 asks for 24). */
const MIN_TARGET_PX = 44
/** The home page has more interactive controls than this, so the size check cannot pass on an empty page. */
const MIN_CONTROLS_ON_HOME = 8
/** The bento grid's column count at desktop width. */
const DESKTOP_COLUMNS = 12

const ManifestSchema = z.object({ name: z.string(), display: z.string() })

/** The computed animation of the first element matching the selector. */
const animationOf = (page: Page, selector: string): Promise<string> =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).animationName)

test('every button, link and radio is at least 44 CSS px tall (WCAG 2.5.8 and touch guidance)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const heights = await page
    .locator('button:visible, a[href]:visible, input[type=radio]:visible, select:visible')
    .evaluateAll<Array<{ name: string; height: number }>, void, HTMLElement>((nodes) =>
      nodes.map((node) => {
        // offsetHeight ignores the entrance transform. A radio is operated through its whole label pill,
        // so the label is the touch target.
        const target = node.closest('label') ?? node
        return { name: target.textContent?.trim() || node.tagName, height: target.offsetHeight }
      }),
    )
  expect(heights.length).toBeGreaterThan(MIN_CONTROLS_ON_HOME)
  expect(heights.filter((item) => item.height < MIN_TARGET_PX)).toEqual([])
  const buttons = await page
    .locator('button:visible')
    .evaluateAll<number[], void, HTMLElement>((nodes) => nodes.map((node) => node.offsetHeight))
  expect(Math.min(...buttons)).toBeGreaterThanOrEqual(MIN_TARGET_PX)
})

test('layout adapts: one column on phones, side by side on desktop', async ({ page }) => {
  const columns = async () =>
    page.locator('.bento').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  expect(await columns()).toBe(1)
  await page.setViewportSize({ width: 820, height: 900 })
  expect(await columns()).toBe(2)
  await page.setViewportSize({ width: 1280, height: 900 })
  expect(await columns()).toBe(DESKTOP_COLUMNS)
})

test('prefers-reduced-motion removes all decorative animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const names = await Promise.all(
    ['.hero', '.hero-star', '.wave-bars span', '.sos'].map((selector) => animationOf(page, selector)),
  )
  expect(names).toEqual(['none', 'none', 'none', 'none'])
})

test('animation is present when motion is allowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const name = await animationOf(page, '.wave-bars span')
  expect(name).toBe('bar')
})

test('navigation pills jump to their sections and the emergency link is a tel: link', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: /call 112/i }).first()).toHaveAttribute('href', 'tel:112')
  await page.getByRole('link', { name: 'examples' }).click()
  await expect(page).toHaveURL(/#examples$/)
  await expect(page.getByRole('heading', { name: 'Try an example' })).toBeInViewport()
})

test('is installable: manifest and icon are served; viewport allows zoom', async ({ page, request }) => {
  const manifest = ManifestSchema.parse(await (await request.get('/manifest.webmanifest')).json())
  expect(manifest).toMatchObject({ name: 'VeriBridge', display: 'standalone' })
  expect((await request.get('/icon.svg')).ok()).toBe(true)
  await page.goto('/')
  const viewport = await page.locator('meta[name=viewport]').getAttribute('content')
  expect(viewport).toContain('viewport-fit=cover')
  expect(viewport).not.toContain('user-scalable=no')
  expect(viewport).not.toContain('maximum-scale')
})

test('the full result screen also reflows on a phone (emergency card)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await page.getByLabel('Type, paste or dictate the messy input').fill('My father has chest pain and is sweating')
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  await expect(page.getByText('Call 112 now')).toBeVisible({ timeout: 25_000 })
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(violations).toEqual([])
})
