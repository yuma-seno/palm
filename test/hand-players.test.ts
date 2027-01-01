import { env, runInDurableObject } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { parseCards } from '../game/testing'
import type { Game } from '../game/engine'
import { guest, register } from './account'
import {
  newRoom,
  open,
  until,
  type Client,
  type DealerWire,
  type WireState,
} from './table'

/** One row of `hand_players`, as D1 hands it back. */
interface HandRow {
  room_id: string
  hand_no: number
  played_at: number
  user_id: string
  seat: number
  position: string
  vpip: number
  pfr: number
  three_bet: number
  steal_attempt: number
  saw_flop: number
  folded_on: string | null
  last_street: string
  went_showdown: number
  won_showdown: number
  won_hand: number
  chips_won: number
  actions: string
  blinds: string
}

/** Everything D1 holds about one room's hands, in the order they were played. */
async function handRows(room: string): Promise<HandRow[]> {
  const { results } = await env.DB.prepare(
    'SELECT * FROM hand_players WHERE room_id = ? ORDER BY hand_no, seat',
  )
    .bind(room)
    .all<HandRow>()
  return results
}

/** The snapshot a client was sent most recently. */
function latest(client: Client): WireState | undefined {
  for (let index = client.log.length - 1; index >= 0; index -= 1) {
    const message = client.log[index]
    if (message.type === 'state') return message.state
  }
  return undefined
}

/** Send one action, and wait until every socket has been sent what it did. */
async function take(
  table: Client[],
  actor: number,
  action: Record<string, unknown>,
): Promise<void> {
  const marks = table.map((client) => client.log.length)
  table[actor].send({ type: 'action', ...action })
  const answer = await until(table[actor], () => true, marks[actor])
  if (answer.type === 'error') throw new Error(`${String(action.action)}: ${answer.code}`)
  await Promise.all(
    table.map((client, index) =>
      index === actor
        ? undefined
        : until(client, (message) => message.type === 'state', marks[index]),
    ),
  )
}

/** Open a socket and take the seat: the two messages a player sits down with. */
async function seat(token: string, room: string, seatNumber: number): Promise<Client> {
  const client = await open(token, room)
  await until(client, (message) => message.type === 'state')
  client.send({ type: 'join', seat: seatNumber })
  await until(client, (message) => message.state?.seat === seatNumber)
  return client
}

/**
 * Pin the cards of the hand on the felt: each seat's two, and the five the
 * board is popped from. The room deals at random, and a hand every seat ties
 * has no winner at all.
 */
async function forceHand(code: string, holes: string[], deck: string): Promise<void> {
  await runInDurableObject(env.ROOM.getByName(code), (instance) => {
    const room = (instance as unknown as { room: { game: Game } }).room
    room.game.players.forEach((player, index) => {
      player.hole = parseCards(holes[index])
    })
    room.game.deck = parseCards(deck)
  })
}

/** Wait for the room to deal the next hand to every player at the table. */
async function dealt(table: Client[], dealer: Client<DealerWire>): Promise<void> {
  const marks = table.map((client) => client.log.length)
  // The room deals itself once the seats are filled, so the hand may already be
  // on the felt: a deal sent then is refused as wrong_phase and says nothing.
  const already = table.some((client) => latest(client)?.phase === 'preflop')
  if (already) {
    await Promise.all(
      table.map((client, index) =>
        until(client, (message) => message.state?.phase === 'preflop', marks[index]),
      ),
    )
    return
  }
  const dealerMark = dealer.log.length
  dealer.send({ type: 'dealer', action: 'deal' })
  const answer = await until(
    dealer,
    (message) => message.type === 'error' || message.type === 'dealer_state',
    dealerMark,
  )
  if (answer.type === 'error') {
    // The room's own deal landed between the check and this one: the hand is
    // going out anyway, so the answer to wait for is the players'.
    await Promise.all(
      table.map((client, index) =>
        until(client, (message) => message.state?.phase === 'preflop', marks[index]),
      ),
    )
    return
  }
  await Promise.all(
    table.map((client, index) =>
      until(client, (message) => message.state?.phase === 'preflop', marks[index]),
    ),
  )
}

/**
 * The hand in front of the table as the room has it, or undefined while nothing
 * is dealt.
 */
function phaseOf(table: Client[]): string | undefined {
  return latest(table[0])?.phase
}

/**
 * Play the hand out: whoever is to act calls what is owed, or checks. The room
 * opens a closed street of its own two seconds after the betting, so an opening
 * is only sent by hand when the room's own one has not landed yet — the reveal
 * that arrives second is refused and changes nothing, which is what lets the
 * hand go on rather than hang on a move the room has already made.
 */
