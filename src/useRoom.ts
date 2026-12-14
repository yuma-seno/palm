import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RoomSocket, type Connection, type ShowdownAction } from './room'
import { clampRemembered, SEATS, type Action, type TableState } from './game'

/** Remembered per room, so the seat chooser opens on the seat you had. */
const seatKey = (code: string) => `palm.seat.${code}`

/** The seat this device last held in the room, clamped to the table there is. */
export function rememberedSeat(code: string, seats: number): number {
  return clampRemembered(Number(sessionStorage.getItem(seatKey(code))), seats)
}

/** How long a line about a dropped move stays up, in ms. */
const NOTICE_MS = 4000

export function useRoom(code: string, token: string | null) {
  const { t } = useTranslation()
  const [state, setState] = useState<TableState | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [error, setError] = useState<string | null>(null)
  /** The table was closed: there is no seat to hold and nothing to go back to. */
  const [closed, setClosed] = useState(false)
  /**
   * A line about the table rather than a snapshot of it: the move this seat asked
   * for was dropped at the deal. It is read once and taken down again, because
   * nothing in the next snapshot is about it.
   */
  const [notice, setNotice] = useState<string | null>(null)
  const socket = useRef<RoomSocket | null>(null)
  // The socket's own answers are written once per connection, so the words they
  // carry are read through a ref: a new language re-renders the screen, and does
  // not open a second connection to say the same thing.
  const say = useRef(t)
  useEffect(() => {
    say.current = t
  }, [t])

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    // No token yet is a guest who is still being signed in: nothing to connect.
    if (code === '' || token === null) return
    const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('token', token)

    const room: RoomSocket = new RoomSocket(url.toString(), {
      onState: (next) => {
        setState(next)
        setError(null)
        // A connection that already holds a seat keeps it across a reconnect,
        // and the seat is remembered for the chooser that follows a lost one.
        if (next.seat !== null) sessionStorage.setItem(seatKey(code), String(next.seat))
      },
      onError: (errorCode) => {
        // A seat somebody else took while the chooser was open is not fatal:
        // the next state names the seats that are held, and the ring redraws.
        setError(
          errorCode === 'seat_taken' || errorCode === 'seat_out_of_range'
            ? say.current('error.seatTaken')
            : errorCode,
        )
      },
      onConnection: (next) => setConnection(next),
      onClosed: () => setClosed(true),
      // The seat it asked for is somebody else's now, and the snapshot that
      // follows says where the seat still is: the number in the line is the one
      // the request wanted, not the one this player is sitting in.
      onMoveCancelled: (to) => setNotice(say.current('room.seatGone', { seat: to + 1 })),
    })
    socket.current = room
    // Nothing is joined here: the screen asks for a seat by name, and the room
    // is the one that says whether it is still free.
    room.start(null)

    return () => {
      room.stop()
      socket.current = null
    }
  }, [code, token])

  /** Take a seat by name. The room answers with the state, or with a taken seat. */
  const join = useCallback((seat: number) => socket.current?.join(seat), [])

  const act = useCallback(
    (action: Action, amount?: number) => socket.current?.act(action, amount),
    [],
  )

  /**
   * The open sequence's two presses, sent over the same socket as the table's own
   * actions: the room decides from the seat and the hand, never from the screen.
   */
  const showdown = useCallback(
    (action: ShowdownAction) => socket.current?.showdown(action),
    [],
  )

  // A seat does not take the dealer's authority away: these go up the same
  // socket as the table's actions, and the room checks the account, not the
  // screen the connection came from. `close` is the one a seat may also send,
  // and only while the room is waiting for people: a waiting screen with no
  // board on it has nobody else to ask.
  const deal = useCallback(() => socket.current?.dealer('deal'), [])
  const reveal = useCallback(() => socket.current?.dealer('reveal'), [])
  const close = useCallback(() => socket.current?.dealer('close'), [])

  /**
   * Give the seat up on the way out. A socket that closes keeps the seat for a
   * reconnect — that is what lets a dropped phone come back to its chips — so
   * leaving is something the room has to be told.
   */
  const leave = useCallback(() => socket.current?.leave(), [])

  /** Away is the room's state, not this screen's: it comes back in the next snapshot. */
  const setAway = useCallback((away: boolean) => socket.current?.away(away), [])

  /**
   * Buy back in after being cleaned out. What the seat holds after it is the
   * room's answer, not this screen's: the next snapshot says whether the stack is
   * back and the big blind is still to come.
   */
  const revive = useCallback(() => socket.current?.revive(), [])

  /**
   * Ask for another seat, or `null` to take the request back. A hand in progress
   * makes the room hold it for the deal.
   */
  const move = useCallback((seat: number | null) => socket.current?.move(seat), [])

  return {
    state,
    connection,
    error,
    closed,
    join,
    act,
    setAway,
    revive,
    move,
    notice,
    leave,
    deal,
    reveal,
    close,
    showdown,
  }
}

/** The widest table a room may be made with, which the chooser also assumes. */
export { SEATS }
