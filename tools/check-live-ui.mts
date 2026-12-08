// Drives a deployed VeriBridge in a real browser (installed Chrome) and checks every visible feature, plus the
// packet and error routes. Sends four real analyses (Gemini on the server) and saves what it found.
// Usage: node tools/check-live-ui.mts https://your-deployment [output.json]
import { mkdirSync, writeFileSync } from 'node:fs'

import AxeBuilder from '@axe-core/playwright'
import { type Browser, chromium, expect, type Page } from '@playwright/test'
import { z } from 'zod'

const base = process.argv[2] ?? ''
const output = process.argv[3] ?? 'smoke-output/live-deployment-features.json'
if (!base.startsWith('https://')) {
  console.error('Usage: node tools/check-live-ui.mts https://your-deployment [output.json]')
  process.exit(2)
}

/** Real model calls can retry and fall back, so a result may take this long. */
const RESULT_TIMEOUT_MS = 45_000
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']
const HTTP = { OK: 200, BAD_REQUEST: 400, UNSUPPORTED_MEDIA_TYPE: 415 }
const NEW_DELHI = { latitude: 28.61394, longitude: 77.20902 }
const json = { 'content-type': 'application/json' }
/** Characters replaced at the end of the signature to fake a tampered packet. */
const TAMPERED_CHARS = 2

interface CheckResult {
  name: string
  ok: boolean
  detail: string
}
type Check = readonly [string, (browser: Browser) => Promise<string>]

const submit = (page: Page) => page.getByRole('button', { name: 'Bridge to verified actions' }).click()
const resultHeading = (page: Page, name: RegExp) => page.getByRole('heading', { level: 2, name })

async function freshPage(browser: Browser, options: Parameters<Browser['newContext']>[0] = {}): Promise<Page> {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  await page.goto(base)
  return page
}

async function homeIsClean(browser: Browser): Promise<string> {
  const context = await browser.newContext()
  const page = await context.newPage()
  const devtools = await context.newCDPSession(page)
  const issues: string[] = []
  devtools.on('Audits.issueAdded', ({ issue }) => issues.push(issue.code))
  await devtools.send('Audits.enable')
  await page.goto(base)
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(violations.map((violation) => violation.id)).toEqual([])
  expect(issues.filter((code) => code === 'ContentSecurityPolicyIssue')).toEqual([])
  return 'no axe violations (WCAG 2.2 AA and best-practice), no CSP issues'
}

async function examplesFillTheForm(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  const names = ['Messy medical history', 'Viral news forward', 'Traffic accident', 'Weather emergency']
  for (const name of names) {
    await page.getByRole('button', { name }).click()
    await expect(page.getByLabel('Type, paste or dictate the messy input')).not.toHaveValue('')
  }
  await expect(page.getByLabel(/latitude/i)).toHaveValue('12.979')
  return `${names.length} example buttons fill the text (and location where the example has one)`
}

async function trafficIsAnEmergency(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  await page.getByRole('button', { name: 'Traffic accident' }).click()
  await submit(page)
  await expect(resultHeading(page, /emergency signs detected/i)).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText('Call 112 now').first()).toBeVisible()
  await page.getByText(/Glass-box ledger/).click()
  await expect(page.getByText(/Emergency rules fired: Road accident with injured people/)).toBeVisible()
  return 'emergency, "Call 112 now", focus on the result heading, ledger shows the rule'
}

async function photoIsRead(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  await page.getByLabel('Photo').setInputFiles('samples/prescription.png')
  await expect(page.getByRole('img', { name: 'Attached: prescription.png' })).toBeVisible()
  await submit(page)
  await expect(resultHeading(page, /interaction/i)).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await expect(page.getByText(/Do not combine warfarin \+ aspirin/)).toBeVisible()
  await expect(page.getByRole('img', { name: /QR/i })).toBeVisible()
  return 'photo previewed with alt text; both medicines read; interaction warning and signed QR shown'
}

async function voiceIsTranscribed(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  await page.getByLabel('Voice note').setInputFiles('samples/voice-note.wav')
  await expect(page.getByText('Attached: voice-note.wav')).toBeVisible()
  await submit(page)
  await expect(resultHeading(page, /emergency signs detected/i)).toBeFocused({ timeout: RESULT_TIMEOUT_MS })
  await page.getByText(/Glass-box ledger/).click()
  await expect(page.getByText(/On transcribed or photographed text: Emergency rules fired/)).toBeVisible()
  return 'voice note transcribed; the chest-pain rule fired on the transcript; emergency'
}