async function playHand(
  table: Client[],
  dealer: Client<DealerWire>,
  code: string,
): Promise<void> {
  // The hand is over when a seat that played it says the result is up: a seat
  // that sat the hand out — stepped away — is sent the room's wait instead, so
  // the first socket is not one to ask (issue #260).
  const settled = () => table.some((client) => latest(client)?.phase === 'showdown')
  for (let step = 0; step < 200; step += 1) {
    if (settled()) return readHand(table, code)
    const actor = table.findIndex((client) => latest(client)?.isTurn === true)
    if (actor === -1) {
      // Nobody is to act and the hand has not settled: the betting closed, and
      // the next street is opened — by the room on its own two-second wait, or
      // by hand here, which the room refuses when it got there first.
      const marks = table.map((client) => client.log.length)
      dealer.send({ type: 'dealer', action: 'reveal' })
      await new Promise((resolve) => setTimeout(resolve, 100))
      if (table.every((client, index) => client.log.length === marks[index])) {
        // Nothing came back: the street is waiting for the room's own clock, so
        // wait for the state it sends rather than ask again.
        await until(table[0], (m) => m.state !== undefined, marks[0])
      }
      await Promise.all(
        table.map((client, index) =>
          until(client, (message) => message.state !== undefined, marks[index]),
        ),
      )
      continue
    }
    const state = latest(table[actor]) as WireState
    await take(table, actor, state.callAmount > 0 ? { action: 'call' } : { action: 'check' })
  }
  throw new Error('the hand never settled')
}


/**
 * Read the hand the table just settled: every seat still in turns its hand up,
 * and the room reads the result three seconds after the last one. The next hand
 * is not dealt until it has — the deal is refused, and a test that pressed it
 * would wait for a preflop that never comes.
 */
async function readHand(table: Client[], code: string): Promise<void> {
  // The seats the hand was dealt to are the ones it is read on: a seat that sat
  // the hand out — stepped away — is sent the room's wait, which carries no hand
  // at all (issue #291), so it is not a socket to wait on.
  const reading = table.filter((client) => latest(client)?.phase === 'showdown')
  const marks = reading.map((client) => client.log.length)
  // The button comes a second after the action ended; a press before it is
  // refused. The hand is over, so this is the only wait the test spends on it.
  await new Promise((resolve) => setTimeout(resolve, 1_100))
  for (const client of reading) client.send({ type: 'showdown', action: 'open' })
  await until(reading[0], (m) => m.state?.showdown?.resultAt != null, marks[0])
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(Date.now() + 3_500)
    await runInDurableObject(env.ROOM.getByName(code), (room) => room.alarm())
  } finally {
    vi.useRealTimers()
  }
  await Promise.all(
    reading.map((client, index) =>
      until(client, (m) => m.state?.showdown?.revealed === true, marks[index]),
    ),
  )
}

