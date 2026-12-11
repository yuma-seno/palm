import { useEffect, type ReactNode } from 'react'
import { AfterGame } from '../screens/AfterGame'
import { Home } from '../screens/Home'
import { Me } from '../screens/Me'
import { JoinScan } from '../screens/JoinScan'
import { RoomCreate } from '../screens/RoomCreate'
import { SeatWait } from '../screens/SeatWait'
import { Showdown } from '../screens/Showdown'
import { Stats } from '../screens/Stats'
import { Table } from '../screens/Table'
import { Dealer } from '../screens/Dealer'
import type { Room } from '../api'
import type { DealerState, TableState } from '../game'
import type { PlayerStats } from '../../game/stats'

/**
 * Dev only: one screen at a time with fixed data, so each can be laid against
 * the design's SVG at 390x844 (issue #13's verification). `?s=05` picks one.
 *
 * 07 and 08 are the two states a gesture holds open — the lifted cards and the
 * chips mid-carry. They are injected (`peek` / `carried`), not driven, so the
 * gallery can show them without exercising the gesture itself. `06n` is 06
 * with nothing to call, which is the only state where a knock is a check — the
 * gesture needs somewhere to be exercised. `07s` is 07 on a river that made a
 * straight flush, which is the longest row the odds panel has to draw.
 *
 * 07f and 08p are the states issue #67's changes hold open: the fold carry
 * armed past the threshold (`arm`) and a carry past the confirm line
 * (`past`). They sit beside 07 and 08 so the states #66 added keep their keys.
 *
 * 04c, 04w, 09c and 12f are the states issue #68 holds open: the way out of a
 * room while it is asking, the same question with the guest's warning under it,
 * the showdown's, and the statistics screen after the read failed. They are
 * injected (`armed`, `failed`), not tapped, for the same reason.
 *
 * `dealer` is the room creator's board — the one screen that is not a phone
 * held upright, so it needs a window wider than it is tall.
 *
 * The state below is the Room's own `ClientState`: a screen added here cannot be
 * given a field the server does not send.
 */
const idle: TableState = {
  roomId: '7QF2',
  phase: 'preflop',
  seat: 3,
  seats: 6,
  hasDealer: false,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 'h' },
  ],
  community: [],
  stack: 1250,
  bet: 125,
  pot: 750,
  currentBet: 375,
  isTurn: false,
  callAmount: 250,
  minBet: 500,
  smallBlind: 25,
  bigBlind: 50,
  actionResult: null,
  handName: null,
  delta: 0,
}

const room: Room = { code: '7QF2', smallBlind: 25, bigBlind: 50, seats: 6 }

/**
 * The dealer's board. It has no design number — it is not one of the phone
 * screens the mock-ups draw — so its key is the word `dealer`, and it has to be
 * opened with the window wider than it is tall: in portrait the board asks for
 * the turn instead of drawing itself.
 */
const board: DealerState = {
  roomId: '7QF2',
  phase: 'turn',
  seats: 6,
  hand: 12,
  button: 2,
  community: [
    { rank: 10, suit: 's' },
    { rank: 11, suit: 'h' },
    { rank: 2, suit: 'd' },
    { rank: 14, suit: 'c' },
  ],
  awaitingReveal: true,
  currentBet: 250,
  lastRaise: 250,
  pots: [],
  smallBlind: 25,
  bigBlind: 50,
  canDeal: false,
  players: [
    { seat: 0, stack: 900, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 1, stack: 1200, bet: 0, totalBet: 150, inHand: true, folded: true, allIn: false, result: null, handName: null },
    { seat: 2, stack: 0, bet: 500, totalBet: 1500, inHand: true, folded: false, allIn: true, result: null, handName: null },
    { seat: 3, stack: 1875, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 4, stack: 640, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 5, stack: 2200, bet: 250, totalBet: 400, inHand: true, folded: false, allIn: false, result: null, handName: null },
  ],
}

const noop = () => undefined

/** 128 hands as a player's statistics read once they add up. */
const played: PlayerStats = {
  hands: 128,
  vpip: { numerator: 31, denominator: 128 },
  pfr: { numerator: 25, denominator: 128 },
  ats: { numerator: 14, denominator: 38 },
  threeBet: { numerator: 6, denominator: 84 },
  wtsd: { numerator: 22, denominator: 84 },
  wsd: { numerator: 12, denominator: 22 },
  wwsf: { numerator: 26, denominator: 84 },
  folds: {
    flop: { numerator: 12, denominator: 84 },
    turn: { numerator: 6, denominator: 61 },
    river: { numerator: 3, denominator: 44 },
  },
  aggression: { numerator: 96, denominator: 180 },
  won: { numerator: 46, denominator: 128 },
}

const none: PlayerStats = {
  hands: 0,
  vpip: { numerator: 0, denominator: 0 },
  pfr: { numerator: 0, denominator: 0 },
  ats: { numerator: 0, denominator: 0 },
  threeBet: { numerator: 0, denominator: 0 },
  wtsd: { numerator: 0, denominator: 0 },
  wsd: { numerator: 0, denominator: 0 },
  wwsf: { numerator: 0, denominator: 0 },
  folds: {
    flop: { numerator: 0, denominator: 0 },
    turn: { numerator: 0, denominator: 0 },
    river: { numerator: 0, denominator: 0 },
  },
  aggression: { numerator: 0, denominator: 0 },
  won: { numerator: 0, denominator: 0 },
}

