import { useEffect, useState, type ReactNode } from 'react'
import { AfterGame } from '../screens/AfterGame'
import { Create } from '../screens/Create'
import { Home } from '../screens/Home'
import { Me } from '../screens/Me'
import { JoinScan } from '../screens/JoinScan'
import { SeatSelect } from '../screens/SeatSelect'
import { SeatWait } from '../screens/SeatWait'
import { Showdown } from '../screens/Showdown'
import { Stats } from '../screens/Stats'
import { Table } from '../screens/Table'
import { Dealer, DealerClosed } from '../screens/Dealer'
import { RoomCodeSheet } from '../ui/RoomCodeSheet'
import { Stage } from '../ui/Stage'
import type { DealerState, TableState } from '../game'
import type { PlayerStats } from '../../game/stats'

/**
 * Dev only: one screen at a time with fixed data, so each can be laid against
 * the design's SVG at 390x844 (issue #13's verification). `?s=05` picks one.
 *
 * 07 is the hand lifted: the pair turned over, the odds panel in the room that
 * opens beside it, and the felt above dimmed. `07s` is 07 on a river that made a
 * straight flush, which is the longest row the odds panel has to draw. 08 and 08n
 * are the sheet the row's third button opens, on a street with a bet to raise and
 * on one with nothing bet yet — opened by its own prop (`raise`), so the gallery
 * shows it without the sheet having to be swiped open. `06n` is 06 with nothing
 * to call, which is the only state where the action row offers a check.
 *
 * 04a is the seat chooser, before anybody has sat down; 04 is the wait after it,
 * with the ring's own seat marked. 05a is the seat that has stepped away: the
 * word at the top says 離席中 in the place the turn would take, and the only
 * control left on the felt is the way back. The room keeps the seat, so nothing
 * else about the screen changes.
 * 09a is the same seat one screen later, on the showdown a hand ended on while
 * it was away: the way back is the only thing the screen adds for it.
 *
 * 04c, 04w, 09c and 12f are the states issue #68 holds open: the way out of a
 * room while it is asking, the same question with the guest's warning under it,
 * the showdown's, and the statistics screen after the read failed. They are
 * injected (`armed`, `failed`), not tapped, for the same reason.
 *
 * 09e is the dealer's own phone at the result: the room's account in a seat, and
 * the next hand is still the winning seat's, so the screen offers nothing to
 * press. 04e is the other case: a room with no dealer, and the first hand — the
 * one the room never deals itself — on every seat's screen.
 *
 * 02 and 02b are making a room (designs/142 §4): the two ways a table is run,
 * once with the phone-only room chosen and once with the dealer's screen. 05b and
 * 07b are a dealerless room's board — on the river between the numbers and the
 * row of actions, and on the turn with the cards lifted — and 05d is that river
 * in a room with a dealer, which draws no band on a player's phone.
 *
 * 04q is the room-code sheet (designs/144) over the wait screen: the sheet is the
 * bigger QR, the address, and the two ways to pass it on. 04r is the same sheet
 * where the platform offers to share it — this browser has no `navigator.share`,
 * so 04q is the one with nothing but コピー. 04 is also where a dealerless room's
 * code and QR live now (`ui/RoomInvite.tsx`), in the same place the dealer's board
 * puts them while the seats fill; 04f is that screen after the room has been left
 * by everyone but one seat, which is the wait a settled hand falls back to.
 *
 * `dealer` is the room creator's board — the one screen that is not a phone
 * held upright, so it needs a window wider than it is tall. `dealer-wait-one`
 * and `dealer-closed` are its two ways off the table (designs/238): the wait it
 * falls back to with one player left — the code, the QR, and the room's own
 * count — and the screen a room closed from outside leaves behind.
 *
 * The state below is the Room's own `ClientState`: a screen added here cannot be
 * given a field the server does not send.
 *
 * The four states are exported because the tests that sweep every screen draw the
 * same phone the gallery does: a screen laid out on one state and read on another
 * is two pictures, and only one of them was looked at.
 */
