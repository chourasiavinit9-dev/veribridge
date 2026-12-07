// Builds the synthetic smoke-test inputs (macOS: needs installed Chrome and the system `say` and `afconvert`).
// Everything is invented; no real patient, prescriber or recording is involved.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { chromium } from '@playwright/test'

const PRESCRIPTION =
  `<body style="margin:0;padding:24px;width:552px;font:20px/1.6 monospace;background:#fff;color:#111">\n` +
  `<b style="color:#b00">SAMPLE - NOT A REAL PRESCRIPTION</b><br>Patient: Test Person, 72 years<br>` +
  `Condition: asthma<br><br>\n` +
  `1. Ecosprin 75 mg - once daily<br>2. Coumadin 5 mg - once daily<br><br>` +
  `Prescriber: Dr. Example (fictional)</body>`
/** macOS system tools, by absolute path so nothing earlier on PATH is run instead. */
const SAY = '/usr/bin/say'
const AFCONVERT = '/usr/bin/afconvert'
const SPEECH = 'This is a test recording. My father has chest pain and is sweating. He takes Coumadin.'

mkdirSync('samples', { recursive: true })
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' })
const page = await browser.newPage({ viewport: { width: 600, height: 360 } })
await page.setContent(PRESCRIPTION)
await page.screenshot({ path: 'samples/prescription.png' })
await browser.close()

const aiff = path.join(mkdtempSync(path.join(tmpdir(), 'veribridge-')), 'voice.aiff')
execFileSync(SAY, ['-o', aiff, SPEECH])
execFileSync(AFCONVERT, ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', aiff, 'samples/voice-note.wav'])
console.log('Wrote samples/prescription.png and samples/voice-note.wav')
