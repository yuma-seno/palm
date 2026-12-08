import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'

/**
 * A passkey that lives in the test: it builds the attestation object and signs
 * the assertions a phone's authenticator would, so registration and sign-in are
 * exercised through the real `@simplewebauthn/server` verification rather than a
 * mock of it. Only the browser plumbing is missing.
 */

const encoder = new TextEncoder()

export interface Passkey {
  /** base64url, as the server stores it. */
  credentialId: string
  privateKey: CryptoKey
  signCount: number
}

export async function createPasskey(
  options: PublicKeyCredentialCreationOptionsJSON,
  origin: string,
): Promise<{ passkey: Passkey; response: RegistrationResponseJSON }> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const credentialId = crypto.getRandomValues(new Uint8Array(16))
  const publicKey = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey

  const clientDataJSON = JSON.stringify({
    type: 'webauthn.create',
    challenge: options.challenge,
    origin,
    crossOrigin: false,
  })

  const authData = concat(
    await sha256(encoder.encode(options.rp.id)),
    // user present, user verified, attested credential data included
    Uint8Array.of(0x45),
    Uint8Array.of(0, 0, 0, 0), // signature counter
    new Uint8Array(16), // AAGUID
    Uint8Array.of(credentialId.length >> 8, credentialId.length & 0xff),
    credentialId,
    coseEc2PublicKey(base64urlToBytes(publicKey.x ?? ''), base64urlToBytes(publicKey.y ?? '')),
  )

  const attestationObject = cborMap([
    cborText('fmt'),
    cborText('none'),
    cborText('attStmt'),
    cborMap([]),
    cborText('authData'),
    cborBytes(authData),
  ])

  return {
    passkey: { credentialId: bytesToBase64url(credentialId), privateKey: keyPair.privateKey, signCount: 0 },
    response: {
      id: bytesToBase64url(credentialId),
      rawId: bytesToBase64url(credentialId),
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: bytesToBase64url(encoder.encode(clientDataJSON)),
        attestationObject: bytesToBase64url(attestationObject),
        transports: ['internal'],
      },
    },
  }
}

export async function assertPasskey(
  options: PublicKeyCredentialRequestOptionsJSON,
  origin: string,
  passkey: Passkey,
  userId: string,
): Promise<AuthenticationResponseJSON> {
  const clientDataJSON = JSON.stringify({
    type: 'webauthn.get',
    challenge: options.challenge,
    origin,
    crossOrigin: false,
  })

  passkey.signCount += 1
  const authData = concat(
    await sha256(encoder.encode(options.rpId ?? '')),
    Uint8Array.of(0x05), // user present, user verified
    unsigned32(passkey.signCount),
  )

  // WebAuthn signs authenticatorData || SHA-256(clientDataJSON).
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    passkey.privateKey,
    concat(authData, await sha256(encoder.encode(clientDataJSON))),
  )

  return {
    id: passkey.credentialId,
    rawId: passkey.credentialId,
    type: 'public-key',
    clientExtensionResults: {},
    response: {
      clientDataJSON: bytesToBase64url(encoder.encode(clientDataJSON)),
      authenticatorData: bytesToBase64url(authData),
      signature: bytesToBase64url(derSignature(new Uint8Array(signature))),
      userHandle: bytesToBase64url(encoder.encode(userId)),
    },
  }
}

/**
 * WebAuthn carries an ECDSA signature as ASN.1 DER, while WebCrypto hands back
 * the raw r||s pair, so the test encodes it the way a real authenticator would.
 */
function derSignature(raw: Uint8Array): Uint8Array {
  const r = derInteger(raw.slice(0, 32))
  const s = derInteger(raw.slice(32))
  return concat(Uint8Array.of(0x30, r.length + s.length), r, s)
}

function derInteger(value: Uint8Array): Uint8Array {
  let start = 0
  while (start < value.length - 1 && value[start] === 0) start++
  const trimmed = value.slice(start)
  const body = trimmed[0] & 0x80 ? concat(Uint8Array.of(0), trimmed) : trimmed
  return concat(Uint8Array.of(0x02, body.length), body)
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data))
}

function unsigned32(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  )
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** CBOR, hand-rolled: an attestation object and a COSE key need six primitives. */
function cborHead(major: number, value: number): Uint8Array {
  if (value < 24) return Uint8Array.of((major << 5) | value)
  if (value < 0x100) return Uint8Array.of((major << 5) | 24, value)
  if (value < 0x10000) return Uint8Array.of((major << 5) | 25, value >> 8, value & 0xff)
  return Uint8Array.of(
    (major << 5) | 26,
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  )
}

function cborUint(value: number): Uint8Array {
  return cborHead(0, value)
}

function cborNegative(value: number): Uint8Array {
  return cborHead(1, -1 - value)
}

function cborBytes(bytes: Uint8Array): Uint8Array {
  return concat(cborHead(2, bytes.length), bytes)
}

function cborText(text: string): Uint8Array {
  const bytes = encoder.encode(text)
  return concat(cborHead(3, bytes.length), bytes)
}

/** Entries come in key/value pairs. */
function cborMap(entries: Uint8Array[]): Uint8Array {
  return concat(cborHead(5, entries.length / 2), ...entries)
}

function coseEc2PublicKey(x: Uint8Array, y: Uint8Array): Uint8Array {
  return cborMap([
    cborUint(1),
    cborUint(2), // kty: EC2
    cborUint(3),
    cborNegative(-7), // alg: ES256
    cborNegative(-1),
    cborUint(1), // crv: P-256
    cborNegative(-2),
    cborBytes(x),
    cborNegative(-3),
    cborBytes(y),
  ])
}

export function bytesToBase64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64urlToBytes(value: string): Uint8Array {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}
