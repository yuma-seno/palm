import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RoomSocket, type Connection } from './room'
import type { DealerState } from './game'

/**
 * The board's connection: the whole table instead of one seat.
 *
 * `view=dealer` is what asks for it, and the room answers only the account that
 * created it — any other connection gets a player's snapshot and is treated as
 * the player it is. That is what lets one account run the table here and play
 * from a seat on another connection: the role is the connection's, the authority
 * is the account's.
 *
 * There is no seat to walk here: the room sends the table the moment the socket
 * opens and again after every change, so a reconnect returns the same snapshot and
 * the screen needs no recovery of its own. The one thing it asks for is the room's
 * first hand (issue #252) — the deal the board holds, and no other.
 */
export function useDealer(code: string, token: string | null) {
  const { t } = useTranslation()
  const [state, setState] = useState<DealerState | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [error, setError] = useState<string | null>(null)
  /** The table has been closed: the board is gone, and there is nothing to go back to. */
  const [closed, setClosed] = useState(false)
  const socket = useRef<RoomSocket | null>(null)
  // The words a snapshot is answered with are read through a ref, so a new
  // language re-renders the board without opening a second connection.
  const say = useRef(t)
  useEffect(() => {
    say.current = t
  }, [t])

  useEffect(() => {
    if (code === '' || token === null) return
    const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('token', token)
    url.searchParams.set('view', 'dealer')

    const room = new RoomSocket(url.toString(), {
      onDealerState: (next) => {
        setState(next)
        setError(null)
      },
      // A player's snapshot on this route means this token is not the creator's:
      // the room decides that by the token, and says so by what it sends.
      onState: () => setError(say.current('error.notDealer')),
      onError: (errorCode) => setError(errorCode),
      onConnection: setConnection,
      // The room is gone rather than this connection: it is the screen that
      // changes, so this is a state of its own and not a line about the socket.
      onClosed: () => setClosed(true),
    })
    socket.current = room
    // No seat is asked for: this connection is the board, and the first
    // snapshot arrives by itself.
    room.start(null)

    return () => {
      room.stop()
      socket.current = null
    }
  }, [code, token])

  /** Deal the room's first hand: the one move the board makes (issue #252). */
  const deal = useCallback(() => socket.current?.dealer('deal'), [])
  /** The dealer's way out: closing the table, since it holds no seat to leave. */
  const close = useCallback(() => socket.current?.dealer('close'), [])

  return { state, connection, error, closed, deal, close }
}
