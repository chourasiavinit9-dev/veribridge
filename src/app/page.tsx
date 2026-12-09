// The home page: hero, about card, input form, how it works and the waveform strip.

import { connection } from 'next/server'

import { AboutCard } from '@/components/AboutCard'
import { AnalysisForm } from '@/components/AnalysisForm'
import { Hero } from '@/components/Hero'
import { HowItWorks } from '@/components/HowItWorks'
import { WaveformStrip } from '@/components/WaveformStrip'
import { listAdapters } from '@/lib/core/adapterRegistry'

export default async function HomePage() {
  // Rendered per request so each view carries its own CSP nonce (src/proxy.ts); a static page could not.
  await connection()
  return (
    <div className="bento">
      <Hero />
      <AboutCard />
      <AnalysisForm adapters={listAdapters()} />
      <HowItWorks />
      <WaveformStrip />
    </div>
  )
}
