import { expect, type Page, test } from '@playwright/test'

import { contrastRatio } from './contrast'
import { expectNoAxeViolations, horizontalOverflow, RESULT_TIMEOUT_MS, submitText } from './page-steps'

/** Keyboard, focus, forced colours, contrast, text spacing and zoom: the checks axe cannot make on its own. */

/** WCAG 1.4.11: a focus indicator needs 3:1 against what is next to it; 2.4.7 needs it to be visible at all. */
const FOCUS = { MIN_CONTRAST: 3, MIN_WIDTH_PX: 2 }

/** Marks every control the keyboard should reach, in document order, and returns how many there are. */
const markFocusable = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary, [tabindex]'
    const seenRadioGroups = new Set<string>()
    const reachable = [...document.querySelectorAll<HTMLElement>(selector)].filter((element) => {
      if (element.tabIndex < 0 || !element.checkVisibility()) return false
      if (!(element instanceof HTMLInputElement) || element.type !== 'radio') return true
      if (!element.checked || seenRadioGroups.has(element.name)) return false
      seenRadioGroups.add(element.name)
      return true
    })
    reachable.forEach((element, index) => element.setAttribute('data-order', String(index)))
    return reachable.length
  })

/** Characters of a control's name or text kept in failure messages. */
const NAME_CHARS = 40
/** WCAG 1.4.3 contrast for normal-size text. */
const TEXT_MIN_CONTRAST = 4.5

/**
 * Visible text that sticks out of a box that clips its overflow. Decorative aria-hidden parts are excluded, and so
 * are the options of a closed select, which have no layout box of their own.
 */
const clippedText = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const clips = (element: Element): boolean =>
      [getComputedStyle(element).overflowX, getComputedStyle(element).overflowY].some((value) => value !== 'visible')
    const outside = (inner: DOMRect, outer: DOMRect): boolean =>
      inner.bottom > outer.bottom + 1 || inner.right > outer.right + 1 || inner.top < outer.top - 1
    const textIn = (box: Element): Element[] =>
      [...box.querySelectorAll('*')].filter(
        (element) =>
          !element.closest('[aria-hidden="true"], select') &&
          [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
      )
    return [...document.querySelectorAll('body *')].filter(clips).flatMap((box) => {
      const frame = box.getBoundingClientRect()
      return textIn(box)
        .filter((element) => outside(element.getBoundingClientRect(), frame))
        .map((element) => (element.textContent ?? '').trim())
    })
  })

/** Stops a browser may add on its own; and the position reported once focus has left the page. */
const EXTRA_BROWSER_STOPS = 5
const LEFT_PAGE = -1

/** Where the focused element sits in document order, or LEFT_PAGE once focus has moved past the last control. */
const focusedPosition = (page: Page): Promise<number> =>
  page.evaluate((leftPage) => {
    const element = document.activeElement
    return element && element !== document.body ? [...document.querySelectorAll('*')].indexOf(element) : leftPage
  }, LEFT_PAGE)

/** Document-order positions of the controls `markFocusable` marked. */
const controlPositions = (page: Page): Promise<number[]> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('*')]
    return [...document.querySelectorAll('[data-order]')].map((element) => all.indexOf(element))
  })

/**
 * One trip into the page: the focused element's order mark, outline and the first opaque background behind it,
 * and, when asked, the rendered colour and background of every element that holds visible text.
 */
const colourSnapshot = (page: Page, includeText: boolean) =>
  page.evaluate(
    ({ nameChars, withText }) => {
      const backgroundOf = (start: Element | null): string => {
        for (let node = start; node; node = node.parentElement) {
          const background = getComputedStyle(node).backgroundColor
          if (background !== 'rgba(0, 0, 0, 0)') return background
        }
        return 'rgb(255, 255, 255)'
      }
      const holdsText = (element: Element): boolean =>
        element.checkVisibility() &&
        [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
      const element = document.activeElement ?? document.body
      const style = getComputedStyle(element)
      const label = element.getAttribute('aria-label') ?? element.textContent ?? ''
      const focus = {
        order: element.getAttribute('data-order') ?? 'none',
        name: label.trim().slice(0, nameChars),
        outline: { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) },
        colors: { ring: style.outlineColor, behind: backgroundOf(element.parentElement) },
      }
      const texts = withText
        ? [...document.querySelectorAll('body *')].filter(holdsText).map((item) => ({
            sample: (item.textContent ?? '').trim().slice(0, nameChars),
            text: getComputedStyle(item).color,
            behind: backgroundOf(item),
          }))
        : []
      return { focus, texts }
    },
    { nameChars: NAME_CHARS, withText: includeText },
  )

