import { useCallback, useEffect, useRef, useState } from 'react'
import { RoomSocket, type Connection } from './room'
import type { Action, TableState } from './game'

/** Remembered per room, so coming back reclaims the seat you already had. */
const seatKey = (code: string) => `palm.seat.${code}`

export function useRoom(code: string, token: string) {
  const [state, setState] = useState<TableState | null>(null)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [error, setError] = useState<string | null>(null)
  const socket = useRef<RoomSocket | null>(null)
  const seat = useRef(Number(sessionStorage.getItem(seatKey(code))) || 1)

  useEffect(() => {
    if (code === '') return
    const url = new URL(`/api/rooms/${encodeURIComponent(code)}/ws`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('token', token)
    seat.current = Number(sessionStorage.getItem(seatKey(code))) || 1

    const room: RoomSocket = new RoomSocket(url.toString(), {
      onState: (next) => {
        setState(next)
        if (next.seat !== null) sessionStorage.setItem(seatKey(code), String(next.seat))
      },
      onError: (errorCode) => {
        setError(errorCode)
        // The seat was taken between our asking and our sitting: ask for the next.
        if (errorCode === 'seat-taken' && seat.current < 9) {
          seat.current += 1
          room.join(seat.current)
        }
      },
      onConnection: setConnection,
    })
    socket.current = room
    room.start(seat.current)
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
