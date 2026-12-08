// Talks to the dev server the way the app does: mint a session token (the tests'
// trick — no passkey sheet in a headless run), create a room, open a socket.
const BASE = process.env.BASE ?? 'http://localhost:5199'
const SECRET = process.env.AUTH_SECRET

const enc = new TextEncoder()
const b64url = (bytes) =>
  Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export async function signSession(userId) {
  const claims = { kind: 'session', sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }
  const payload = b64url(enc.encode(JSON.stringify(claims)))
  const key = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  return `${payload}.${b64url(new Uint8Array(signature))}`
}

export async function createRoom(token, body) {
  const response = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}

export async function tokens() {
  return { host: await signSession('e2e-host'), guest: await signSession('e2e-guest') }
}

/**
 * A room socket that keeps everything it is sent. `next` reads forward from the
 * last message it matched, like a client would, and a refusal on the way throws
 * instead of hiding behind a timeout.
 */
export function connect(code, token) {
  const socket = new WebSocket(`ws://localhost:5199/api/rooms/${code}/ws?token=${token}`)
  const log = []
  let cursor = 0
  socket.addEventListener('message', (event) => log.push(JSON.parse(event.data)))
  const opened = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })
  return {
    opened,
    log,
    send: (message) => socket.send(JSON.stringify(message)),
    close: () => socket.close(),
    state: () => [...log].reverse().find((message) => message.type === 'state')?.state,
    async next(match, timeout = 20000) {
      const started = Date.now()
      for (;;) {
        while (cursor < log.length) {
          const message = log[cursor]
          cursor += 1
          if (message.type === 'error') throw new Error(`room refused: ${message.code}`)
          if (match(message)) return message
        }
        if (Date.now() - started > timeout) throw new Error('timed out waiting for a message')
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
    },
  }
}

if (process.argv[2] === 'probe') {
  const who = await tokens()
  const created = await createRoom(who.host, { smallBlind: 25, bigBlind: 50, seats: 6 })
  console.log('POST /api/rooms ->', created.status, JSON.stringify(created.body))
  const socket = connect(created.body.code, who.host)
  await socket.opened
  const first = await socket.next((message) => message.type === 'state')
  console.log('first state ->', JSON.stringify(first))
  process.exit(0)
}
