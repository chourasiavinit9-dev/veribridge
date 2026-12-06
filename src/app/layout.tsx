import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'VeriBridge: messy input to verified action',
  description: 'A Gemini-powered engine that turns unstructured medical and civic inputs into verified, auditable actions.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <header className="site-header">
          <p className="brand">VeriBridge</p>
        </header>
        <main id="main-content" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <p>VeriBridge is a decision aid, not a doctor or emergency service. In danger, call 112 first. Inputs are not stored.</p>
        </footer>
      </body>
    </html>
  )
}
