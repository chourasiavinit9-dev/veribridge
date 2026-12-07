const TEXT_ARTIFACTS: ReadonlyArray<{ key: string; title: string }> = [
  { key: 'capXml', title: 'Draft CAP 1.2 alert (not sent)' },
  { key: 'open311', title: 'Draft Open311 request (not sent)' },
  { key: 'packet', title: 'Signed handoff packet' },
]

function qrSource(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function QrImage({ svg }: { svg: string }) {
  return (
    <img
      className="qr"
      src={qrSource(svg)}
      alt="Signed QR code containing the offline handoff packet"
      width={220}
      height={220}
    />
  )
}

function TextArtifact({ title, content }: { title: string; content: string }) {
  return (
    <div>
      <h4>{title}</h4>
      {/* Scrollable output must be keyboard-focusable (axe: scrollable-region-focusable). */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <pre tabIndex={0} aria-label={title}>
        {content}
      </pre>
    </div>
  )
}

export function ArtifactView({ artifacts }: { artifacts: Record<string, string> }) {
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