export const idle: TableState = {
  roomId: '7QF2',
  phase: 'preflop',
  seat: 3,
  hand: 3,
  seats: 10,
  taken: [false, false, true, true, false, false, false, false, false, false],
  hasDealer: false,
  dealer: null,
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 'h' },
  ],
  community: [],
  stack: 1250,
  bet: 125,
  pot: 750,
  currentBet: 250,
  isTurn: false,
  toAct: 1,
  callAmount: 250,
  minBet: 500,
  smallBlind: 2,
  bigBlind: 5,
  ante: 5,
  post: 'button',
  actionResult: null,
  handName: null,
  wentToShowdown: false,
  delta: 0,
  won: 0,
  away: false,
  // A hand is running, so this seat cannot step away: the button sits at 40%.
  waitingForBigBlind: false,
  canAway: false,
  busted: false,
  moveTo: null,
  // A hand is on the felt, so the room runs no countdown to the next one.
  nextDeal: null,
  showdown: null,
}

/**
 * The dealer's board. It has no design number — it is not one of the phone
 * screens the mock-ups draw — so its key is the word `dealer`, and it has to be
 * opened with the window wider than it is tall: in portrait the board asks for
 * the turn instead of drawing itself.
 */
export const board: DealerState = {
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
  used: [],
  awaitingReveal: true,
  currentBet: 250,
  lastRaise: 250,
  // The chips of the streets whose betting has closed (no ante at 25/50), which
  // is what the board shows while a hand is running (issue #252).
  settledPot: 4300,
  pots: [],
  smallBlind: 25,
  bigBlind: 50,
  canDeal: false,
  wentToShowdown: false,
  players: [
    { seat: 0, stack: 900, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 1, stack: 1200, bet: 0, totalBet: 150, inHand: true, folded: true, allIn: false, result: null, handName: null },
    { seat: 2, stack: 0, bet: 500, totalBet: 1500, inHand: true, folded: false, allIn: true, result: null, handName: null },
    { seat: 3, stack: 1875, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 4, stack: 640, bet: 250, totalBet: 750, inHand: true, folded: false, allIn: false, result: null, handName: null },
    { seat: 5, stack: 2200, bet: 250, totalBet: 400, inHand: true, folded: false, allIn: false, result: null, handName: null },
  ],
}

/**
 * The wait the board falls back to once a hand has left one player at the table
 * (designs/238): no cards and no pot, because nothing is being played.
 */
const oneLeft: DealerState = {
  ...board,
  phase: 'waiting',
  community: [],
  pots: [],
  settledPot: 0,
  canDeal: false,
  players: [
    { seat: 3, stack: 1875, bet: 0, totalBet: 0, inHand: false, folded: false, allIn: false, result: null, handName: null },
  ],
}

const noop = () => undefined

/**
 * The moves the play screens share in a gallery frame: nothing is connected, so
 * they do nothing. `onRevive` and `onLeave` sit beside the rest rather than only
 * on the two frames that offer them, so a frame is wired to the same props the
 * room wires its screens to.
 */
const dealerMoves = {
  onDealerMove: noop,
  onShowdown: noop,
  onAway: noop,
  onMove: noop,
  onRevive: noop,
  onLeave: noop,
}

/**
 * The table the play screens are drawn on, carrying the design's own chips: the
 * big blind's 5 in front of the seat, and 1,250 behind it. At those digits the
 * band holds the design's 132 and 60, so ?s=05, 06, 06n and 07 are compared
 * against the SVG at the size it was drawn rather than a tier down.
 */
const playing: TableState = { ...idle, bet: 5, currentBet: 5, callAmount: 5 }

/**
 * The river of a dealerless room (designs/142): five cards of the board, on the
 * phone of a seat that is to act. The board is the design's own, and the room
 * has no dealer, so the band is the one place the cards are read from.
 */
const river: TableState = {
  ...playing,
  phase: 'river',
  community: [
    { rank: 12, suit: 's' },
    { rank: 9, suit: 'h' },
    { rank: 3, suit: 'h' },
    { rank: 7, suit: 's' },
    { rank: 10, suit: 'd' },
  ],
  isTurn: true,
}

/**
 * The showdown the 09 frames are drawn on: A♠ K♠ in the seat and the board the
 * flush was read on. Three of the five cards made it — the queen, the jack and
 * the 9 — so those are the three that stand out of the row.
 */
