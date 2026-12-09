// The home page: hero, about card, input form, how it works and the waveform strip.

import { connection } from 'next/server'

import { AboutCard } from '@/components/layout/AboutCard'
import { Hero } from '@/components/layout/Hero'
import { HowItWorks } from '@/components/layout/HowItWorks'
import { WaveformStrip } from '@/components/layout/WaveformStrip'
import { AnalysisForm } from '@/components/workbench/AnalysisForm'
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
