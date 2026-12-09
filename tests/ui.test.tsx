import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { z } from 'zod'

import { ArtifactView } from '@/components/results/ArtifactView'
import { PlanView } from '@/components/results/PlanView'
import { AnalysisForm } from '@/components/workbench/AnalysisForm'
import { EXAMPLES } from '@/components/workbench/ExampleButtons'
import { listAdapters } from '@/lib/core/adapterRegistry'
import type { Plan } from '@/lib/core/bridgeSchemas'

import { callArg, installFakeSpeechRecognition, OGG_B64, PNG_B64, speechResult } from './test-doubles'

const PLAN: Plan = {
  adapter: 'clinical',
  status: 'review',
  headline: '1 medicine interaction(s) need a professional check.',
  actions: [
    {
      id: 'a1',
      kind: 'avoid',
      label: 'Do not combine aspirin + warfarin',
      detail: 'Bleeding risk.',
      verified: true,
      evidenceIds: ['ddi-1'],
    },
  ],
  evidence: [
    {
      id: 'ddi-1',
      kind: 'interaction',
      title: 'aspirin + warfarin: major',
      detail: 'Bleeding.',
      source: 'Seed table',
      verified: true,
    },
  ],
  gates: [{ name: 'complete', probability: 0.9, confidence: 0.4 }],
  ledger: [{ index: 0, stage: 'floor', source: 'rule', ok: true, detail: 'No emergency rule fired.', hash: 'h' }],
  artifacts: { packet: 'VB1.a.b', qrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' },
  disclaimer: 'Not a doctor.',
}

afterEach(() => vi.unstubAllGlobals())

function stubFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Complete, typed stand-ins for what a browser passes to geolocation callbacks. */
const devicePosition = (latitude: number, longitude: number): GeolocationPosition => ({
  timestamp: 0,
  coords: {
    latitude,
    longitude,
    accuracy: 10,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
    toJSON: () => ({ latitude, longitude }),
  },
  toJSON: () => ({}),
})
const PERMISSION_DENIED: GeolocationPositionError = {
  code: 1,
  message: 'User denied Geolocation',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
}

const textBox = () => screen.getByLabelText(/type, paste or dictate/i)
const submitButton = () => screen.getByRole('button', { name: /bridge to verified actions/i })
const sentBody = (fetchMock: ReturnType<typeof vi.fn>) => {
  const init = callArg(fetchMock, z.object({ body: z.string() }), 0, 1)
  return z.record(z.string(), z.unknown()).parse(JSON.parse(init.body))
}
const pngFile = () =>
  new File([Uint8Array.from(atob(PNG_B64), (char) => char.charCodeAt(0))], 'prescription.png', { type: 'image/png' })

describe('AnalysisForm: form and accessibility', () => {
  it('renders the input form with no axe violations', async () => {
    const { container } = render(
      <main>
        <AnalysisForm adapters={listAdapters()} />
      </main>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })

  it('labels every control and disables submit until there is some input', () => {
    render(<AnalysisForm adapters={listAdapters()} />)
    expect(screen.getByRole('radio', { name: /medical history/i })).toBeChecked()
    expect(screen.getByLabelText('Photo')).toHaveAccessibleDescription(/jpeg, png or webp/i)
    expect(screen.getByLabelText('Voice note')).toHaveAccessibleDescription(/whatsapp voice note/i)
    expect(screen.getByRole('button', { name: /use my location/i })).toBeInTheDocument()
    expect(submitButton()).toBeDisabled()
  })

  it('posts the chosen adapter, text and valid coordinates, then moves focus to the result', async () => {
    const fetchMock = stubFetch(200, { plan: PLAN })
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.click(screen.getByRole('radio', { name: /disaster, traffic/i }))
    await user.type(textBox(), 'pothole')
    await user.type(screen.getByLabelText(/latitude/i), '28.6')
    await user.type(screen.getByLabelText(/longitude/i), '999')
    await user.click(submitButton())
    const heading = await screen.findByRole('heading', { name: /medicine interaction/i })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(sentBody(fetchMock)).toEqual({ adapter: 'civic', text: 'pothole', lat: 28.6 })
  })

  it.each([
    [429, /too many requests/i],
    [400, /check the input/i],
    [413, /under 4 mb/i],
    [500, /call 112/i],
  ])('shows an alert for status %d', async (status, message) => {
    stubFetch(status, { error: 'x' })
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.type(textBox(), 'hello')
    await user.click(submitButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('shows a safe alert when the network fails or the response is malformed', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    )
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.type(textBox(), 'hello')
    await user.click(submitButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(/call 112/i)
    stubFetch(200, { plan: { status: 'nope' } })
    await user.click(submitButton())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/call 112/i))
  })
})

describe('AnalysisForm: photo and voice-note attachments', () => {
  it('accepts a photo alone, previews it with alt text, and sends it as base64', async () => {
    const fetchMock = stubFetch(200, { plan: PLAN })
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.upload(screen.getByLabelText('Photo'), pngFile())
    expect(await screen.findByRole('img', { name: 'Attached: prescription.png' })).toBeInTheDocument()
    await user.click(submitButton())
    await screen.findByRole('heading', { name: /medicine interaction/i })
    expect(sentBody(fetchMock)).toMatchObject({ adapter: 'clinical', text: '', image: PNG_B64 })
  })

  it('accepts a voice note alone, names it on screen, and sends it as base64', async () => {
    const fetchMock = stubFetch(200, { plan: PLAN })
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    const voiceNote = new File([Buffer.from(OGG_B64, 'base64')], 'voice-note.ogg', { type: 'audio/ogg' })
    await user.upload(screen.getByLabelText('Voice note'), voiceNote)
    expect(await screen.findByText('Attached: voice-note.ogg')).toBeInTheDocument()
    await user.click(submitButton())
    await screen.findByRole('heading', { name: /medicine interaction/i })
    expect(sentBody(fetchMock)).toMatchObject({ adapter: 'clinical', text: '', audio: OGG_B64 })
  })

  it('rejects the wrong file type with an alert linked to the input, and can remove an attachment', async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.upload(screen.getByLabelText('Voice note'), new File(['x'], 'notes.txt', { type: 'text/plain' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not an audio file/i)
    expect(screen.getByLabelText('Voice note')).toHaveAttribute('aria-invalid', 'true')
    await user.upload(screen.getByLabelText('Photo'), pngFile())
    await user.click(await screen.findByRole('button', { name: /remove photo/i }))
    expect(screen.queryByRole('img', { name: /prescription/i })).not.toBeInTheDocument()
  })

  it('rejects a file over 4 MB before uploading it', async () => {
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Photo'), big)
    expect(await screen.findByRole('alert')).toHaveTextContent(/larger than 4 mb/i)
  })
})

describe('AnalysisForm: examples, device location and dictation fallback', () => {
  it('fills the form from each one-tap example', async () => {
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.click(screen.getByRole('button', { name: 'Traffic accident' }))
    expect(textBox()).toHaveValue(EXAMPLES[2]?.input.text)
    expect(screen.getByRole('radio', { name: /disaster, traffic/i })).toBeChecked()
    expect(screen.getByLabelText(/latitude/i)).toHaveValue('28.354')
    await user.click(screen.getByRole('button', { name: 'Viral news forward' }))
    expect(screen.getByLabelText(/latitude/i)).toHaveValue('')
  })

  it('fills coordinates from the device location and reports a refusal politely', async () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback, fail: PositionErrorCallback) => {
      if (getCurrentPosition.mock.calls.length === 1) ok(devicePosition(19.07601, 72.87766))
      else fail(PERMISSION_DENIED)
    })
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } })
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    expect(screen.getByLabelText(/latitude/i)).toHaveValue('19.076')
    expect(screen.getByText('Location added.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    expect(screen.getByText(/permission was not given/i)).toBeInTheDocument()
  })

  it('explains when the browser has no location support', async () => {
    // jsdom implements no Geolocation API, like some privacy-hardened browsers.
    expect('geolocation' in navigator).toBe(false)
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.click(screen.getByRole('button', { name: /use my location/i }))
    expect(screen.getByText(/location is not available in this browser/i)).toBeInTheDocument()
  })

  it('says dictation is unavailable when the browser lacks speech recognition', () => {
    render(<AnalysisForm adapters={listAdapters()} />)
    expect(screen.getByText(/live dictation is not available/i)).toBeInTheDocument()
  })
})

