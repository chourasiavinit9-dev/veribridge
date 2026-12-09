// Shows the released outputs: the QR code and the draft or signed texts.

import type { Artifacts } from '@/lib/core/bridgeSchemas'

const TEXT_ARTIFACTS: ReadonlyArray<{ key: 'capXml' | 'open311' | 'packet'; title: string }> = [
  { key: 'capXml', title: 'Draft CAP 1.2 alert (not sent)' },
  { key: 'open311', title: 'Draft Open311 request (not sent)' },
  { key: 'packet', title: 'Signed handoff packet' },
]

const QR_SIZE_PX = 220

function qrSource(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function QrImage({ svg }: { svg: string }) {
  return (
    <img
      className="qr"
      src={qrSource(svg)}
      alt="Signed QR code containing the offline handoff packet"
      width={QR_SIZE_PX}
      height={QR_SIZE_PX}
    />
  )
}

function TextArtifact({ title, content }: { title: string; content: string }) {
  return (
    <div>
      <h4>{title}</h4>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- axe: scroll area must be focusable */}
      <pre tabIndex={0} aria-label={title}>
        {content}
      </pre>
    </div>
  )
}

export function ArtifactView({ artifacts }: { artifacts: Artifacts }) {
  const qr = artifacts.qrSvg
  const present = TEXT_ARTIFACTS.flatMap((artifact) => {
    const content = artifacts[artifact.key]
    return content ? [{ ...artifact, content }] : []
  })
  if (!qr && present.length === 0) return null
  return (
    <section aria-labelledby="artifacts-heading">
      <h3 id="artifacts-heading">Ready-to-use outputs</h3>
      {qr ? <QrImage svg={qr} /> : null}
      {present.map((artifact) => (
        <TextArtifact key={artifact.key} title={artifact.title} content={artifact.content} />
      ))}
    </section>
  )
}
