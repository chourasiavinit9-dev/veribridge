import { Workbench } from '@/components/Workbench'
import { listAdapters } from '@/lib/core/registry'

export default function HomePage() {
  return (
    <>
      <h1>Turn a messy moment into verified actions</h1>
      <p>Type, dictate, photograph or record what is happening: medical history, a road accident, a flood, extreme heat or a viral forward. Gemini structures it, rules and public data sources verify it, and you get ranked actions you can trust.</p>
      <Workbench adapters={listAdapters()} />
    </>
  )
}
