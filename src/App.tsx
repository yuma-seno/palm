import { useCallback, useEffect, useState } from 'react'
import { createRoom, type Room } from './api'
import { afterGamePending, clearAfterGame, markAfterGame } from './afterGame'
import { go, useRoute } from './router'
import { path } from './routes'
import { loadSession, type Session } from './session'
import { useSignIn } from './useSignIn'
import { useRoom } from './useRoom'
import { AfterGame } from './screens/AfterGame'
import { Home } from './screens/Home'
import { JoinScan } from './screens/JoinScan'
import { Me } from './screens/Me'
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
    return session ? <CreateRoute session={session} /> : <TopRoute onSession={setSession} />
  }
  if (route.name === 'scan') {
    return session ? (
      <JoinScan onJoin={(code) => go(path.room(code))} onClose={() => go(path.home)} />
    ) : (
      <TopRoute onSession={setSession} />
    )
  }
  if (route.name === 'room') {
    return session ? (
      <RoomRoute code={route.code} session={session} />
    ) : (
      <TopRoute onSession={setSession} />
    )
  }
  return session ? <MeRoute /> : <TopRoute onSession={setSession} />
}

/**
 * `/` and `/me` are two names for the same question — whether this device holds
 * a passkey — so the screen is chosen by the answer, not by which of the two was
 * opened. A signed-in player on `/` gets the signed-in top rather than a
 * redirect: `go()` pushes a history entry, and a back button that bounces
 * between the two is worse than one pair of URLs with one screen.
 */
function MeRoute() {
  return <Me onCreate={() => go(path.create)} onJoin={() => go(path.scan)} />
}

/** The top for a device with no passkey, and the offer a finished hand leaves. */
function TopRoute({ onSession }: { onSession: (session: Session) => void }) {
  const { busy, error, signIn } = useSignIn(onSession)
  const [invited, setInvited] = useState(afterGamePending)

  if (invited) {
    return (
      <AfterGame
        busy={busy}
        error={error}
        onContinue={() => {
          // Answered either way: a refused passkey leaves the screen up, and a
          // reload should not put the same question again.
          clearAfterGame()
          void signIn()
        }}
        onLater={() => {
          clearAfterGame()
          setInvited(false)
        }}
      />
    )
  }

  return <Home busy={busy} error={error} onContinue={signIn} onJoin={() => go(path.scan)} />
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

function RoomRoute({ code, session }: { code: string; session: Session }) {
  const { state, connection, error, act } = useRoom(code, session.token)
  const [hintSeen, setHintSeen] = useState(() => localStorage.getItem(HINT_KEY) === 'seen')

  const hintDone = useCallback(() => {
    localStorage.setItem(HINT_KEY, 'seen')
    setHintSeen(true)
  }, [])

  // Walking out of a room that dealt is what the top's account offer is for;
  // walking out of one that never did is the same as closing the app, and leaves
  // no invitation behind.
  const leave = () => {
    if (state !== null && state.phase !== 'waiting') markAfterGame()
    go(path.home)
  }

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
          onClick={leave}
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

  if (state.phase === 'waiting') return <SeatWait seat={state.seat} onLeave={leave} />
  if (state.phase === 'showdown') return <Showdown state={state} onLeave={leave} />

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
