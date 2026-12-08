/**
 * The room socket (#12's contract).
 *
 * Client to server: `join` and `action`. Server to client: `state`, sent once
 * immediately on connect and again after every change, plus `error`. Because
 * every state is a whole filtered snapshot, a dropped connection recovers by
 * reconnecting and sending `join` again — there is no gap to replay.
 */
import type { Action, TableState } from './game'

export type ClientMessage =
  | { type: 'join'; seat: number }
  | { type: 'action'; action: Action; amount?: number }

export type ServerMessage =
  | { type: 'state'; state: TableState }
  | { type: 'error'; code: string }

export const encode = (message: ClientMessage): string => JSON.stringify(message)

/** Anything that is not one of the two messages is not a message. */
export function decode(raw: string): ServerMessage | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const message = value as { type?: unknown; state?: unknown; code?: unknown }
  if (message.type === 'state' && typeof message.state === 'object' && message.state !== null) {
    return { type: 'state', state: message.state as TableState }
  }
  if (message.type === 'error' && typeof message.code === 'string') {
    return { type: 'error', code: message.code }
  }
  return null
}

/** 500ms, 1s, 2s, 4s, then every 8s: long enough not to spam, short enough to feel alive. */
export const backoff = (attempt: number): number => Math.min(8000, 500 * 2 ** attempt)

export type Connection = 'connecting' | 'open' | 'lost'

export interface RoomHandlers {
  onState: (state: TableState) => void
  onError: (code: string) => void
  onConnection: (connection: Connection) => void
}

export class RoomSocket {
  private socket: WebSocket | null = null
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private seat: number | null = null
  private stopped = false
  private readonly url: string
  private readonly handlers: RoomHandlers

  constructor(url: string, handlers: RoomHandlers) {
    this.url = url
    this.handlers = handlers
  }

  start(seat: number | null) {
    this.seat = seat
    this.handlers.onConnection('connecting')
    this.open()
  }

  join(seat: number) {
    this.seat = seat
    this.sendMessage({ type: 'join', seat })
  }

  /**
   * An action lost to a closed socket is not resent: the state that arrives on
   * reconnect says what actually happened at the table.
   */
  act(action: Action, amount?: number) {
    this.sendMessage(amount === undefined ? { type: 'action', action } : { type: 'action', action, amount })
  }

  stop() {
    this.stopped = true
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.socket?.close(1000)
    this.socket = null
  }

  private sendMessage(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(encode(message))
  }

  private open() {
    const socket = new WebSocket(this.url)
    this.socket = socket

    socket.addEventListener('open', () => {
      this.attempt = 0
      this.handlers.onConnection('open')
      if (this.seat !== null) this.sendMessage({ type: 'join', seat: this.seat })
    })
    socket.addEventListener('message', (event) => {
      const message = decode(String(event.data))
      if (message === null) return
      if (message.type === 'state') this.handlers.onState(message.state)
      else this.handlers.onError(message.code)
    })
    socket.addEventListener('close', () => {
      if (this.stopped) return
      this.handlers.onConnection('lost')
      this.timer = setTimeout(() => this.open(), backoff(this.attempt))
      this.attempt += 1
    })
    // A failed handshake also fires 'error'; 'close' follows it and owns the retry.
    socket.addEventListener('error', () => undefined)
  }
}
