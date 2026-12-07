import type { Artifacts, Evidence } from '../../core/types'
import { isInteraction } from './evidence'
import { buildBundle } from './fhir'
import { createPacket, keyId, packetQrSvg, publicKeyB64 } from './packet'
import type { ClinicalExtract } from './schema'

/** The signed handoff: always the packet and its key, plus a QR code when the packet is small enough to scan. */
type ClinicalArtifacts = Required<Pick<Artifacts, 'packet' | 'publicKey' | 'keyId'>> & Pick<Artifacts, 'qrSvg'>

export async function handoffArtifacts(
  extract: ClinicalExtract,
  evidence: readonly Evidence[],
  now: Date,
): Promise<ClinicalArtifacts> {
  const interactions = evidence.filter(isInteraction).map((item) => item.title)
  const packet = createPacket({ bundle: buildBundle(extract), interactions }, now)
  const qr = await packetQrSvg(packet)
  return { packet, publicKey: publicKeyB64(), keyId: keyId(), ...(qr ? { qrSvg: qr } : {}) }
}
