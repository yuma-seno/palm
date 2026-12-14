import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createRoom, fetchStats, ApiError } from './api'
import { afterGamePending, clearAfterGame, markAfterGame } from './afterGame'
import { usePlayerToken } from './player'
import { go, useRoomBackGuard, useRoute } from './router'
import { afterCreate, path } from './routes'
import { clearSession, loadSession, type Session } from './session'
import { useSignIn } from './useSignIn'
import { useDealer } from './useDealer'
import { rememberedSeat, useRoom } from './useRoom'
import type { PlayerStats } from '../game/stats'
import { AfterGame } from './screens/AfterGame'
import { Create } from './screens/Create'
import { Dealer, DealerClosed } from './screens/Dealer'
import { Home } from './screens/Home'
import { JoinScan } from './screens/JoinScan'
import { Me } from './screens/Me'
import { RoomClosed } from './screens/RoomClosed'
import { SeatSelect } from './screens/SeatSelect'
import { SeatWait } from './screens/SeatWait'
import { Showdown } from './screens/Showdown'
import { Stats } from './screens/Stats'
import { Table } from './screens/Table'
import { LeaveConfirm } from './ui/LeaveConfirm'
import { Stage } from './ui/Stage'
import { LiveEdge } from './ui/LiveEdge'
import { SEATS, type Action, type RoomMode } from './game'
import type { DealerAction } from './dealerMove'

/**
 * The glass, and the frame the app is drawn in on it (ui/Stage.tsx): every screen
 * is a box of the design's own shape, turned when the glass is landscape, so the
 * picture is the same picture however the phone is held.
 */
export default function App() {
  return (
    <Stage>
      <Screens />
    </Stage>
  )
}

function Screens() {
  const route = useRoute()
  const [session, setSession] = useState<Session | null>(loadSession)

  // The one failure a passkey tap repairs, and what dropping the session means:
  // every route below shows the sign-in top whenever there is none, and signing
  // in there is the tap that replaces a token the Worker will not take. Keeping
  // the URL is deliberate — `/new` falls back to the sign-in top and comes back
  // with its choice still unanswered, so the room is made after that tap rather
  // than half-made before it.
  const signOut = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  // Creating a room needs an account: the room and the four characters that
  // name it belong to whoever made it. Joining one does not — a guest is handed
  // a token, and the room treats it as one more player.
  if (route.name === 'create') {
    return session ? (
      <CreateRoute session={session} onSignOut={signOut} />
    ) : (
      <TopRoute onSession={setSession} />
    )
  }
  if (route.name === 'scan') {
    return <JoinScan onJoin={(code) => go(path.room(code))} onClose={() => go(path.home)} />
  }
  if (route.name === 'stats') {
    return session ? <StatsRoute session={session} /> : <TopRoute onSession={setSession} />
  }
  if (route.name === 'room') {
    return <RoomRoute code={route.code} session={session} />
  }
  // The board the room is dealt from, by default. The same account may also sit
  // down on the shared link and play from a seat — the board keeps the room's own
  // press whatever the seat is offered (issue #252). Only an account can create a
  // room, so a guest that opened this address signs in first.
  if (route.name === 'dealer') {
    return session ? (
      <DealerRoute code={route.code} session={session} />
    ) : (
      <TopRoute onSession={setSession} />
    )
  }
  return session ? <MeRoute session={session} /> : <TopRoute onSession={setSession} />
}

/**
 * `/` and `/me` are two names for the same question — whether this device holds
 * a passkey — so the screen is chosen by the answer, not by which of the two was
 * opened. A signed-in player on `/` gets the signed-in top rather than a
 * redirect: `go()` pushes a history entry, and a back button that bounces
 * between the two is worse than one pair of URLs with one screen.
 */
