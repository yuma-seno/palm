/**
 * The room socket (#12's contract).
 *
 * Client to server: `join`, `move`, `action`, the player's `away`, `revive` and
 * `leave`, and the dealer's `dealer` — which the board of a room with a dealer
 * sends once to deal that room's first hand, and a seat of a room with no dealer
 * sends in its place. Server to client: `state` for a player and
 * `dealer_state` for the room's creator, sent once immediately on connect and
 * again after every change, plus `move_cancelled` for the one seat whose request
 * the deal dropped, `error` and `room_closed`.
 * Because every state is a whole filtered snapshot, a dropped connection
 * recovers by reconnecting — there is no gap to replay.
 */
import type { Action, DealerState, TableState } from './game'

/**
 * What a dealer may do: deal a hand, open the street the betting closed, or close
 * the table. A dealer does not leave a seat — it never held one — so its way out
 * is the table's: closing it tells every player and ends the room.
 *
 * No room deals its own first hand, so `deal` is always somebody's: the board in a
 * room with a dealer, and any seat of a room with no dealer until that hand is out.
 * `reveal` and `close` stay the dealer's, and an open street belongs to nobody but
 * the room.
 */
export type DealerAction = 'deal' | 'reveal' | 'close'

/**
 * What a seat does with its hand at the open sequence: turn it up (`open`), or
 * give it up unseen (`muck`). The room decides whether either is this seat's —
 * the button appears on everybody's screen, and only a hand losing to one already
 * opened may be mucked.
 */
export type ShowdownAction = 'open' | 'muck'

export type ClientMessage =
  | { type: 'join'; seat: number }
  /**
   * Another seat at the same table, or `null` to take back the request already
   * waiting: the chips and the account come along.
   */
  | { type: 'move'; seat: number | null }
  | { type: 'action'; action: Action; amount?: number }
  | { type: 'away'; away: boolean }
  /**
   * Buy back in after being cleaned out: the seat takes the room's own stack
   * again and waits for the big blind, and it is refused for a seat that has not
   * been cleaned out. Giving the seat up instead is `leave`.
   */
  | { type: 'revive' }
  | { type: 'dealer'; action: DealerAction }
  /** Turn this seat's hand up, or give it up unseen: the table's open sequence. */
  | { type: 'showdown'; action: ShowdownAction }
  /** Leaving the seat for good, unlike a socket that dropped and may come back. */
  | { type: 'leave' }

export type ServerMessage =
  | { type: 'state'; state: TableState }
  | { type: 'dealer_state'; state: DealerState }
  /**
   * A request to change seats that was dropped at the deal, sent to the player
   * who asked: the seat it wanted is somebody else's now. The seat going round
   * itself is not a message the screen keeps — the next snapshot carries it.
   */
  | { type: 'move_cancelled'; from: number; to: number; code: string }
  | { type: 'room_closed' }
  | { type: 'error'; code: string }

export const encode = (message: ClientMessage): string => JSON.stringify(message)

/** Anything that is not one of the messages is not a message. */
export function decode(raw: string): ServerMessage | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const message = value as { type?: unknown; state?: unknown; code?: unknown; from?: unknown; to?: unknown }
  if (typeof message.state === 'object' && message.state !== null) {
    if (message.type === 'state') return { type: 'state', state: message.state as TableState }
    if (message.type === 'dealer_state') {
      return { type: 'dealer_state', state: message.state as DealerState }
    }
  }
  if (message.type === 'move_cancelled' && typeof message.from === 'number' && typeof message.to === 'number') {
    return {
      type: 'move_cancelled',
      from: message.from,
      to: message.to,
      code: typeof message.code === 'string' ? message.code : 'seat_taken',
    }
  }
  if (message.type === 'room_closed') return { type: 'room_closed' }
  if (message.type === 'error' && typeof message.code === 'string') {
    return { type: 'error', code: message.code }
  }
  return null
}

/** 500ms, 1s, 2s, 4s, then every 8s: long enough not to spam, short enough to feel alive. */
export const backoff = (attempt: number): number => Math.min(8000, 500 * 2 ** attempt)

export type Connection = 'connecting' | 'open' | 'lost'

export interface RoomHandlers {
  /** A player's own snapshot. A socket the room treats as the dealer gets the other one. */
  onState?: (state: TableState) => void
  /** The dealer's snapshot of the whole table: only the room's creator is sent one. */
  onDealerState?: (state: DealerState) => void
  /** The table is gone: nobody at it has a seat to come back to. */
  onClosed?: () => void
  /** A requested move was dropped at the deal: `to` is the seat it wanted. */
  onMoveCancelled?: (to: number) => void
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
   * Ask for another seat, or pass `null` to take the request back. The room
   * answers whether the move is made now or waits for the next deal, and the
   * snapshot that follows carries which — a request is the game's own state, so a
   * phone that drops has not lost it.
   */
  move(seat: number | null) {
    this.sendMessage({ type: 'move', seat })
  }

  /**
   * An action lost to a closed socket is not resent: the state that arrives on
   * reconnect says what actually happened at the table.
   */
  act(action: Action, amount?: number) {
    this.sendMessage(amount === undefined ? { type: 'action', action } : { type: 'action', action, amount })
  }

  /**
   * The dealer's moves, and the two of them a seat may ask for: the first hand of
   * a room with no dealer belongs to any seat, and the deal of the hand a showdown
   * left standing to the seat that won it. A socket the room has given neither
   * right is refused.
   */
  dealer(action: DealerAction) {
    this.sendMessage({ type: 'dealer', action })
  }

  /**
   * Open this seat's hand, or muck it. The state says whether the press is due:
   * the room refuses one before its beat and one from a hand that may not muck.
   */
  showdown(action: ShowdownAction) {
    this.sendMessage({ type: 'showdown', action })
  }

  /**
   * Step away from the table, or come back to it. The room keeps the seat: going
   * away folds this player out of the hand in progress and deals them out of the
   * next ones until they are back, so the table moves while they are gone.
   */
  away(away: boolean) {
    this.sendMessage({ type: 'away', away })
  }

  /**
   * Buy back in after being cleaned out, instead of giving the seat up with
   * `leave`. The room refills the seat and puts it back in the rotation; the
   * snapshot that follows says whether it is still waiting for the big blind.
   */
  revive() {
    this.sendMessage({ type: 'revive' })
  }

  /**
   * Give up the seat. A socket that merely closes leaves the seat behind for a
   * reconnect; this is the one that does not come back, so the room is told.
   */
  leave() {
    this.sendMessage({ type: 'leave' })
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
      if (message.type === 'state') this.handlers.onState?.(message.state)
      else if (message.type === 'dealer_state') this.handlers.onDealerState?.(message.state)
      else if (message.type === 'move_cancelled') this.handlers.onMoveCancelled?.(message.to)
      else if (message.type === 'room_closed') {
        // There is no room left to reconnect to, so the retry this socket would
        // otherwise start has nothing to reach.
        this.stopped = true
        this.handlers.onClosed?.()
      } else this.handlers.onError(message.code)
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