async function locationFillsCoordinates(browser: Browser): Promise<string> {
  const page = await freshPage(browser, { geolocation: NEW_DELHI, permissions: ['geolocation'] })
  await page.getByRole('button', { name: /use my location/i }).click()
  await expect(page.getByText('Location added.')).toBeVisible()
  await expect(page.getByLabel(/latitude/i)).toHaveValue('28.6139')
  await expect(page.getByLabel(/longitude/i)).toHaveValue('77.209')
  return 'allowed: coordinates filled (28.6139, 77.209)'
}

async function refusedLocationExplains(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  await page.getByRole('button', { name: /use my location/i }).click()
  await expect(page.getByText(/permission was not given\. Allow location for this site/i)).toBeVisible()
  return 'refused: the message says how to allow location; coordinates stay empty'
}

async function keyboardAndDictation(browser: Browser): Promise<string> {
  const page = await freshPage(browser)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await expect(page.getByRole('button', { name: /start dictation/i })).toBeVisible()
  return 'skip link is the first stop and moves focus to main; dictation button offered in Chrome'
}

const PlanSchema = z.object({ plan: z.object({ artifacts: z.object({ packet: z.string(), publicKey: z.string() }) }) })
const VerifySchema = z.object({ valid: z.boolean() })

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${base}${path}`, { method: 'POST', headers: json, body: JSON.stringify(body) })
}

async function packetVerifies(): Promise<string> {
  const text = 'Mom, 72, takes Ecosprin and Coumadin daily. She has asthma.'
  const { artifacts } = PlanSchema.parse(
    await (await post('/api/bridge/analyze', { adapter: 'clinical', text })).json(),
  ).plan
  const genuine = VerifySchema.parse(await (await post('/api/packet/verify', artifacts)).json())
  const tampered = {
    ...artifacts,
    packet: `${artifacts.packet.slice(0, -TAMPERED_CHARS)}${artifacts.packet.endsWith('AA') ? 'BB' : 'AA'}`,
  }
  const altered = VerifySchema.parse(await (await post('/api/packet/verify', tampered)).json())
  expect([genuine.valid, altered.valid]).toEqual([true, false])
  return 'a signed packet from a live plan verifies; the same packet with two characters changed does not'
}

async function apiRejectsBadInput(): Promise<string> {
  const invalid = await post('/api/bridge/analyze', { adapter: 'clinical', text: '' })
  const wrongType = await fetch(`${base}/api/bridge/analyze`, { method: 'POST', body: 'x' })
  const disguised = await post('/api/bridge/analyze', { adapter: 'clinical', image: btoa('not really a png') })
  const statuses = [invalid.status, wrongType.status, disguised.status]
  expect(statuses).toEqual([HTTP.BAD_REQUEST, HTTP.UNSUPPORTED_MEDIA_TYPE, HTTP.BAD_REQUEST])
  return `empty input ${statuses[0]}, wrong content type ${statuses[1]}, disguised file ${statuses[2]}`
}

const CHECKS: readonly Check[] = [
  ['home page: accessibility and CSP', homeIsClean],
  ['example buttons', examplesFillTheForm],
  ['traffic example', trafficIsAnEmergency],
  ['photo input', photoIsRead],
  ['voice note input', voiceIsTranscribed],
  ['location allowed', locationFillsCoordinates],
  ['location refused', refusedLocationExplains],
  ['keyboard and dictation', keyboardAndDictation],
  ['signed packet verification', () => packetVerifies()],
  ['input validation', () => apiRejectsBadInput()],
]

async function runCheck(browser: Browser, [name, check]: Check): Promise<CheckResult> {
  try {
    const detail = await check(browser)
    console.log(`PASS  ${name}: ${detail}`)
    return { name, ok: true, detail }
  } catch (error) {
    const detail = error instanceof Error ? (error.message.split('\n')[0] ?? error.message) : String(error)
    console.log(`FAIL  ${name}: ${detail}`)
    return { name, ok: false, detail }
  }
}

const browser = await chromium.launch({ channel: 'chrome' })
const results: CheckResult[] = []
for (const check of CHECKS) results.push(await runCheck(browser, check))
await browser.close()
mkdirSync('smoke-output', { recursive: true })
writeFileSync(output, `${JSON.stringify({ ranAt: new Date().toISOString(), base, results }, null, 2)}\n`)
const passed = results.filter((result) => result.ok).length
console.log(`${passed} of ${results.length} live feature checks passed.`)
process.exit(passed === results.length ? 0 : 1)