const focusedRing = async (page: Page) => (await colourSnapshot(page, false)).focus
const textColours = async (page: Page) => (await colourSnapshot(page, true)).texts

test.describe('keyboard and focus', () => {
  test('Tab reaches every control once, in reading order, starting with the skip link', async ({ page }) => {
    await page.goto('/')
    const count = await markFocusable(page)
    await expect(page.locator('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')).toHaveCount(0)
    const stops: number[] = []
    // Browsers may add their own stops (newer Chromium makes a scrolling box focusable), so allow a few more.
    for (let step = 0; step < count + EXTRA_BROWSER_STOPS; step += 1) {
      await page.keyboard.press('Tab')
      const position = await focusedPosition(page)
      if (position === LEFT_PAGE) break
      stops.push(position)
    }
    const controls = await controlPositions(page)
    expect(stops[0]).toBe(controls[0])
    expect(stops).toEqual([...stops].sort((a, b) => a - b))
    expect(new Set(stops).size).toBe(stops.length)
    expect(controls.filter((position) => !stops.includes(position))).toEqual([])
    expect(await page.locator('[data-order="0"]').textContent()).toBe('Skip to main content')
  })

  test('every focus ring is solid, at least 2 px wide and 3:1 against what surrounds it', async ({ page }) => {
    await page.goto('/')
    const count = await markFocusable(page)
    const weak: string[] = []
    for (let step = 0; step < count + EXTRA_BROWSER_STOPS; step += 1) {
      await page.keyboard.press('Tab')
      if ((await focusedPosition(page)) === LEFT_PAGE) break
      const ring = await focusedRing(page)
      const contrast = contrastRatio(ring.colors.ring, ring.colors.behind)
      const visible = ring.outline.style !== 'none' && ring.outline.width >= FOCUS.MIN_WIDTH_PX
      if (!visible || contrast < FOCUS.MIN_CONTRAST) weak.push(`${ring.name}: ${contrast.toFixed(2)}:1`)
    }
    expect(weak).toEqual([])
  })
})

test.describe('high-contrast settings', () => {
  test('forced colours (Windows High Contrast): borders stay, focus uses Highlight, all text reads at 4.5:1', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto('/')
    const button = page.getByRole('button', { name: 'Traffic accident' })
    expect(await button.evaluate((element) => getComputedStyle(element).borderTopStyle)).toBe('solid')
    await button.focus()
    expect(await button.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid')
    // axe's contrast rule reads the authored colours, not the system colours the browser now paints, so it is
    // replaced by a measurement of what is actually rendered.
    const weak = (await textColours(page)).filter((pair) => contrastRatio(pair.text, pair.behind) < TEXT_MIN_CONTRAST)
    expect(weak).toEqual([])
    await expectNoAxeViolations(page, ['color-contrast'])
  })

  test('"more contrast" gives cards a solid 3 px border instead of a shadow', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' })
    await page.goto('/')
    const card = page.locator('.card').first()
    expect(await card.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe('3px')
    expect(await card.evaluate((element) => getComputedStyle(element).boxShadow)).toBe('none')
  })
})

test.describe('text spacing and zoom', () => {
  // The WCAG 1.4.12 override is injected as a style tag, which the page's nonce CSP would rightly block.
  test.use({ bypassCSP: true })

  for (const width of Object.values({ phone: 320, laptop: 1280 })) {
    test(`text spacing overrides (WCAG 1.4.12) at ${width}px clip nothing and cause no horizontal scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await page.addStyleTag({
        content:
          '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }' +
          ' p { margin-bottom: 2em !important; }',
      })
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      expect(await clippedText(page)).toEqual([])
    })
  }

  test('at 400% zoom of a 1280 x 1024 window (320 x 256 CSS px) the whole flow works by keyboard', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': '203.0.113.200' })
    await page.setViewportSize({ width: 320, height: 256 })
    await page.goto('/')
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await submitText(page, 'My father has chest pain and is sweating')
    const heading = page.getByRole('heading', { level: 2, name: /emergency signs detected/i })
    await expect(heading).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
  })
})