export const shown: TableState = {
  ...idle,
  phase: 'showdown',
  holeCards: [
    { rank: 14, suit: 's' },
    { rank: 13, suit: 's' },
  ],
  community: [
    { rank: 12, suit: 's' },
    { rank: 11, suit: 's' },
    { rank: 2, suit: 'h' },
    { rank: 9, suit: 's' },
    { rank: 3, suit: 'd' },
  ],
  stack: 1875,
  handName: 'フラッシュ',
  wentToShowdown: true,
  delta: 375,
  won: 615,
  // The seat that won it: the next hand waits on this phone's button, and the
  // room's own timer stays out of the way (no bar under the result).
  dealer: { canDeal: true },
}

/**
 * A settled hand in its open sequence, clocked so the gallery shows it mid-beat:
 * the hands are the backs the table sees, and the result is not read yet
 * (designs/259 v4, issue #267).
 */
function opening(
  over: Partial<NonNullable<TableState['showdown']>> = {},
  beat: 'open' | 'wait' = 'open',
): TableState {
  const now = Date.now()
  const seatsOff = Array.from({ length: idle.seats }, () => false)
  return {
    ...shown,
    handName: null,
    delta: 0,
    won: 0,
    stack: 800,
    dealer: null,
    showdown: {
      since: beat === 'open' ? now - 2_000 : now - 300,
      openAt: beat === 'open' ? now - 1_000 : now + 700,
      resultSince: null,
      resultAt: null,
      opened: seatsOff,
      mucked: seatsOff,
      canOpen: true,
      canMuck: false,
      first: false,
      revealed: false,
      ...over,
    },
  }
}

/** 128 hands as a player's statistics read once they add up. */
export const played: PlayerStats = {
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

/**
 * Dev only: a screen whose state changes under it, so a motion can be watched
 * without a room to play it in (issue #226). The steps are the snapshots the
 * room would send — a street opening, a call going in — one every `every` ms,
 * looping, because the thing being looked at is the change and not the state.
 *
 * The steps have to keep their type: a `Dealer` at index 2 is the same component
 * instance as the `Dealer` at index 1, so its board sees the cards arrive rather
 * than being mounted with them already out (which is the one case that does not
 * animate: a screen opened mid-street draws its cards where they lie).
 */
function Playing({ steps, every }: { steps: ReactNode[]; every: number }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setStep((at) => (at + 1) % steps.length), every)
    return () => window.clearInterval(timer)
  }, [steps.length, every])
  return steps[step] ?? null
}

/** The flop the dealer's board opens on, so the frames below share one street. */
const flop = [
  { rank: 12, suit: 's' as const },
  { rank: 9, suit: 'h' as const },
  { rank: 3, suit: 'h' as const },
]

