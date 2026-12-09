// Creates and verifies the signed handoff packet, and its QR code.

import 'server-only'

import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  sign,
  verify,
} from 'node:crypto'

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import QRCode from 'qrcode'
import { z } from 'zod'

import { ID_HEX_CHARS, LIMITS } from '@/lib/constants'

const PREFIX = 'VB1'

interface SigningKeys {
  privateKey: KeyObject
  publicKey: KeyObject
  ephemeral: boolean
}

let cachedKeys: SigningKeys | undefined

/**
 * ECDSA P-256 keys. Production supplies PACKET_SIGNING_KEY_B64 (base64 PKCS#8 DER); otherwise an ephemeral key is
 * generated per process, which still gives tamper-evidence within a session. A signature proves integrity, not
 * identity.
 */
export function signingKeys(): SigningKeys {
  if (cachedKeys) return cachedKeys
  const configured = process.env.PACKET_SIGNING_KEY_B64?.trim()
  if (configured) {
    const privateKey = createPrivateKey({ key: Buffer.from(configured, 'base64'), format: 'der', type: 'pkcs8' })
    cachedKeys = { privateKey, publicKey: createPublicKey(privateKey), ephemeral: false }
  } else {
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    cachedKeys = { ...pair, ephemeral: true }
  }
  return cachedKeys
}

export function publicKeyB64(key: KeyObject = signingKeys().publicKey): string {
  return key.export({ format: 'der', type: 'spki' }).toString('base64')
}

export function keyId(key: KeyObject = signingKeys().publicKey): string {
  return createHash('sha256').update(publicKeyB64(key)).digest('hex').slice(0, ID_HEX_CHARS.PACKET_KEY)
}

const PayloadSchema = z.object({ v: z.literal(1), iat: z.string(), kid: z.string(), data: z.unknown() })
type PacketPayload = z.infer<typeof PayloadSchema>

/**
 * Compact signed packet: `VB1.<deflated JSON, base64url>.<ECDSA signature, base64url>`. Works offline once printed as a
 * QR.
 */
export function createPacket(contents: unknown, issuedAt: Date): string {
  const { privateKey, publicKey } = signingKeys()
  const payload: PacketPayload = { v: 1, iat: issuedAt.toISOString(), kid: keyId(publicKey), data: contents }
  const body = Buffer.from(deflateSync(strToU8(JSON.stringify(payload)))).toString('base64url')
  const signature = sign('sha256', Buffer.from(`${PREFIX}.${body}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url')
  return `${PREFIX}.${body}.${signature}`
}

/**
 * Returns the payload only if the signature checks out against the given public key; any tampering yields undefined.
 */
export function verifyPacket(packet: string, publicKeyDerB64: string): PacketPayload | undefined {
  const [prefix, body, signature, extra] = packet.split('.')
  if (prefix !== PREFIX || !body || !signature || extra !== undefined) return undefined
  try {
    const key = createPublicKey({ key: Buffer.from(publicKeyDerB64, 'base64'), format: 'der', type: 'spki' })
    const valid = verify(
      'sha256',
      Buffer.from(`${PREFIX}.${body}`),
      { key, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    )
    if (!valid) return undefined
    const parsed = PayloadSchema.safeParse(JSON.parse(strFromU8(inflateSync(Buffer.from(body, 'base64url')))))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/** SVG QR code, or undefined when the packet is too large to scan reliably. */
export async function packetQrSvg(packet: string): Promise<string | undefined> {
  if (Buffer.byteLength(packet) > LIMITS.QR_MAX_BYTES) return undefined
  return QRCode.toString(packet, { type: 'svg', errorCorrectionLevel: 'L', margin: 2 })
}
