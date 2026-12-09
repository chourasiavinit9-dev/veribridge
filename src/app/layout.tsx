// Page shell: metadata, viewport, skip link, header, main landmark and the safety footer.

import '@/styles/tokens.css'
import '@/styles/base.css'
import '@/styles/cards.css'
import '@/styles/forms.css'
import '@/styles/plan.css'
import '@/styles/motion.css'
import '@/styles/responsive.css'

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

import { SiteHeader } from '@/components/layout/SiteHeader'
import { BRAND_COLORS, EMERGENCY_NUMBERS } from '@/lib/constants'

export const metadata: Metadata = {
  title: 'VeriBridge: messy input to verified action',
  description:
    'A Gemini-powered engine that turns unstructured medical and civic inputs into verified, auditable actions.',
  applicationName: 'VeriBridge',
  appleWebApp: { capable: true, title: 'VeriBridge', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
}

/** Zoom stays enabled (WCAG 1.4.4); viewport-fit=cover plus env() padding keeps content clear of notches. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: BRAND_COLORS.LIME,
}

const FOOTER_NOTE =
  `VeriBridge is a decision aid, not a doctor or emergency service. In danger, call ${EMERGENCY_NUMBERS.UNIFIED} ` +
  'first. Inputs are not stored.'

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <footer id="safety" className="site-footer">
          <p>{FOOTER_NOTE}</p>
        </footer>
      </body>
    </html>
  )
}