const screens: Record<string, ReactNode> = {
  '01': <Home busy={false} error={null} onContinue={noop} onJoin={noop} />,
  '01m': <Me onCreate={noop} onJoin={noop} onStats={noop} />,
  '02': <RoomCreate room={room} ready={false} error={null} onStart={noop} />,
  '03': <JoinScan onJoin={noop} onClose={noop} />,
  '04': <SeatWait seat={3} onLeave={noop} />,
  '04c': <SeatWait seat={3} onLeave={noop} armed />,
  '04w': <SeatWait seat={3} onLeave={noop} armed warnLostSeat />,
  '05': <Table state={idle} showHint={false} onAction={noop} onHintDone={noop} />,
  // 05f is the hand already folded: the cards are gone and the word is what the
  // other seats see for the rest of the hand.
  '05f': <Table state={idle} folded showHint={false} onAction={noop} onHintDone={noop} />,
  '06': <Table state={{ ...idle, isTurn: true }} showHint={false} onAction={(a, n) => console.log('action', a, n)} onHintDone={noop} />,
  '06n': (
    <Table
      state={{ ...idle, isTurn: true, callAmount: 0, minBet: 175 }}
      showHint={false}
      onAction={(a, n) => console.log('action', a, n)}
      onHintDone={noop}
    />
  ),
  '07': (
    <Table state={{ ...idle, isTurn: true }} peek showHint={false} onAction={noop} onHintDone={noop} />
  ),
  '07f': (
    <Table state={{ ...idle, isTurn: true }} arm showHint={false} onAction={noop} onHintDone={noop} />
  ),
  // 07s is 07 with a straight flush on the river: the longest row the odds
  // panel ever draws, beside the cards it must not touch.
  '07s': (
    <Table
      state={{
        ...idle,
        phase: 'river',
        holeCards: [
          { rank: 5, suit: 's' },
          { rank: 6, suit: 's' },
        ],
        community: [
          { rank: 7, suit: 's' },
          { rank: 8, suit: 's' },
          { rank: 2, suit: 'c' },
          { rank: 13, suit: 'd' },
          { rank: 9, suit: 's' },
        ],
        isTurn: true,
      }}
      peek
      showHint={false}
      onAction={noop}
      onHintDone={noop}
    />
  ),
  '08': (
    <Table
      state={{ ...idle, isTurn: true, callAmount: 0 }}
      carried={{ drag: { kind: 'bet', x: 195, y: 430, amount: 375, past: false }, from: { x: 348, y: 792 } }}
      showHint={false}
      onAction={noop}
      onHintDone={noop}
    />
  ),
  '08p': (
    <Table
      state={{ ...idle, isTurn: true, callAmount: 0 }}
      carried={{ drag: { kind: 'bet', x: 195, y: 300, amount: 375, past: true }, from: { x: 348, y: 792 } }}
      showHint={false}
      onAction={noop}
      onHintDone={noop}
    />
  ),
  '09': (
    <Showdown
      onLeave={noop}
      state={{
        ...idle,
        phase: 'showdown',
        stack: 1875,
        handName: 'フラッシュ',
        delta: 375,
      }}
    />
  ),
  '09c': (
    <Showdown
      onLeave={noop}
      armed
      state={{
        ...idle,
        phase: 'showdown',
        stack: 1875,
        handName: 'フラッシュ',
        delta: 375,
      }}
    />
  ),
  // 09d is 09 in a room with a dealer: the next hand begins when that person
  // deals it, so the line says so and no countdown bar runs under it.
  '09d': (
    <Showdown
      onLeave={noop}
      state={{
        ...idle,
        phase: 'showdown',
        hasDealer: true,
        stack: 1875,
        handName: 'フラッシュ',
        delta: 375,
      }}
    />
  ),
  '10': <Table state={{ ...idle, isTurn: true }} showHint onAction={noop} onHintDone={noop} />,
  '11': <AfterGame busy={false} error={null} onContinue={noop} onLater={noop} />,
  '12': <Stats stats={played} failed={false} onBack={noop} onRetry={noop} />,
  '12e': <Stats stats={none} failed={false} onBack={noop} onRetry={noop} />,
  '12f': <Stats stats={null} failed onBack={noop} onRetry={noop} />,
  dealer: <Dealer state={board} connection="open" error={null} onDeal={noop} onReveal={noop} onLeave={noop} />,
}

export function Gallery() {
  const wanted = new URLSearchParams(window.location.search).get('s') ?? '01'

  useEffect(() => {
    // The mock-ups draw the iOS status bar and home indicator, so the frame
    // being reproduced is a phone whose insets are 59 and 34.
    const style = document.documentElement.style
    style.setProperty('--safe-top', '59px')
    style.setProperty('--safe-bottom', '34px')
  }, [])

  return screens[wanted] ?? screens['01']
}
