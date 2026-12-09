import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import manifest from '@/app/manifest'
import HomePage from '@/app/page'
import { AboutCard } from '@/components/layout/AboutCard'
import { Hero } from '@/components/layout/Hero'
import { HowItWorks } from '@/components/layout/HowItWorks'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { Starburst } from '@/components/layout/Starburst'
import { WaveformStrip } from '@/components/layout/WaveformStrip'
import { listAdapters } from '@/lib/core/adapterRegistry'

// The page waits for a request before rendering (per-request CSP nonce); a unit test has no request to wait for.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: async () => undefined,
}))

describe('home page composition', () => {
  it('has one h1 and a one-tap emergency call link for phones', () => {
    render(<Hero />)
    expect(screen.getByRole('heading', { level: 1, name: /messy moment into verified actions/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /call 112/i })).toHaveAttribute('href', 'tel:112')
  })

  it('shows live counts from the adapter registry', () => {
    render(<AboutCard domainCount={listAdapters().length} />)
    const glance = screen.getByRole('list', { name: 'At a glance' })
    expect(within(glance).getByText('domains').previousElementSibling).toHaveTextContent('2')
    expect(within(glance).getByText('per file').previousElementSibling).toHaveTextContent('4 MB')
  })

  it('shows the Sense, Verify and Act stages in that order', () => {
    render(<HowItWorks />)
    const steps = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(steps.map((step) => step.firstElementChild?.textContent)).toEqual(['Sense', 'Verify', 'Act'])
  })

  it('hides purely decorative graphics from assistive technology', () => {
    const { container } = render(
      <>
        <WaveformStrip />
        <Starburst className="x" />
      </>,
    )
    expect(container.querySelector('aside')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('polygon')?.getAttribute('points')?.split(' ')).toHaveLength(24)
    expect(container.querySelectorAll('.wave-bars span').length).toBeGreaterThan(8)
  })

  it('navigation links point at sections that exist on the page', async () => {
    const { container } = render(
      <>
        <SiteHeader />
        {await HomePage()}
      </>,
    )
    const targets = within(screen.getByRole('navigation', { name: 'Page sections' }))
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
    expect(targets).toContain('#safety')
    for (const href of targets.filter((target) => target !== '#safety'))
      expect(container.querySelector(href)).not.toBeNull()
  })

  it('has no axe violations as a whole page', async () => {
    const { container } = render(
      <>
        <SiteHeader />
        <main>{await HomePage()}</main>
      </>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })

  it('is installable: manifest has name, standalone display and an icon', () => {
    const result = manifest()
    expect(result).toMatchObject({ name: 'VeriBridge', display: 'standalone', start_url: '/' })
    expect(result.icons?.[0]?.src).toBe('/icon.svg')
  })
})