const screens: Record<string, ReactNode> = {
  '01': <Home busy={false} error={null} onContinue={noop} onJoin={noop} />,
  '01m': <Me stats={played} onCreate={noop} onJoin={noop} onStats={noop} />,
  // 02 is making a room (designs/142 §4): the two ways a table is run, with the
  // phone-only one chosen — the design's recommendation — and 02b is the same
  // screen with the dealer's card chosen, where the second line changes and the
  // grey card in front goes back to being a choice.
  '02': <Create onCreate={noop} onHome={noop} />,
  '02b': <Create onCreate={noop} onHome={noop} initial="dealer" />,
  '03': <JoinScan onJoin={noop} onClose={noop} />,
  // 04a is the chooser: the ring the room sends before anybody sits down, with
  // this device's remembered seat already under the finger.
  '04a': (
    <SeatSelect
      state={{
        ...idle,
        seat: null,
        post: null,
        toAct: null,
        taken: [false, true, false, false, false, false, false, false, true, false],
      }}
      preferred={2}
      error={null}
      onSit={noop}
      onLeave={noop}
    />
  ),
  '04': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  // 04q is 04 with the code pressed: the QR, the code, the address and the way to
  // pass it on (designs/144). The page has no `navigator.share`, so this is the
  // sheet with コピー on the paper; 04r is the one a phone draws.
  '04q': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null }}
      {...dealerMoves}
      sheet
      onClose={noop}
    />
  ),
  '04r': <RoomCodeSheet code="7QF2" shareable onClose={noop} />,
  // 04b is the wait for a seat that came back and is waiting for the big blind:
  // the ring holds it, and the line under it says when it is dealt again.
  '04b': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null, waitingForBigBlind: true }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  '04c': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null }}
      {...dealerMoves}
      armed
      onClose={noop}
    />
  ),
  // 04f is the screen a room falls back to when the last hand's opponents have
  // gone: one seat holds the table, nothing is dealt after it, and the code and
  // QR are the only move left. A seat on its own is the whole room, so its way
  // out is asked once (issue #249): there is nobody to leave behind.
  '04f': (
    <SeatWait
      state={{
        ...idle,
        phase: 'waiting',
        post: null,
        toAct: null,
        taken: [false, false, false, true, false, false, false, false, false, false],
      }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  // 04g is 04 for a seat that stepped away and is waiting out the hands: the room
  // has too few players to deal to, so its table is not drawn either, and the line
  // under the ring is the one press that brings the seat back.
  '04g': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null, away: true }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  '04w': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null }}
      {...dealerMoves}
      armed
      warnLostSeat
      onClose={noop}
    />
  ),
  // 04e is 04 in a room with no dealer, once two seats hold someone: the first
  // hand is that table's seats' to start — every one of them is offered it (issue
  // #252) — and there is no board in the room to press it on.
  '04e': (
    <SeatWait
      state={{
        ...idle,
        phase: 'waiting',
        post: null,
        toAct: null,
        dealer: { canDeal: true },
      }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  // 04x is 04 for a seat that has been cleaned out: the hand that took its chips
  // is what took the room down to one player to deal to, so the room is on the
  // wait — and the seat is asked the same question here that the table and the
  // showdown ask, over the ways out it would otherwise be stranded between.
  '04x': (
    <SeatWait
      state={{ ...idle, phase: 'waiting', post: null, toAct: null, stack: 0, busted: true }}
      {...dealerMoves}
      onClose={noop}
    />
  ),
  '05': <Table state={playing} onAction={noop} {...dealerMoves} />,
  // 05m is the sheet a seat is moved from (designs/134, palm-seat-move): the
  // ring with the seat held as paper, the one asked for in 朱, and the one pill
  // under them. It opens on the request when one is waiting, which is what the
  // mock draws.
  '05m': <Table state={{ ...idle, moveTo: 7 }} sheet onAction={noop} {...dealerMoves} />,
  // 05p is that request waiting for the deal: the chip reads 3番 → 7番, and the
  // seat number beside it does not move until the seat does.
  '05p': <Table state={{ ...idle, moveTo: 7 }} onAction={noop} {...dealerMoves} />,
  // 05k is a seat with no hand in it, which is the only time the way out is
  // pressable: the button is at full strength and says 離席.
  '05k': <Table state={{ ...idle, canAway: true }} onAction={noop} {...dealerMoves} />,
  // 05a is the seat that has stepped away: the far side says so and the one
  // control it offers is the way back. The room keeps the seat and the chips.
  '05a': <Table state={{ ...playing, away: true }} onAction={noop} {...dealerMoves} />,
  // 05f is the hand already folded: the cards are gone and the word is what the
  // other seats see for the rest of the hand.
  '05f': (
    <Table
      state={{ ...playing, isTurn: false, actionResult: { action: 'fold', amount: 0 } }}
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 05b is 05 on a river of a dealerless room: the board sits between the
  // numbers and the row of actions, in the room the design leaves empty.
  '05b': <Table state={river} onAction={noop} {...dealerMoves} />,
  // 05x is 05 for a seat that has been cleaned out: it is dealt nothing, so the
  // band it would wait in is the one question it has left — buy back in, or give
  // the seat up.
  '05x': (
    <Table
      state={{ ...idle, stack: 0, bet: 0, post: null, holeCards: [], canAway: true, busted: true }}
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 05d is the same river in a room with a dealer: that screen carries the
  // board, so this one draws no band and the middle stays as it was.
  '05d': <Table state={{ ...river, hasDealer: true }} onAction={noop} {...dealerMoves} />,
  '06': <Table state={{ ...playing, isTurn: true }} onAction={noop} {...dealerMoves} />,
  // 06n is the street nobody has bet on: nothing to call, nothing to fold to,
  // and a bet of 0 drawn as the no-bet it is (rule 16).
  '06n': (
    <Table
      state={{ ...playing, isTurn: true, bet: 0, currentBet: 0, callAmount: 0, minBet: 10 }}
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 07 is the hand lifted: the cards turn over and slide right, and the odds
  // take the room that opens on the left.
  '07': <Table state={{ ...playing, isTurn: true }} peek onAction={noop} {...dealerMoves} />,
  // 07b is 07 on a turn of a dealerless room: the board stays opaque over the
  // veil, because the odds beside the lifted cards are counted on it, and the way
  // out is gone. The turn rather than the river because the odds of a board that
  // is already complete are none at all.
  '07b': (
    <Table
      state={{ ...river, phase: 'turn', community: river.community.slice(0, 4) }}
      peek
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 07s is 07 on a river that made a straight flush: the strongest row the odds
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
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 08 is the raise sheet with something to call: the one drag the design keeps,
  // at the reference the thumb starts on, three times the size being raised.
  '08': <Table state={{ ...idle, isTurn: true }} raise onAction={noop} {...dealerMoves} />,
  // 08n is the same sheet on a street nobody has bet yet: the track counts the
  // pot instead of the size, and the button confirms a bet (issue 235).
  '08n': (
    <Table
      state={{ ...idle, isTurn: true, bet: 0, currentBet: 0, callAmount: 0, minBet: 10 }}
      raise
      onAction={noop}
      {...dealerMoves}
    />
  ),
  // 09 is the winner's screen of a hand the showdown decided: the next hand is
  // this seat's to start, so the deal is under the result and no bar runs — the
  // room leaves the hand standing rather than dealing over it.
  '09': <Showdown {...dealerMoves} state={shown} />,
  // 09a is 09 for a seat that is still away: the hand ended while it was gone,
  // and the way back is here rather than only on the table the next hand starts on.
  '09a': <Showdown {...dealerMoves} state={{ ...shown, away: true }} />,
  '09c': <Showdown armed {...dealerMoves} state={shown} />,
  // 09x is 09 for the seat that lost the hand it is reading: the result and the
  // cards stay above, and the band under them asks what happens to the seat.
  '09x': (
    <Showdown
      {...dealerMoves}
      state={{ ...shown, stack: 0, delta: -2000, won: 0, busted: true, dealer: null }}
    />
  ),
  // 09d is 09 in a room with a dealer: the hand is the winner's to deal too, and
  // no countdown bar runs under it either.
  '09d': (
    <Showdown {...dealerMoves} state={{ ...shown, hasDealer: true, dealer: null }} />
  ),
  // 09e is the same showdown on the dealer's own phone: the deal is the winning
  // seat's even for the seat holding the room's account, so this phone is told
  // whose press the table waits on and is offered nothing to press.
  '09e': (
    <Showdown
      {...dealerMoves}
      state={{ ...shown, hasDealer: true, dealer: null }}
    />
  ),
  // 09o is the open sequence a second in: the seat's cards are the backs the table
  // sees, and オープン is the press that turns them up.
  '09o': <Showdown {...dealerMoves} state={opening()} />,
  // 09w is the wait before the button, drawn as the bar between the two ends the
  // room sent: the second it gives the table to read the river.
  '09w': <Showdown {...dealerMoves} state={opening({}, 'wait')} />,
  // 09m is a hand losing to one already shown: マック joins オープン, and the badge
  // of the first look is gone because somebody has opened.
  '09m': <Showdown {...dealerMoves} state={opening({ opened: [false, true], canMuck: true })} />,
  // 09f is the badge the river's aggressor is owed: the first look is theirs, and
  // the i beside it opens the one line of explanation.
  '09f': <Showdown {...dealerMoves} state={opening({ first: true })} />,
  '11': <AfterGame busy={false} error={null} onContinue={noop} onLater={noop} />,
  '12': <Stats stats={played} failed={false} onBack={noop} onRetry={noop} />,
  // 12i is the sheet an i opens: the definition, the band, and the one button.
  '12i': <Stats stats={played} failed={false} onBack={noop} onRetry={noop} defaultOpen="WTSD" />,
  '12e': <Stats stats={none} failed={false} onBack={noop} onRetry={noop} />,
  '12f': <Stats stats={null} failed onBack={noop} onRetry={noop} />,
  // The two states of the board: the wait, where the code and the QR are what the
  // screen is for, and the hand, where the pot and the cards are.
  dealer: (
    <Dealer
      onDeal={noop}
      code="7QF2"
      state={board}
      connection="open"
      error={null}
      onLeave={noop}
    />
  ),
  // The cards actually arriving (issue #226, #252): the dealer's board is given the
  // flop, then the turn, then the river, and each street is laid one card at a
  // time and turned over in order, with the turn's sound each time. The pot counts
  // up as each street's chips settle into it.
  'dealer-play': (
    <Playing
      every={2000}
      steps={[
        <Dealer
          onDeal={noop}
          code="7QF2"
          state={{ ...board, phase: 'preflop', community: [], settledPot: 300, awaitingReveal: true }}
          connection="open"
          error={null}
          onLeave={noop}
        />,
        <Dealer
          onDeal={noop}
          code="7QF2"
          state={{ ...board, phase: 'flop', community: [...flop], settledPot: 1200 }}
          connection="open"
          error={null}
          onLeave={noop}
        />,
        <Dealer
          onDeal={noop}
          code="7QF2"
          state={{ ...board, phase: 'turn', community: [...flop, { rank: 14, suit: 'c' }], settledPot: 2400 }}
          connection="open"
          error={null}
          onLeave={noop}
        />,
        <Dealer
          onDeal={noop}
          code="7QF2"
          state={{ ...board, phase: 'river', community: [...flop, { rank: 14, suit: 'c' }, { rank: 7, suit: 'd' }], settledPot: 3600 }}
          connection="open"
          error={null}
          onLeave={noop}
        />,
      ]}
    />
  ),
  // 06 counting up (issue #226): a raise goes in, so the bet travels from the big
  // blind to 130 and the stack comes down by the same 125 — one press, both
  // numbers the same movement. The step back is the next hand's blind.
  'table-count': (
    <Playing
      every={2000}
      steps={[
        <Table state={{ ...playing, isTurn: true }} onAction={noop} {...dealerMoves} />,
        <Table
          state={{ ...playing, isTurn: false, bet: 130, stack: 1125, pot: 875 }}
          onAction={noop}
          {...dealerMoves}
        />,
      ]}
    />
  ),
  'dealer-wait': (
    <Dealer
      onDeal={noop}
      code="7QF2"
      state={{ ...board, phase: 'waiting', hand: 0, community: [], canDeal: false, players: [] }}
      connection="open"
      error={null}
      onLeave={noop}
    />
  ),
  // The board's wait with a hand to deal (issue #252): two seats in, and the first
  // hand waiting for the board's press. It is the one thing the board ever asks
  // for, and it is gone once the play has begun.
  'dealer-ready': (
    <Dealer
      onDeal={noop}
      code="7QF2"
      state={{
        ...board,
        phase: 'waiting',
        hand: 0,
        community: [],
        pots: [],
        settledPot: 0,
        awaitingReveal: false,
        canDeal: true,
        players: [
          { seat: 0, stack: 900, bet: 0, totalBet: 0, inHand: false, folded: false, allIn: false, result: null, handName: null },
          { seat: 3, stack: 1875, bet: 0, totalBet: 0, inHand: false, folded: false, allIn: false, result: null, handName: null },
        ],
      }}
      connection="open"
      error={null}
      onLeave={noop}
    />
  ),
  // The board's wait after a hand has left one player at the table
  // (designs/238): the code and the QR, and the room's own count under them —
  // what a phone in a room with no board is told on the same screen.
  'dealer-wait-one': (
    <Dealer
      onDeal={noop}
      code="7QF2"
      state={oneLeft}
      connection="open"
      error={null}
      onLeave={noop}
    />
  ),
  // …and the table closed from outside: designs/238's last frame.
  'dealer-closed': <DealerClosed onHome={noop} />,
  // The hand the showdown read: the board is full and the cards the winner's hand
  // was made of stand out of the row. What the room sends is the indices, never a
  // card that was not turned up.
  'dealer-showdown': (
    <Dealer
      onDeal={noop}
      code="7QF2"
      state={{
        ...board,
        phase: 'showdown',
        community: [
          { rank: 10, suit: 's' },
          { rank: 11, suit: 'h' },
          { rank: 2, suit: 'd' },
          { rank: 14, suit: 'c' },
          { rank: 7, suit: 's' },
        ],
        used: [0, 4],
        awaitingReveal: false,
        canDeal: true,
        wentToShowdown: true,
        pots: [{ amount: 4300, seats: [0, 2, 3, 4, 5], winners: [0] }],
      }}
      connection="open"
      error={null}
      onLeave={noop}
    />
  ),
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

  // The frame the app draws every screen in (ui/Stage.tsx): the gallery is a
  // screen on a glass like any other, and a screen outside the frame has no
  // `--u` for its sizes to be multiples of.
  return <Stage>{screens[wanted] ?? screens['01']}</Stage>
}
