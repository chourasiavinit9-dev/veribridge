import { type APIRequestContext, expect, test } from '@playwright/test'
import { z } from 'zod'

import { HTTP_STATUS } from '../src/lib/constants'
import { expectNoAxeViolations, horizontalOverflow, RESULT_TIMEOUT_MS, submitText } from './page-steps'

const MockCallsSchema = z.object({
  calls: z.array(z.object({ model: z.string(), status: z.number(), run: z.string().nullable() })),
})
const AdaptersSchema = z.object({ adapters: z.array(z.object({ id: z.string() })) })

async function mockCalls(request: APIRequestContext): Promise<z.infer<typeof MockCallsSchema>['calls']> {
  return MockCallsSchema.parse(await (await request.get('http://127.0.0.1:3199/calls')).json()).calls
}

test('home page is accessible and has a working skip link', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/VeriBridge/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  await expectNoAxeViolations(page)
})

test('submit stays disabled until there is text', async ({ page }) => {
  await page.goto('/')
  const button = page.getByRole('button', { name: 'Bridge to verified actions' })
  await expect(button).toBeDisabled()
  await page.getByLabel('Type, paste or dictate the messy input').fill('hello')
  await expect(button).toBeEnabled()
})

test('emergency signs show the emergency number even though the AI service fails', async ({ page }) => {
  await page.goto('/')
  await submitText(page, 'My father has chest pain and is sweating')
  const plan = page.getByRole('region', { name: /emergency signs detected/i })
  await expect(plan).toBeVisible({ timeout: RESULT_TIMEOUT_MS })
  await expect(plan.getByText('Call 112 now')).toBeVisible()
  await expectNoAxeViolations(page)
})

test('a non-emergency input degrades honestly when the AI service is unavailable', async ({ page }) => {
  await page.goto('/')
  await submitText(page, 'Mom takes Ecosprin daily')
  await expect(page.getByText('AI unavailable: safety rules only')).toBeVisible({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText(/ledger/i)).toBeVisible()
  await expectNoAxeViolations(page)
})

test('happy path: the first model is overloaded, the fallback answers, and a verified plan is shown', async ({
  page,
  request,
}) => {
  const run = String(Date.now())
  await page.goto('/')
  await submitText(page, `Mom, 72, takes Ecosprin 75 mg and Coumadin daily. She has asthma. (run ${run})`)
  const heading = page.getByRole('heading', { level: 2, name: /interaction/i })
  await expect(heading).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText('Do not combine warfarin + aspirin until a pharmacist or doctor confirms')).toBeVisible()
  await expect(page.getByRole('img', { name: /QR/i })).toBeVisible()
  const extraction = (await mockCalls(request)).filter((call) => call.run === run && call.model.startsWith('gemini-3'))
  expect(extraction.map(({ model, status }) => ({ model, status }))).toEqual([
    { model: 'gemini-3.8-flash', status: 503 },
    { model: 'gemini-3.8-flash', status: 503 },
    { model: 'gemini-3.5-flash-lite', status: 200 },
  ])
  await expectNoAxeViolations(page)
})

test('every input named in the problem statement has a visible control', async ({ page }) => {
  await page.goto('/')
  for (const example of ['Messy medical history', 'Viral news forward', 'Traffic accident', 'Weather emergency']) {
    await expect(page.getByRole('button', { name: example })).toBeVisible()
  }
  await expect(page.getByLabel('Photo')).toBeVisible()
  await expect(page.getByLabel('Voice note')).toBeVisible()
  await expect(
    page.getByRole('button', { name: /start dictation/i }).or(page.getByText(/live dictation is not available/i)),
  ).toBeVisible()
  await expect(page.getByRole('radio', { name: /medical history/i })).toBeVisible()
  await expect(page.getByRole('radio', { name: /disaster, traffic, weather or news/i })).toBeVisible()
  await page.getByRole('button', { name: 'Weather emergency' }).click()
  await expect(page.getByLabel('Type, paste or dictate the messy input')).toHaveValue(/Heavy rain/)
  await expect(page.getByRole('radio', { name: /disaster, traffic, weather or news/i })).toBeChecked()
})

test('the civic adapter can be selected by keyboard', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: /disaster, traffic/i }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('radio', { name: /disaster, traffic/i })).toBeChecked()
  await expect(page.getByPlaceholder(/NH48/i)).toBeVisible()
})

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test('a photo alone can be submitted and the 112 safety net shows when AI is unavailable', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Photo').setInputFiles({ name: 'prescription.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByRole('img', { name: 'Attached: prescription.png' })).toBeVisible()
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  await expect(page.getByText('If anyone is in danger, call 112')).toBeVisible({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByRole('heading', { level: 2, name: /AI service is unavailable/i })).toBeFocused()
  await expectNoAxeViolations(page)
})