test(
  'every hand writes one row per player dealt in with an account',
  async () => {
    const seats = ['Alice', 'Bob', 'Carol', 'Dave']
    const accounts = []
    for (const name of seats) accounts.push(await register(name))
    const userIds = accounts.map((account) => account.body.user.id)

    // The room's creator deals at it and takes no seat: the four seats are the
    // four accounts, and every hand begins when the dealer deals it.
    const host = await register('Host')
    const code = await newRoom(host.body.token, { smallBlind: 10, bigBlind: 20, seats: 4 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    expect((await until(dealer, () => true)).type).toBe('dealer_state')

    const table: Client[] = []
    for (const [seatNumber, account] of accounts.entries()) {
      table.push(await seat(account.body.token, code, seatNumber))
    }

    // The first hand: nobody folds, so all four are still in at the showdown.
    await dealt(table, dealer)
    await forceHand(code, ['As Ah', '7c 2d', '8c 3d', '9c 4s'], '2h 5d 9h Jc Kd')
    await playHand(table, dealer, code)

    // The next hand waits for the dealer, who deals it once this one is over.
    await dealt(table, dealer)
    // The second hand: the first player to act folds.
    const folder = table.findIndex((client) => latest(client)?.isTurn === true)
    expect(folder).toBeGreaterThanOrEqual(0)
    await take(table, folder, { action: 'fold' })
    await playHand(table, dealer, code)

    const rows = await handRows(code)
    expect(rows).toHaveLength(8)
    for (const row of rows) {
      expect(row.blinds).toBe('10/20')
      expect(userIds).toContain(row.user_id)
      expect(row.played_at).toBeGreaterThan(0)
    }

    const first = rows.filter((row) => row.hand_no === 1)
    expect(first.map((row) => row.user_id)).toEqual(userIds)
    // The button of the first hand is the lowest seat, and four-handed the seat
    // before it is the cut-off.
    expect(first.map((row) => row.position)).toEqual(['btn', 'sb', 'bb', 'co'])
    // Everyone who put in chips beyond a blind called; the big blind only checked.
    expect(first.map((row) => row.vpip)).toEqual([1, 1, 0, 1])
    expect(first.map((row) => row.pfr)).toEqual([0, 0, 0, 0])
    expect(first.map((row) => row.steal_attempt)).toEqual([0, 0, 0, 0])
    expect(first.every((row) => row.saw_flop === 1)).toBe(true)
    expect(first.every((row) => row.went_showdown === 1)).toBe(true)
    expect(first.map((row) => row.won_hand)).toEqual([1, 0, 0, 0])
    expect(first.reduce((sum, row) => sum + row.chips_won, 0)).toBe(0)
    expect(first.every((row) => row.folded_on === null)).toBe(true)
    // Everyone called and checked to the end, so the hand dealt all five cards.
    expect(first.every((row) => row.last_street === 'river')).toBe(true)
    expect(JSON.parse(first[2].actions)).toMatchObject({
      preflop: { check: 1, call: 0, bet: 0, allin: 0 },
    })

    const second = rows.filter((row) => row.hand_no === 2)
    expect(second.map((row) => row.user_id)).toEqual(userIds)
    const folded = second.filter((row) => row.folded_on !== null)
    expect(folded).toHaveLength(1)
    expect(folded[0]).toMatchObject({
      folded_on: 'preflop',
      saw_flop: 0,
      went_showdown: 0,
      won_hand: 0,
    })
    const stayed = second.filter((row) => row.folded_on === null)
    expect(stayed).toHaveLength(3)
    expect(stayed.every((row) => row.saw_flop === 1 && row.went_showdown === 1)).toBe(true)
    expect(second.reduce((sum, row) => sum + row.chips_won, 0)).toBe(0)
  },
  60_000,
)

test(
  'a hand played only by guests writes no row',
  async () => {
    // The room is made by an account, but nobody with one sits down: both seats
    // belong to guests, and a guest's hand is nobody's statistics.
    const host = await register('Host')
    const code = await newRoom(host.body.token, { smallBlind: 10, bigBlind: 20, seats: 4 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    await until(dealer, () => true)

    const table = [
      await seat((await guest()).token, code, 0),
      await seat((await guest()).token, code, 1),
    ]

    await dealt(table, dealer)
    await playHand(table, dealer, code)
    expect(phaseOf(table)).toBe('showdown')

    // The account four sit in the other test: the write path itself is known to
    // work, so an empty room here says the guests are the reason.
    expect(await handRows(code)).toEqual([])
  },
  60_000,
)

test(
  'a hand a seat stepped away from is written without that seat',
  async () => {
    const accounts = [await register('Alice'), await register('Bob'), await register('Carol')]
    const host = await register('Host')
    const code = await newRoom(host.body.token, { smallBlind: 10, bigBlind: 20, seats: 3 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    await until(dealer, () => true)

    const table: Client[] = []
    for (const [seatNumber, account] of accounts.entries()) {
      table.push(await seat(account.body.token, code, seatNumber))
    }
    await dealt(table, dealer)
    await playHand(table, dealer, code)
    expect(phaseOf(table)).toBe('showdown')
    expect(await handRows(code)).toHaveLength(3)

    // A hand has just been paid, so this seat has nothing left in it to fold: a
    // step away is refused while a hand is held, and this one is over.
    const away = 0
    const mark = table[away].log.length
    table[away].send({ type: 'away', away: true })
    expect((await until(table[away], (m) => m.state?.away === true, mark)).state?.away).toBe(true)
    // The rows of the hand that just settled are written once: stepping away after
    // it adds none.
    expect(await handRows(code)).toHaveLength(3)

    // The next hand is dealt around it, and the statistics are the two seats that
    // were dealt in — a seat that sat the hand out was never in it.
    await dealt(table, dealer)
    await playHand(table, dealer, code)
    const rows = await handRows(code)
    expect(rows.filter((row) => row.hand_no === 2)).toHaveLength(2)
    expect(rows.filter((row) => row.hand_no === 2 && row.seat === away)).toEqual([])
  },
  60_000,
)
