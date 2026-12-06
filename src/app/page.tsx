import { AboutCard } from '@/components/AboutCard'
import { Hero } from '@/components/Hero'
import { HowItWorks } from '@/components/HowItWorks'
import { WaveCard } from '@/components/WaveCard'
import { Workbench } from '@/components/Workbench'
import { listAdapters } from '@/lib/core/registry'

export default function HomePage() {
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