describe('VoiceDictation with speech recognition', () => {
  it('toggles with aria-pressed, announces listening, and appends final phrases to the text', async () => {
    const instances = installFakeSpeechRecognition()
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.selectOptions(screen.getByLabelText(/dictation language/i), 'hi-IN')
    await user.click(screen.getByRole('button', { name: /start dictation/i }))
    expect(screen.getByRole('button', { name: /stop dictation/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/listening/i)).toBeInTheDocument()
    expect(instances[0]?.lang).toBe('hi-IN')
    act(() => instances[0]?.onresult?.({ resultIndex: 0, results: [speechResult(' seene mein dard ', true)] }))
    expect(textBox()).toHaveValue('seene mein dard')
    await user.click(screen.getByRole('button', { name: /stop dictation/i }))
    expect(screen.getByRole('button', { name: /start dictation/i })).toHaveAttribute('aria-pressed', 'false')
  })

  it('adds nothing for a final result that carries no transcript', async () => {
    const instances = installFakeSpeechRecognition()
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    await user.click(screen.getByRole('button', { name: /start dictation/i }))
    act(() => instances[0]?.onresult?.({ resultIndex: 0, results: [{ length: 0, isFinal: true }] }))
    expect(textBox()).toHaveValue('')
  })
})

describe('PlanView and ArtifactView', () => {
  it('has no axe violations and shows status as text, not colour alone', async () => {
    const { container } = render(
      <main>
        <PlanView plan={PLAN} />
      </main>,
    )
    expect(screen.getByText(/needs human review/i)).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('shows actions with verification state, evidence and the ledger', () => {
    render(<PlanView plan={PLAN} />)
    expect(screen.getByText(/do not combine aspirin/i)).toBeInTheDocument()
    expect(screen.getByText(/verified by rule or source/i)).toBeInTheDocument()
    expect(screen.getByText(/glass-box ledger \(1 steps\)/i)).toBeInTheDocument()
    expect(screen.getByText(/complete p=0.90 confidence=0.40/i)).toBeInTheDocument()
  })

  it('renders the QR as an image with an accessible name and the packet as focusable text', () => {
    render(<ArtifactView artifacts={PLAN.artifacts} />)
    expect(screen.getByRole('img', { name: /signed qr code/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Signed handoff packet')).toHaveTextContent('VB1.a.b')
  })

  it('renders nothing when there are no artifacts', () => {
    const { container } = render(<ArtifactView artifacts={{}} />)
    expect(container).toBeEmptyDOMElement()
  })
})
