import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ArtifactView } from '@/components/ArtifactView'
import { AttachmentField } from '@/components/AttachmentField'
import { PlanView } from '@/components/PlanView'
import { VoiceDictation } from '@/components/VoiceDictation'
import { Workbench } from '@/components/Workbench'
import { listAdapters } from '@/lib/core/registry'
import type { Plan } from '@/lib/core/types'

import { OGG_B64 } from './helpers'

const DEGRADED: Plan = {
  adapter: 'clinical',
  status: 'degraded',
  headline: 'The AI service is unavailable. Showing safety rules only.',
  actions: [
    {
      id: 'safety-net',
      kind: 'call',
      label: 'If anyone is in danger, call 112',
      detail: 'Fixed safety net.',
      verified: false,
      evidenceIds: [],
    },
  ],
  evidence: [],
  gates: [],
  ledger: [{ index: 0, stage: 'extract', source: 'ai', ok: false, detail: 'Extraction failed.', hash: 'h' }],
  artifacts: {},
  disclaimer: 'Not a doctor.',
}

afterEach(() => vi.unstubAllGlobals())

describe('PlanView for an honest degraded result', () => {
  it('marks unverified actions and flagged ledger steps, and hides empty evidence, gate and artifact sections', () => {
    render(<PlanView plan={DEGRADED} />)
    expect(screen.getByText('⚠️ AI unavailable: safety rules only')).toBeInTheDocument()
    expect(screen.getByText('(not verified)')).toBeInTheDocument()
    expect(screen.getByText(/Flag · extract · ai: Extraction failed\./)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Evidence' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Gates:/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ready-to-use outputs' })).not.toBeInTheDocument()
  })

  it('labels unverified evidence as unverified', () => {
    const evidence = [
      { id: 'aqi', title: 'Air quality unavailable', detail: 'Lookup failed.', source: 'Open-Meteo', verified: false },
    ]
    render(<PlanView plan={{ ...DEGRADED, status: 'act', evidence }} />)
    expect(screen.getByText(/Source: Open-Meteo \(unverified\)/)).toBeInTheDocument()
  })
})

describe('ArtifactView without a QR code', () => {
  it('shows a CAP draft as focusable text and no image', () => {
    render(<ArtifactView artifacts={{ capXml: '<alert/>' }} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('<alert/>')).toHaveAttribute('tabindex', '0')
  })
})

describe('AttachmentField for a voice note', () => {
  it('shows the file name instead of an image and offers to remove the voice note', async () => {
    const onChange = vi.fn()
    const value = { name: 'note.ogg', data: OGG_B64, dataUrl: `data:audio/ogg;base64,${OGG_B64}` }
    render(
      <AttachmentField
        kind="audio"
        label="Voice note"
        help="OGG up to 4 MB"
        accept="audio/ogg"
        value={value}
        onChange={onChange}
      />,
    )
    expect(screen.getByText('Attached: note.ogg')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove voice note' }))
    expect(onChange).toHaveBeenCalledWith(undefined)
  })
})

describe('VoiceDictation on the server', () => {
  it('renders the text alternative, so the first paint never shows a dictation button the browser may lack', () => {
    expect(renderToString(<VoiceDictation onTranscript={() => undefined} />)).toContain(
      'Live dictation is not available in this browser.',
    )
  })
})

describe('Workbench defaults and dictation', () => {
  it('falls back to the clinical adapter when no adapter list is given', () => {
    render(<Workbench adapters={[]} />)
    expect(screen.getByLabelText(/type, paste or dictate/i)).not.toHaveAttribute('placeholder')
  })

  it('appends a dictated phrase after typed text with a space and ignores interim results', async () => {
    const instances: Array<{ onresult: ((event: unknown) => void) | null }> = []
    class FakeRecognition {
      lang = ''
      interimResults = true
      continuous = false
      onresult: ((event: unknown) => void) | null = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      start = vi.fn()
      stop = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    const user = userEvent.setup()
    render(<Workbench adapters={listAdapters()} />)
    const box = screen.getByLabelText(/type, paste or dictate/i)
    await user.type(box, 'papa 68')
    await user.click(screen.getByRole('button', { name: /start dictation/i }))
    const interim = Object.assign([{ transcript: 'ignored' }], { isFinal: false })
    const final = Object.assign([{ transcript: 'chest pain' }], { isFinal: true })
    act(() => instances[0]?.onresult?.({ resultIndex: 0, results: [interim, final] }))
    expect(box).toHaveValue('papa 68 chest pain')
  })

  it('does nothing when speech recognition disappears after the page loaded', async () => {
    class FakeRecognition {
      start = vi.fn()
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    render(<Workbench adapters={listAdapters()} />)
    vi.unstubAllGlobals()
    await userEvent.setup().click(screen.getByRole('button', { name: /start dictation/i }))
    expect(screen.getByRole('button', { name: /start dictation/i })).toHaveAttribute('aria-pressed', 'false')
  })
})
