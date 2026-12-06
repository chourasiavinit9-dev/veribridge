import type { MetadataRoute } from 'next'

/** Makes the app installable on phones, tablets and desktops (add to home screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VeriBridge',
    short_name: 'VeriBridge',
    description: 'Turn a messy moment into verified actions.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f6ee',
    theme_color: '#d4f13f',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
