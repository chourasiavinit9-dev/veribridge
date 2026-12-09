// Brand mark and in-page navigation.

import { Starburst } from './Starburst'

const LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: '#bridge', label: 'bridge' },
  { href: '#examples', label: 'examples' },
  { href: '#how', label: 'how it works' },
  { href: '#safety', label: 'safety' },
]

export function SiteHeader() {
  return (
    <header className="site-header">
      <p className="brand">
        <Starburst className="brand-mark" />
        VeriBridge
      </p>
      <nav aria-label="Page sections">
        <ul className="nav-list">
          {LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
