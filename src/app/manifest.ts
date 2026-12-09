// Web app manifest that makes the app installable.

import type { MetadataRoute } from 'next'

import { BRAND_COLORS } from '@/lib/constants'

/** Makes the app installable on phones, tablets and desktops (add to home screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VeriBridge',
    short_name: 'VeriBridge',
    description: 'Turn a messy moment into verified actions.',
    start_url: '/',
    display: 'standalone',
    background_color: BRAND_COLORS.PAPER,
    theme_color: BRAND_COLORS.LIME,
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
