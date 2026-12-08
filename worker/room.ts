import { DurableObject } from 'cloudflare:workers'
import type { Env } from './env'

/** What a client is handed the moment it joins a room. */
interface RoomState {
  room: string
}

interface ServerMessage {
  type: 'state'
  state: RoomState
}

/**
 * One object per room, and the only authority over that room's state. It holds
 * one WebSocket per player and nothing else yet: the rules go here, behind the
 * same socket.
 */
export class Room extends DurableObject<Env> {
  fetch(request: Request): Response {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 })
    }

    const pair = new WebSocketPair()
    // acceptWebSocket rather than server.accept() is what lets the object
    // hibernate between messages instead of billing for an idle room.
    this.ctx.acceptWebSocket(pair[1])

    const message: ServerMessage = {
      type: 'state',
      state: { room: this.ctx.id.name ?? '' },
    }
    pair[1].send(JSON.stringify(message))

    return new Response(null, { status: 101, webSocket: pair[0] })
  }
}
