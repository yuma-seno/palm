import { useCallback, useEffect, useState } from 'react'
import { continueWithPasskey, createRoom, type Room } from './api'
import { markRoomVisited } from './install'
import { go, path, useRoute } from './router'
import { loadSession, saveSession, type Session } from './session'
import { useRoom } from './useRoom'
import { Home } from './screens/Home'
import { JoinScan } from './screens/JoinScan'
import { RoomCreate } from './screens/RoomCreate'
import { SeatWait } from './screens/SeatWait'
import { Showdown } from './screens/Showdown'
import { Table } from './screens/Table'
import { y } from './ui/design'
import { Felt } from './ui/Felt'
import { LiveEdge } from './ui/LiveEdge'
import type { Action } from './game'

const HINT_KEY = 'palm.hint'

export default function App() {
  const route = useRoute()
  const [session, setSession] = useState<Session | null>(loadSession)

  if (route.name === 'create') {
    return session ? <CreateRoute session={session} /> : <HomeRoute session={null} onSession={setSession} />
  }
  if (route.name === 'scan') {
    return session ? (
      <JoinScan onJoin={(code) => go(path.room(code))} onClose={() => go(path.home)} />
    ) : (
      <HomeRoute session={null} onSession={setSession} />
    )
  }
  if (route.name === 'room') {
    return session ? (
      <RoomRoute code={route.code} session={session} onLeave={() => go(path.home)} />
    ) : (
      <HomeRoute session={null} onSession={setSession} />
    )
  }
  return <HomeRoute session={session} onSession={setSession} />
}

function HomeRoute({
  session,
  onSession,
}: {
  session: Session | null
  onSession: (session: Session) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      const next = await continueWithPasskey()
      saveSession(next)
      onSession(next)
    } catch {
      setError('パスキーを使えませんでした。もう一度お試しください')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Home
      displayName={session?.user.displayName ?? null}
      busy={busy}
      error={error}
      onContinue={signIn}
      onCreate={() => go(path.create)}
      onScan={() => go(path.scan)}
    />
  )
}

/** 02, and the hand-off to the table the moment the room starts. */
function CreateRoute({ session }: { session: Session }) {
  const [room, setRoom] = useState<Room | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { state } = useRoom(room?.code ?? '', session.token)

  useEffect(() => {
    createRoom({ smallBlind: 25, bigBlind: 50, seats: 6 }, session.token)
      .then(setRoom)
      .catch(() => setError('ルームを作れませんでした'))
  }, [session.token])

  useEffect(() => {
    if (room !== null && state !== null && state.phase !== 'waiting') go(path.room(room.code))
  }, [room, state])

  // The room deals itself once the table is full, so the pill takes the host to
  // their seat rather than asking the server for a hand nobody else can see.
  const start = () => {
    if (room !== null) go(path.room(room.code))
  }

  const ready = room !== null && state?.seat != null

  return <RoomCreate room={room} ready={ready} error={error} onStart={start} />
}

function RoomRoute({
  code,
  session,
  onLeave,
}: {
  code: string
  session: Session
  onLeave: () => void
}) {
  const { state, connection, error, act } = useRoom(code, session.token)
  const [hintSeen, setHintSeen] = useState(() => localStorage.getItem(HINT_KEY) === 'seen')

  // Every way into a room ends here, which is where the install offer learns
  // that this player has played (it waits for that before it appears).
  useEffect(() => markRoomVisited(), [])

  const hintDone = useCallback(() => {
    localStorage.setItem(HINT_KEY, 'seen')
    setHintSeen(true)
  }, [])

  if (state === null || state.seat === null) {
    return (
      <div className="screen">
        <Felt />
        <LiveEdge on={false} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '50%',
            textAlign: 'center',
            fontSize: 13,
            color: 'var(--ivory-50)',
          }}
        >
          {connection === 'lost' ? 'つながりを待っています' : '着席しています…'}
          {error !== null && connection !== 'lost' ? `（${error}）` : ''}
        </div>
        {/* A full room and a lost connection both end here, and neither is a
            place to be stuck: the way out is the same one screen 04 offers. */}
        <button
          type="button"
          onClick={onLeave}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: y(780),
            textAlign: 'center',
            fontSize: 13,
            letterSpacing: '0.04em',
            color: 'var(--ivory-50)',
          }}
        >
          ルームを出る
        </button>
      </div>
    )
  }

  if (state.phase === 'waiting') return <SeatWait seat={state.seat} onLeave={onLeave} />
  if (state.phase === 'showdown') return <Showdown state={state} />

  const send = (action: Action, amount?: number) => act(action, amount)

  return (
    <Table
      state={state}
      showHint={!hintSeen && state.isTurn}
      onAction={send}
      onHintDone={hintDone}
    />
  )
}
