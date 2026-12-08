import { connection } from 'next/server'

import { AboutCard } from '@/components/AboutCard'
import { Hero } from '@/components/Hero'
import { HowItWorks } from '@/components/HowItWorks'
import { WaveCard } from '@/components/WaveCard'
import { Workbench } from '@/components/Workbench'
import { listAdapters } from '@/lib/core/registry'

export default async function HomePage() {
  // Rendered per request so each view carries its own CSP nonce (src/proxy.ts); a static page could not.
  await connection()
  return (
    <div className="bento">
      <Hero />
      <AboutCard />
      <Workbench adapters={listAdapters()} />
      <HowItWorks />
      <WaveCard />
    </div>
  )
}
