import { useCallback, useEffect, useRef, useState } from 'react'
import { RoomSocket, type Connection } from './room'
import { seatAt, SEATS, type Action, type TableState } from './game'

/** Remembered per room, so coming back reclaims the seat you already had. */
const seatKey = (code: string) => `palm.seat.${code}`

/** Every seat took one look and said no: the table is full, and that is not an error code. */
const SEAT_FULL = '満席です'

/** The seat this device last held in the room, or the first one. */
function rememberedSeat(code: string): number {
  const stored = Number(sessionStorage.getItem(seatKey(code)))
  return Number.isInteger(stored) && stored >= 0 ? stored : 0
}

export function useRoom(code: string, token: string) {
  const [state, setState] = useState<TableState | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [error, setError] = useState<string | null>(null)
  const socket = useRef<RoomSocket | null>(null)

  useEffect(() => {
    if (code === '') return
    const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('token', token)

    // The seat to ask for next, how big the table turned out to be, and how many
    // seats have said no since one was taken: the walk starts where the player
    // last sat and goes on until every seat of this room has refused.
    const seek = { seat: rememberedSeat(code), seats: SEATS, refusals: 0 }

    const room: RoomSocket = new RoomSocket(url.toString(), {
      onState: (next) => {
        setState(next)
        setError(null)
        seek.seats = next.seats
        if (next.seat !== null) {
          seek.seat = next.seat
          seek.refusals = 0
          sessionStorage.setItem(seatKey(code), String(next.seat))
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
      onConnection: setConnection,
    })
    socket.current = room
    room.start(seek.seat)

    return () => {
      room.stop()
      socket.current = null
    }
  }, [code, token])

  const act = useCallback(
    (action: Action, amount?: number) => socket.current?.act(action, amount),
    [],
  )

  return { state, connection, error, act }
}
