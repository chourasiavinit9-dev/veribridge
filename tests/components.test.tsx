import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ArtifactView } from '@/components/results/ArtifactView'
import { PlanView } from '@/components/results/PlanView'
import { AnalysisForm } from '@/components/workbench/AnalysisForm'
import { AttachmentField } from '@/components/workbench/AttachmentField'
import { VoiceDictation } from '@/components/workbench/VoiceDictation'
import { listAdapters } from '@/lib/core/adapterRegistry'
import type { Plan } from '@/lib/core/bridgeSchemas'

import { installFakeSpeechRecognition, OGG_B64, speechResult } from './test-doubles'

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
    const evidence: Plan['evidence'] = [
      {
        id: 'aqi',
        kind: 'air-quality',
        title: 'Air quality unavailable',
        detail: 'Lookup failed.',
        source: 'Open-Meteo',
        verified: false,
      },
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

describe('AnalysisForm defaults and dictation', () => {
  it('falls back to the clinical adapter when no adapter list is given', () => {
    render(<AnalysisForm adapters={[]} />)
    expect(screen.getByLabelText(/type, paste or dictate/i)).not.toHaveAttribute('placeholder')
  })

  it('appends a dictated phrase after typed text with a space and ignores interim results', async () => {
    const instances = installFakeSpeechRecognition()
    const user = userEvent.setup()
    render(<AnalysisForm adapters={listAdapters()} />)
    const box = screen.getByLabelText(/type, paste or dictate/i)
    await user.type(box, 'papa 68')
    await user.click(screen.getByRole('button', { name: /start dictation/i }))
    const results = [speechResult('ignored', false), speechResult('chest pain', true)]
    act(() => instances[0]?.onresult?.({ resultIndex: 0, results }))
    expect(box).toHaveValue('papa 68 chest pain')
  })

  it('does nothing when speech recognition disappears after the page loaded', async () => {
    installFakeSpeechRecognition()
    render(<AnalysisForm adapters={listAdapters()} />)
    vi.unstubAllGlobals()
    await userEvent.setup().click(screen.getByRole('button', { name: /start dictation/i }))
    expect(screen.getByRole('button', { name: /start dictation/i })).toHaveAttribute('aria-pressed', 'false')
  })
})
