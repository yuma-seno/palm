import { useCallback, useEffect, useRef, useState } from 'react'
import { RoomSocket, type Connection } from './room'
import { clampRemembered, seatAt, SEATS, type Action, type TableState } from './game'

/** Remembered per room, so coming back reclaims the seat you already had. */
const seatKey = (code: string) => `palm.seat.${code}`

/** Every seat took one look and said no: the table is full, and that is not an error code. */
const SEAT_FULL = '満席です'

/** The seat this device last held in the room, clamped to the table there is. */
function rememberedSeat(code: string, seats: number): number {
  return clampRemembered(Number(sessionStorage.getItem(seatKey(code))), seats)
}

export function useRoom(code: string, token: string | null) {
  const [state, setState] = useState<TableState | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [error, setError] = useState<string | null>(null)
  /** The table was closed: there is no seat to hold and nothing to go back to. */
  const [closed, setClosed] = useState(false)
  const socket = useRef<RoomSocket | null>(null)

  useEffect(() => {
    // No token yet is a guest who is still being signed in: nothing to connect.
    if (code === '' || token === null) return
    const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('token', token)

    // The seat to ask for next, how big the table turned out to be, and how many
    // seats have said no since one was taken. Nothing is requested until the
    // first state of a connection arrives: the room sends one the moment a
    // socket opens, it names the table this room turned out to be — a code can
    // come back after its TTL with a different seat count — and it carries this
    // device's own seat when the connection already holds one.
    const seek = { seat: 0, seats: SEATS, refusals: 0 }
    let awaitingFirstState = false

    const room: RoomSocket = new RoomSocket(url.toString(), {
      onState: (next) => {
        setState(next)
        setError(null)
        seek.seats = next.seats
        if (next.seat !== null) {
          // Seated: this connection holds a seat, whatever the walk was doing.
          seek.seat = next.seat
          seek.refusals = 0
          sessionStorage.setItem(seatKey(code), String(next.seat))
        } else if (awaitingFirstState) {
          // The one moment the remembered seat matters: this connection holds
          // no seat yet, so ask for the one this device last held, clamped to
          // this room's table, and let the walk go on from there. States that
          // arrive later with nobody seated — other players joining, acting —
          // leave the walk alone.
          awaitingFirstState = false
          seek.seat = rememberedSeat(code, next.seats)
          seek.refusals = 0
          room.join(seek.seat)
        }
      },
      onError: (errorCode) => {
        // A seat somebody else holds, or one past the end of this table, is
        // refused rather than fatal: ask for the next one round, and give up
        // only once every seat has said no.
        if (errorCode !== 'seat_taken' && errorCode !== 'seat_out_of_range') {
          return setError(errorCode)
        }
        seek.refusals += 1
        const next = seatAt(seek.seat, 1, seek.seats)
        if (next === null || seek.refusals >= seek.seats) return setError(SEAT_FULL)
        seek.seat = next
        room.join(next)
      },
      onConnection: (next) => {
        setConnection(next)
        // Every socket opens without a seat of its own, with a state on its
        // way: that state is where the seat is decided, on reconnect too.
        awaitingFirstState = next === 'open'
      },
      onClosed: () => setClosed(true),
    })
    socket.current = room
    // No seat is named here: the join waits for the first state, which is also
    // where a seat this device already holds comes back on its own.
    room.start(null)

    return () => {
      room.stop()
      socket.current = null
    }
  }, [code, token])

  const act = useCallback(
    (action: Action, amount?: number) => socket.current?.act(action, amount),
    [],
  )

  // A seat does not take the dealer's authority away: these two go up the same
  // socket as the table's actions, and the room checks the account, not the
  // screen the connection came from.
  const deal = useCallback(() => socket.current?.dealer('deal'), [])
  const reveal = useCallback(() => socket.current?.dealer('reveal'), [])

  /**
   * Give the seat up on the way out. A socket that closes keeps the seat for a
   * reconnect — that is what lets a dropped phone come back to its chips — so
   * leaving is something the room has to be told.
   */
  const leave = useCallback(() => socket.current?.leave(), [])

  /** Away is the room's state, not this screen's: it comes back in the next snapshot. */
  const setAway = useCallback((away: boolean) => socket.current?.away(away), [])

  return { state, connection, error, closed, act, setAway, leave, deal, reveal }
}