test('a voice note alone is transcribed, and a red flag in the transcript brings the emergency number', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Voice note').setInputFiles('samples/voice-note.wav')
  await expect(page.getByText('Attached: voice-note.wav')).toBeVisible()
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  const heading = page.getByRole('heading', { level: 2, name: /emergency signs detected/i })
  await expect(heading).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText('Call 112 now')).toBeVisible()
  await page.getByText(/Glass-box ledger/).click()
  await expect(page.getByText(/On transcribed or photographed text: Emergency rules fired/)).toBeVisible()
  await expectNoAxeViolations(page)
})

test('the traffic accident example triggers the emergency floor and Good Samaritan guidance', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Traffic accident' }).click()
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  await expect(page.getByText('Call 112 now')).toBeVisible({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText(/without fear of legal trouble/i)).toBeVisible()
})

test('the API rejects a disguised file whose bytes are not an image', async ({ request }) => {
  const fake = Buffer.from('%PDF-1.7 not a photo').toString('base64')
  const response = await request.post('/api/bridge/analyze', { data: { adapter: 'clinical', image: fake } })
  expect(response.status()).toBe(HTTP_STATUS.BAD_REQUEST)
})

test('API: health, adapters and validation errors', async ({ request }) => {
  expect((await request.get('/api/health')).ok()).toBe(true)
  const adapters = AdaptersSchema.parse(await (await request.get('/api/adapters')).json())
  expect(adapters.adapters.map((adapter) => adapter.id)).toEqual(['clinical', 'civic'])
  const invalid = await request.post('/api/bridge/analyze', { data: { adapter: 'clinical', text: '' } })
  expect(invalid.status()).toBe(HTTP_STATUS.BAD_REQUEST)
  const wrongType = await request.post('/api/bridge/analyze', { headers: { 'content-type': 'text/plain' }, data: 'x' })
  expect(wrongType.status()).toBe(HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE)
})

test('pages get a fresh nonce policy with no unsafe source; API routes allow nothing', async ({ request }) => {
  const page = (await request.get('/')).headers()
  const policy = page['content-security-policy'] ?? ''
  expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/)
  expect(policy).not.toContain('unsafe')
  expect((await request.get('/')).headers()['content-security-policy']).not.toBe(policy)
  expect(page['x-frame-options']).toBe('DENY')
  expect(page['x-content-type-options']).toBe('nosniff')
  expect(page['permissions-policy']).toBe('camera=(), microphone=(self), geolocation=(self)')
  expect(page['cross-origin-opener-policy']).toBe('same-origin')
  expect(page['cross-origin-resource-policy']).toBe('same-origin')
  const api = (await request.get('/api/health')).headers()
  expect(api['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'")
})

test('the whole flow runs under the nonce policy without a single CSP violation', async ({ page }) => {
  // Chrome reports every blocked script, style or eval as a DevTools issue, even when the page catches the error.
  const devtools = await page.context().newCDPSession(page)
  const issues: string[] = []
  devtools.on('Audits.issueAdded', ({ issue }) => issues.push(issue.code))
  await devtools.send('Audits.enable')
  await page.goto('/')
  await page.getByRole('button', { name: 'Traffic accident' }).click()
  await page.getByRole('button', { name: 'Bridge to verified actions' }).click()
  const heading = page.getByRole('heading', { level: 2, name: /emergency signs detected/i })
  await expect(heading).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await page.getByText(/Glass-box ledger/).click()
  expect(issues.filter((code) => code === 'ContentSecurityPolicyIssue')).toEqual([])
})

test('reflows at 320 CSS px without horizontal scrolling (WCAG 1.4.10)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
})

test('the whole flow works with the keyboard alone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Messy medical history' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Type, paste or dictate the messy input')).toHaveValue(/Ecosprin/)
  await page.getByRole('button', { name: 'Bridge to verified actions' }).focus()
  await page.keyboard.press('Enter')
  const heading = page.getByRole('heading', { level: 2, name: /AI service is unavailable/i })
  await expect(heading).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()
})

test.describe('device location in a real browser', () => {
  test.use({ geolocation: { latitude: 28.61394, longitude: 77.20902 }, permissions: ['geolocation'] })

  test('"Use my location" fills latitude and longitude from the device when location is allowed', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /use my location/i }).click()
    await expect(page.getByText('Location added.')).toBeVisible()
    await expect(page.getByLabel(/latitude/i)).toHaveValue('28.6139')
    await expect(page.getByLabel(/longitude/i)).toHaveValue('77.209')
  })
})

test('"Use my location" explains how to allow location when the browser refuses it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /use my location/i }).click()
  await expect(page.getByText(/permission was not given\. Allow location for this site/i)).toBeVisible()
  await expect(page.getByLabel(/latitude/i)).toHaveValue('')
})