function MeRoute({ session }: { session: Session }) {
  const [stats, setStats] = useState<PlayerStats | null>(null)

  // The strip on the top is a glance at the same numbers the statistics screen
  // reads in full. A read that fails leaves the dashes rather than a refusal:
  // the screen it opens says what went wrong, and the cards still work.
  useEffect(() => {
    let live = true
    fetchStats(session.token)
      .then((value) => {
        if (live) setStats(value)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [session.token])

  return (
    <Me
      stats={stats}
      onCreate={() => go(path.create)}
      onJoin={() => go(path.scan)}
      onStats={() => go(path.stats)}
    />
  )
}

/** The statistics screen, read once for the account this device is signed in as. */
function StatsRoute({ session }: { session: Session }) {
  const [stats, setStats] = useState<PlayerStats | null>(null)
  const [failed, setFailed] = useState(false)
  // A read that failed is not the account's answer: the same request gets one
  // more attempt each time the screen's own button asks for it.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    fetchStats(session.token)
      .then((value) => {
        if (live) setStats(value)
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [session.token, attempt])

  return (
    <Stats
      stats={stats}
      failed={failed}
      onBack={() => go(path.me)}
      onRetry={() => {
        setFailed(false)
        setAttempt((count) => count + 1)
      }}
    />
  )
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

/**
 * 02 — opening a table (designs/142 §4). One thing about a room cannot be
 * changed once it is made — whether a dealer's screen runs it or the phones do —
 * so the route asks before it makes one, and the answer travels in the request.
 * What follows differs only on the way out: a room with a dealer lands on that
 * screen, because this device is the board; a dealerless room lands the maker on
 * the seat they are about to take.
 */
function CreateRoute({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const make = (mode: RoomMode) => {
    if (busy) return
    setBusy(true)
    setError(null)
    // The table the design draws: 2/5 with the big blind's ante of 5, and the
    // ten seats the seat ring is sized for.
    createRoom({ smallBlind: 2, bigBlind: 5, ante: 5, seats: SEATS, mode }, session.token)
      .then((room) => go(afterCreate(mode, room.code)))
      .catch((failure: unknown) => {
        setBusy(false)
        // 401 is the token being refused, not the room: it expired, or it was
        // signed with a secret this deployment no longer has. The tap that
        // replaces it is on the sign-in top, so this screen steps aside for it.
        // Every other refusal — a bad setting, a Worker that is down — is the
        // room's own answer and stays on the screen that asked.
        if (failure instanceof ApiError && failure.status === 401) onSignOut()
        else setError(t('error.createRoom'))
      })
  }

  return <Create busy={busy} error={error} onCreate={make} onHome={() => go(path.home)} />
}

/** The board on the creator's device: the same room, seen as the whole table. */
function DealerRoute({ code, session }: { code: string; session: Session }) {
  const { state, connection, error, closed, deal, close } = useDealer(code, session.token)
  // The board is a room's screen, so the way out is the one on it: the browser's
  // back button would leave a hand waiting for a dealer who is no longer there.
  useRoomBackGuard(code)
  // A room closed from outside — disbanded on another connection, or run down by
  // its own clock — takes the board with it, and home is the only way on (issue #238).
  if (closed) return <DealerClosed onHome={() => go(path.home)} />
  return (
    <Dealer
      code={code}
      state={state}
      connection={connection}
      error={error}
      // The board's one move: the first hand, which the room waits for a person
      // to ask for (issue #252).
      onDeal={deal}
      // A dealer holds no seat, so there is nothing for it to give up: leaving
      // the board closes the table, which is what the players are told.
      onLeave={() => {
        close()
        go(path.home)
      }}
    />
  )
}

function RoomRoute({ code, session }: { code: string; session: Session | null }) {
  const { t } = useTranslation()
  const player = usePlayerToken(session)
  const {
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
    leave: leaveRoom,
    deal,
    reveal,
    close: closeRoom,
    showdown,
  } = useRoom(code, player.token)

  // The way out of a room is on its screens, not on the browser's back button —
  // for as long as this route is up, whatever the hand is doing.
  useRoomBackGuard(code)

  // A seat's deal goes up the same socket as its own actions: the room decides by
  // the account and the seat, not by the screen the connection is on. No seat is
  // offered the street the room opens for itself.
  const dealerAction = (move: DealerAction) => (move === 'deal' ? deal() : reveal())

  // Walking out of a room this player dealt into is what the top's account
  // offer is for; walking out of one they never sat down in is the same as
  // closing the app, and leaves no invitation behind. The room's hand count is
  // what says which, not the phase: a room that has played hands and one that has
  // not are both waiting for people between them.
  const leave = () => {
    if (state !== null && state.seat !== null && state.hand > 0) markAfterGame()
    // The room is told before the socket goes: a socket that merely closes keeps
    // its seat for a reconnect, and a player leaving is not coming back to it.
    leaveRoom()
    go(path.home)
  }

  // A guest who leaves a hand in progress cannot come back to the seat or the
  // chips on it; an account holder at the same table can sit down again.
  const seatNotComingBack =
    session === null && state !== null && state.seat !== null && state.phase !== 'waiting'

  if (closed) return <RoomClosed onHome={() => go(path.home)} />

  // The table is only known once a state has arrived, and a connection that has
  // not opened has no seat to ask for: the wait is on this screen either way.
  if (state === null || (state.seat === null && (connection !== 'open' || player.failed))) {
    return (
      <div className="screen">
        <LiveEdge on={false} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '50%',
            textAlign: 'center',
            fontSize: 13,
            color: 'var(--fg-50)',
          }}
        >
          {player.failed
            ? t('app.joinFailed')
            : connection === 'lost'
              ? t('app.reconnecting')
              : t('app.joining')}
          {error !== null && connection !== 'lost' ? t('app.inParens', { error }) : ''}
        </div>
        {/* A lost connection ends here, and it is not a place to be stuck: the
            way out is the same one every room screen offers. */}
        <LeaveConfirm onLeave={leave} warnLostSeat={seatNotComingBack} />
      </div>
    )
  }

  if (state.seat === null)
    return (
      <SeatSelect
        state={state}
        preferred={rememberedSeat(code, state.seats)}
        error={error}
        onSit={join}
        onLeave={leave}
      />
    )

  if (state.phase === 'waiting')
    return (
      <SeatWait
        state={state}
        onMove={move}
        onDealerMove={dealerAction}
        onLeave={leave}
        onClose={closeRoom}
        onAway={setAway}
        onRevive={revive}
        warnLostSeat={seatNotComingBack}
      />
    )
  if (state.phase === 'showdown')
    return (
      <Showdown
        state={state}
        onDealerMove={dealerAction}
        onShowdown={showdown}
        onLeave={leave}
        onAway={setAway}
        onRevive={revive}
        warnLostSeat={seatNotComingBack}
      />
    )

  return (
    <Table
      state={state}
      onAction={(action: Action, amount?: number) => act(action, amount)}
      onAway={setAway}
      onMove={move}
      onDealerMove={dealerAction}
      onRevive={revive}
      onLeave={leave}
      notice={notice}
    />
  )
}
