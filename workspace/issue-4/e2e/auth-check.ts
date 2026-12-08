/**
 * Drives the auth API through a running `npm run dev`: registers a passkey,
 * takes the token, and opens a room socket with and without it.
 */
import { createPasskey } from '/home/runner/work/palm/palm/test/authenticator.ts'

const base = 'http://localhost:5173'
const origin = base

async function post(path, body) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  return { status: response.status, body: await response.json() }
}

const options = await post('/api/auth/register/options', { displayName: 'E2E' })
console.log('options', options.status)

const { passkey, response } = await createPasskey(options.body.options, origin)
console.log('credential', passkey.credentialId)

const registered = await post('/api/auth/register/verify', {
  response,
  challengeToken: options.body.challengeToken,
})
console.log('register', registered.status, JSON.stringify(registered.body.user))
if (registered.status !== 200) process.exit(1)

const opened = await new Promise((resolve) => {
  const socket = new WebSocket(`${base.replace('http', 'ws')}/api/rooms/demo/ws?token=${registered.body.token}`)
  socket.addEventListener('message', (event) => resolve({ ok: true, message: event.data }))
  socket.addEventListener('error', () => resolve({ ok: false }))
})

const refused = await new Promise((resolve) => {
  const socket = new WebSocket(`${base.replace('http', 'ws')}/api/rooms/demo/ws`)
  socket.addEventListener('open', () => resolve({ opened: true }))
  socket.addEventListener('error', () => resolve({ opened: false }))
})

console.log('with token', JSON.stringify(opened))
console.log('without token', JSON.stringify(refused))
