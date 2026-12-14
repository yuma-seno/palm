import { env, runInDurableObject } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'

import { FLUSH, PAIR } from '../game/hand'
import { parseCards } from '../game/testing'
import { MESSAGE_LIMIT } from '../worker/room'
import { readStats } from '../worker/stats'
import type { Game } from '../game/engine'
import { guest, register } from './account'
import {
  newRoom,
  open,
  roomAt,
  until,
  type Client,
  type DealerWire,
  type DealerWireState,
  type Wire,
  type WireState,
} from './table'

type Card = WireState['holeCards'][number]

/** Send an action and hand back the snapshot the room answered with. */
async function act(client: Client, action: Record<string, unknown>): Promise<WireState> {
  const mark = client.log.length
  client.send({ type: 'action', ...action })
  const answer = await until(client, (message) => message.type !== undefined, mark)
  if (answer.type === 'error') throw new Error(`${String(action.action)}: ${answer.code}`)
  return answer.state as WireState
}


/**
 * Pin the cards a room's hand is played with: the two seats' hands, and the
 * board as the deck deals it (popped from the end, as the engine's own tests
 * read it). The room deals at random, so a test that needs a known winner has to
 * put the cards there itself.
 */
async function forceHand(
  code: string,
  holes: string[],
  deck: string,
): Promise<void> {
  await runInDurableObject(env.ROOM.getByName(code), (instance) => {
    const room = (instance as unknown as { room: { game: Game } }).room
    room.game.players.forEach((player, seat) => {
      player.hole = parseCards(holes[seat])
    })
    room.game.deck = parseCards(deck)
  })
}

/** Long enough for the close of a socket to be seen by the object. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

test('a seat holding chips belongs to the player in it, not to whoever asks next', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')
  await roomAt('seats')

  const owner = await open(alice.body.token, 'seats')
  expect((await until(owner, () => true)).state?.seat).toBeNull()
  owner.send({ type: 'join', seat: 3 })
  expect((await until(owner, (m) => m.state?.seat === 3)).state).toMatchObject({ holeCards: [] })

  // A closed socket leaves the seat behind. That must not hand the cards in it
  // to the next person who asks for the same seat.
  owner.socket.close()
  await settled()

  const intruder = await open(bob.body.token, 'seats')
  await until(intruder, (m) => m.type === 'state')
  intruder.send({ type: 'join', seat: 3 })
  expect(await until(intruder, (m) => m.type !== 'state')).toEqual({
    type: 'error',
    code: 'seat_taken',
  })

  // The player who holds it comes back on a new socket and lands on the seat.
  const again = await open(alice.body.token, 'seats')
  expect((await until(again, () => true)).state).toMatchObject({ seat: 3 })
})

test(
  'a seat starts a hand and it plays through to the showdown',
  async () => {
    const alice = await register('Alice')
    const bob = await register('Bob')
    await roomAt('hand')

    const table: Client[] = []
    for (const [seat, account] of [alice, bob].entries()) {
      const client = await open(account.body.token, 'hand')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // The room deals no first hand of its own: the table is waiting until one of
    // its seats asks, and the hand that starts it is the answer to that.
    const asked = table[0].log.length
    table[0].send({ type: 'dealer', action: 'deal' })
    const dealt = await until(table[0], (m) => m.state?.phase === 'preflop', asked)
    expect(dealt.state?.isTurn).toBe(true)
    // Heads-up the button is the small blind, so it owes the other 10 to call.
    expect(dealt.state?.callAmount).toBe(10)

    const hands = [] as Card[][]
    for (const client of table) {
      const state = await until(client, (m) => m.state?.phase === 'preflop')
      expect(state.state?.holeCards).toHaveLength(2)
      hands.push(state.state?.holeCards as Card[])
    }
    const dealtCards = hands.flat().map((card) => `${card.rank}${card.suit}`)
    expect(new Set(dealtCards).size).toBe(dealtCards.length)

    // Heads-up: the button is the small blind and acts first before the flop,
    // and the other player is first after it.
    expect(await act(table[0], { action: 'call' })).toMatchObject({ phase: 'preflop' })
    // The big blind takes its option, which closes preflop, and from then on the
    // player left of the button acts first on every street.
    expect((await act(table[1], { action: 'check' })).phase).toBe('flop')
    const streets = ['flop', 'turn', 'river'] as const
    for (const [index, phase] of streets.entries()) {
      expect((await act(table[1], { action: 'check' })).phase).toBe(phase)
      const closed = streets[index + 1] ?? 'showdown'
      expect((await act(table[0], { action: 'check' })).phase).toBe(closed)
    }

    // Neither player was ever sent the other's cards.
    for (const [seat, client] of table.entries()) {
      const foreign = hands
        .filter((_, other) => other !== seat)
        .flat()
        .map((card) => `"rank":${card.rank},"suit":"${card.suit}"`)
      for (const message of client.log) {
        if (message.type !== 'state') continue
        const body = JSON.stringify(message.state?.holeCards)
        for (const signature of foreign) expect(body).not.toContain(signature)
      }
    }
  },
  30000,
)

test(
  'a dealerless room is dealt, opened and dealt again with nobody holding the board',
  async () => {
    const host = await register('Host')
    const code = await newRoom(host.body.token, {
      smallBlind: 5,
      bigBlind: 10,
      seats: 2,
      mode: 'dealerless',
    })

    // Two phones and no board: the room is the table that runs itself, and every
    // seat can read that off its own snapshot — no phone is ever sent the board.
    const table: Client[] = []
    for (const [seat, player] of [await guest(), await guest()].entries()) {
      const client = await open(player.token, code)
      expect((await until(client, (m) => m.type === 'state')).state).toMatchObject({
        hasDealer: false,
        dealer: null,
      })
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // Seated, both phones are offered the one move a seat holds: the deal of the
    // room's first hand. Nothing is dealt until one of them takes it.
    for (const client of table) {
      expect((await until(client, (m) => m.state?.dealer?.canDeal === true)).state?.dealer).toEqual({
        canDeal: true,
      })
    }
    const marks = table.map((client) => client.log.length)
    table[0].send({ type: 'dealer', action: 'deal' })

    const dealt = await until(table[0], (m) => m.state?.phase === 'preflop', marks[0])
    expect(dealt.state?.isTurn).toBe(true)
    // Heads-up the button is the small blind, so it owes the other 5 to call.
    expect(dealt.state?.callAmount).toBe(5)
    for (const [index, client] of table.entries()) {
      const state = await until(client, (m) => m.state?.phase === 'preflop', marks[index])
      expect(state.state?.holeCards).toHaveLength(2)
    }

    // Preflop closes on the players' own actions, and the flop is on the felt by
    // the time the check is answered: there is no screen to open it for them.
    expect(await act(table[0], { action: 'call' })).toMatchObject({ phase: 'preflop' })
    const flop = await act(table[1], { action: 'check' })
    expect(flop.phase).toBe('flop')
    expect(flop.community).toHaveLength(3)

    // The board is the table's, so every phone is sent the same three cards.
    for (const client of table) {
      expect((await until(client, (m) => m.state?.phase === 'flop')).state?.community).toEqual(
        flop.community,
      )
    }

    // The rest of the hand runs on the players' checks and settles: left of the
    // button is first on every street after the flop.
    for (const closed of ['turn', 'river', 'showdown'] as const) {
      await act(table[1], { action: 'check' })
      expect((await act(table[0], { action: 'check' })).phase).toBe(closed)
    }
    const settled = await until(table[0], (m) => m.state?.phase === 'showdown')
    expect(settled.state?.community).toHaveLength(5)

    // The hands were compared, but nobody has shown a card yet: the room is
    // running the hand's open sequence. There is no deal to count down to, and
    // no seat is offered the next hand — the result is not read, and the deal
    // would take the table past it. Nothing is all-in, so the room has no beat
    // of its own to wake for either: the button is the screens' own clock.
    expect(settled.state?.showdown).toMatchObject({ revealed: false })
    expect(settled.state?.nextDeal).toBeNull()
    expect((await armedAt(code)) - Date.now()).toBeGreaterThan(60_000)

    // The button appears a second after the action ended, and a press before
    // that is refused: the test waits the beat a player would.
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    // Both seats turn their hands up, and the room starts the result's clock.
    const openings = table.map((client) => client.log.length)
    for (const client of table) client.send({ type: 'showdown', action: 'open' })
    const decided = await until(table[0], (m) => m.state?.showdown?.resultAt != null, openings[0])
    expect(decided.state?.showdown?.opened).toEqual([true, true])

    // Three seconds later the room reads it, and the result is the table's.
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 3_500)
      await runInDurableObject(env.ROOM.getByName(code), (room) => room.alarm())
    } finally {
      vi.useRealTimers()
    }
    const read = await Promise.all(
      table.map((client, seat) =>
        until(client, (m) => m.state?.showdown?.revealed === true, openings[seat]),
      ),
    ).then((messages) => messages.map((message) => message.state))
    // The room's next wake is its idle TTL again, and one seat holds the deal.
    expect((await armedAt(code)) - Date.now()).toBeGreaterThan(60_000)
    const winner = read.findIndex((state) => state?.dealer?.canDeal === true)
    expect(read.filter((state) => state?.dealer?.canDeal === true)).toHaveLength(1)
    expect(read.map((state) => state?.handCategory !== null)).toEqual([true, true])
    const other = 1 - winner
    const refused = table[other].log.length
    table[other].send({ type: 'dealer', action: 'deal' })
    expect(await until(table[other], (m) => m.type === 'error', refused)).toEqual({
      type: 'error',
      code: 'not_dealer',
    })

    // The winning seat presses, and that press is what deals the next hand.
    const settledMark = table[0].log.length
    table[winner].send({ type: 'dealer', action: 'deal' })
    const next = await until(
      table[0],
      (m) => m.state?.phase === 'preflop' && m.state.community.length === 0,
      settledMark,
    )
    expect(next.state?.holeCards).toHaveLength(2)

    // The board's snapshot never reached them: they were players the whole time.
    for (const client of table) {
      expect(JSON.stringify(client.log)).not.toContain('dealer_state')
    }
  },
  30000,
)

test(
  'the room deals the next hand at the end of the wait it sent',
  async () => {
    const alice = await register('Alice')
    const bob = await register('Bob')
    await roomAt('countdown')
    const table: Client[] = []
    for (const [seat, account] of [alice, bob].entries()) {
      const client = await open(account.body.token, 'countdown')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // The room deals no first hand itself: a seat starts it. This one is won on a
    // fold, so the room deals the next hand on its own — and says when: the two
    // ends of that wait ride on the state every phone is sent.
    table[0].send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')
    const folded = await act(table[0], { action: 'fold' })
    const wait = folded.nextDeal as { since: number; at: number } | null
    if (wait === null) throw new Error('the room sent no wait to the next hand')
    expect(wait.at).toBeGreaterThan(wait.since)

    // The end of the wait it sent is the alarm the room deals on: the phone is
    // told the moment the room has already armed, so the hand arrives when the
    // wait says it will.
    expect(await armedAt('countdown')).toBe(wait.at)
    const mark = table[0].log.length
    const next = await until(table[0], (m) => m.state?.phase === 'preflop', mark)
    expect(next.state?.holeCards).toHaveLength(2)
    expect(Date.now()).toBeGreaterThanOrEqual(wait.at)
  },
  30000,
)

test('a dealerless room has no board to ask for', async () => {
  const host = await register('Host')
  const alice = await register('Alice')
  const code = await newRoom(host.body.token, {
    smallBlind: 5,
    bigBlind: 10,
    seats: 2,
    mode: 'dealerless',
  })

  // The account that made the room asks for the dealer's view and is answered as
  // the player it is: there is no dealer for the board to belong to.
  const board = await open(host.body.token, code, 'dealer')
  const first = await until(board, () => true)
  expect(first.type).toBe('state')
  expect(first.state).toMatchObject({ hasDealer: false, dealer: null, seat: null })

  // Nothing may be asked of a dealer that does not exist.
  board.send({ type: 'dealer', action: 'deal' })
  expect(await until(board, (m) => m.type === 'error')).toEqual({
    type: 'error',
    code: 'not_dealer',
  })

  // A seat of a dealerless room is offered the first deal and nothing else — and
  // one player is not a hand, so what it is offered is the answer "not yet".
  const player = await open(alice.body.token, code)
  await until(player, (m) => m.type === 'state')
  player.send({ type: 'join', seat: 0 })
  expect((await until(player, (m) => m.state?.seat === 0)).state).toMatchObject({
    dealer: { canDeal: false },
    hasDealer: false,
  })
})

test('a taken seat is refused, and the next one round the table is taken instead', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')
  await roomAt('fallback')

  const first = await open(alice.body.token, 'fallback')
  await until(first, (m) => m.type === 'state')
  first.send({ type: 'join', seat: 0 })
  await until(first, (m) => m.state?.seat === 0)

  const second = await open(bob.body.token, 'fallback')
  await until(second, (m) => m.type === 'state')
  second.send({ type: 'join', seat: 0 })
  // The word the screen acts on: it is the wire's, and it means "try the next".
  expect(await until(second, (m) => m.type !== 'state')).toEqual({
    type: 'error',
    code: 'seat_taken',
  })

  second.send({ type: 'join', seat: 1 })
  expect((await until(second, (m) => m.state?.seat === 1)).state).toMatchObject({ seat: 1 })
})

test('two phones pressing the same seat at once leave one player in it', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')
  await roomAt('concurrent')

  const first = await open(alice.body.token, 'concurrent')
  const second = await open(bob.body.token, 'concurrent')
  await until(first, (m) => m.type === 'state')
  await until(second, (m) => m.type === 'state')

  // Both requests go out before either is answered: the object reads one
  // message at a time, so the second of them arrives at a seat already held.
  first.send({ type: 'join', seat: 2 })
  second.send({ type: 'join', seat: 2 })

  const answers = await Promise.all([
    until(first, (m) => m.type === 'error' || m.state?.seat === 2),
    until(second, (m) => m.type === 'error' || m.state?.seat === 2),
  ])
  const sat = answers.filter((m) => m.type !== 'error')
  const refused = answers.filter((m) => m.type === 'error')
  expect(sat).toHaveLength(1)
  expect(refused).toHaveLength(1)
  expect(refused[0]).toEqual({ type: 'error', code: 'seat_taken' })
  expect(first.log.some((m) => m.state?.seat === 2) || second.log.some((m) => m.state?.seat === 2)).toBe(
    true,
  )
})

test('a full table refuses every seat it has', async () => {
  const abc = [await register('Alice'), await register('Bob'), await register('Carol')]
  // The room's owner takes no seat in this test, so the two seats belong to
  // the players.
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })

  // Two players take the two seats, so the room is full.
  const seated: Client[] = []
  for (const [seat, account] of abc.slice(0, 2).entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    seated.push(client)
  }

  // The third asks for every seat the state names, and every one of them is
  // refused: the chooser draws them as taken and the sit button is off.
  const last = await open(abc[2].body.token, code)
  const first = await until(last, (m) => m.type === 'state')
  expect(first.state?.seats).toBe(2)

  let cursor = last.log.length
  const refusals: string[] = []
  const seats = first.state?.seats as number
  for (let seat = 0; seat < seats; seat += 1) {
    last.send({ type: 'join', seat })
    const refusal = await until(last, (m) => m.type !== 'state', cursor)
    cursor = last.log.length
    expect(refusal.type).toBe('error')
    refusals.push(refusal.code as string)
  }
  // Both seats said no, and the chooser never asks about a third.
  expect(refusals).toEqual(['seat_taken', 'seat_taken'])
}, 30000)

test('one connection cannot flood a room with messages', async () => {
  const player = await register('Alice')
  await roomAt('flood')
  const client = await open(player.body.token, 'flood')
  await until(client, (m) => m.type === 'state')

  // Every message the room reads is answered: an action from a seat nobody is in
  // is refused, so the refusals are what count the messages that got through.
  const refusals = (from: number) =>
    client.log.slice(from).filter((message) => message.type === 'error').length
  const mark = client.log.length
  const sent = MESSAGE_LIMIT * 3
  for (let message = 0; message < sent; message += 1) {
    client.send({ type: 'action', action: 'check' })
  }

  await until(
    client,
    () => refusals(mark) >= MESSAGE_LIMIT,
    mark,
    'the room to spend the allowance',
  )
  await settled()
  // The flood behind the allowance is not read at all: three times the limit went
  // up the socket and the room answered one limit's worth of them.
  expect(refusals(mark)).toBe(MESSAGE_LIMIT)

  // The window slides: the connection is read again on the other side of it, so
  // what the allowance silences is a flood and not a phone.
  await new Promise((resolve) => setTimeout(resolve, 1_100))
  const back = client.log.length
  client.send({ type: 'join', seat: 0 })
  expect((await until(client, (m) => m.state?.seat === 0, back)).state?.seat).toBe(0)
}, 30000)

test('a guest comes back to the seat they left when the page reloads', async () => {
  const player = await guest()
  await roomAt('guest-seat')

  const first = await open(player.token, 'guest-seat')
  await until(first, (m) => m.type === 'state')
  first.send({ type: 'join', seat: 2 })
  await until(first, (m) => m.state?.seat === 2)

  // A reload is a new socket carrying the token this browser kept.
  const reloaded = await open(player.token, 'guest-seat')
  expect((await until(reloaded, (m) => m.type === 'state')).state?.seat).toBe(2)
})

test(
  'two guests with no accounts are dealt a hand and play it',
  async () => {
    const guests = [await guest(), await guest()]
    await roomAt('guests')

    const table: Client[] = []
    for (const [seat, player] of guests.entries()) {
      const client = await open(player.token, 'guests')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // The first hand is a seat's to start, and a guest's seat starts it as
    // readily as an account's: nothing about a player comes from D1, so the room
    // deals to two players who never signed in exactly as it deals to two who did.
    const asked = table[0].log.length
    table[0].send({ type: 'dealer', action: 'deal' })
    const dealt = (m: Wire) => m.state?.phase === 'preflop'
    expect((await until(table[0], dealt, asked)).state?.isTurn).toBe(true)
    for (const client of table) {
      expect((await until(client, dealt)).state?.holeCards).toHaveLength(2)
    }

    expect((await act(table[0], { action: 'call' })).phase).toBe('preflop')
    expect((await act(table[1], { action: 'check' })).phase).toBe('flop')
  },
  30000,
)

/**
 * A room made through the API with its dealer's board connected and `players`
 * guests seated, seats numbered from 0. Nothing is dealt yet, and nothing will be
 * until the board presses: a room's first hand is a person's to deal in either
 * mode (issue #252), so a test that wants one sends the board its `deal`.
 */
async function dealerTable(
  players: number,
  seats = players,
): Promise<{
  code: string
  dealer: Client<DealerWire>
  table: Client[]
}> {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  const guests = await Promise.all(Array.from({ length: players }, guest))
  for (const [seat, player] of guests.entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  return { code, dealer, table }
}

/** The ms between two instants, for the waits a test measures rather than guesses. */
const since = (from: number) => Date.now() - from

/** When the room has decided to wake itself: the alarm standing on its storage. */
async function armedAt(code: string): Promise<number> {
  const stub = env.ROOM.getByName(code)
  const alarm = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
  expect(alarm).not.toBeNull()
  return alarm as number
}

/** The game as the room has stored it: what its own timer would deal from. */
async function storedGame(code: string): Promise<{ phase: string; hand: number }> {
  const stub = env.ROOM.getByName(code)
  const room = (await runInDurableObject(stub, (_room, state) =>
    state.storage.get('room'),
  )) as { game: { phase: string; hand: number } }
  return room.game
}

test(
  'a room made deals its own first hand with a dealer, and waits for a seat without one',
  async () => {
    const host = await register('Host')
    // The two ways a table is run: the dealer's screen, and the phones alone.
    for (const mode of ['dealer', 'dealerless'] as const) {
      const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2, mode })
      // Where a room with a dealer keeps its board; a dealerless room's creator
      // opens the shared link and is a player like any other.
      const board = mode === 'dealer' ? await open<DealerWire>(host.body.token, code, 'dealer') : null
      if (board !== null) await until(board, (m) => m.type === 'dealer_state')

      const table: Client[] = []
      for (const [seat, player] of [await guest(), await guest()].entries()) {
        const client = await open(player.token, code)
        await until(client, (m) => m.type === 'state')
        client.send({ type: 'join', seat })
        await until(client, (m) => m.state?.seat === seat)
        table.push(client)
      }

      // Two players are seated, so a hand could be dealt — but the first hand is
      // never the room's own, in either mode (issue #252): the timer coming round
      // deals nothing until a person has asked for it.
      const stub = env.ROOM.getByName(code)
      vi.useFakeTimers({ toFake: ['Date'] })
      try {
        vi.setSystemTime(Date.now() + 6_000)
        await runInDurableObject(stub, (room) => room.alarm())
      } finally {
        vi.useRealTimers()
      }
      expect(await storedGame(code)).toMatchObject({ phase: 'waiting', hand: 0 })

      // Where the press is: the board in a room with a dealer, and any seat's own
      // screen in a room with none.
      if (board !== null) {
        const dealt = await until(board, (m) => m.state?.canDeal === true)
        expect(dealt.type).toBe('dealer_state')
        board.send({ type: 'dealer', action: 'deal' })
        expect(await storedGame(code)).toMatchObject({ phase: 'preflop', hand: 1 })
        continue
      }
      table[0].send({ type: 'dealer', action: 'deal' })
      const dealt = await until(table[0], (m) => m.state?.phase === 'preflop')
      expect(dealt.state?.holeCards).toHaveLength(2)
    }
  },
  30_000,
)

test('the room creator’s view is decided by the connection, not by the account', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })

  // The dealer's screen asks for the table.
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  expect(await until(dealer, () => true)).toMatchObject({
    type: 'dealer_state',
    state: { roomId: code, phase: 'waiting', players: [], community: [], canDeal: false },
  })

  // The same account opening the shared link is a player's, and it takes a seat
  // like anybody: the room deals by hand either way.
  const phone = await open(host.body.token, code)
  expect((await until(phone, () => true)).type).toBe('state')
  phone.send({ type: 'join', seat: 0 })
  expect((await until(phone, (m) => m.state?.seat === 0)).state).toMatchObject({ seat: 0 })

  // A reconnect lands on the same branch on whichever screen it opens.
  const again = await open<DealerWire>(host.body.token, code, 'dealer')
  expect((await until(again, () => true)).type).toBe('dealer_state')
  const back = await open(host.body.token, code)
  expect((await until(back, (m) => m.type === 'state')).state?.seat).toBe(0)
})

test('a player who asks for the dealer’s view is still a player', async () => {
  const host = await register('Host')
  const alice = await register('Alice')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })

  // Alice sits first, on a plain connection. The board's address carries no
  // seat of its own — it belongs to whoever the room's dealer is.
  const phone = await open(alice.body.token, code)
  phone.send({ type: 'join', seat: 0 })
  expect((await until(phone, (m) => m.state?.seat === 0)).state?.seat).toBe(0)

  // Asking for the dealer's view does not take the seat with it: the view
  // decides which snapshot a connection is sent, and a player's seat follows
  // the account, not the view.
  const dealerView = await open(alice.body.token, code, 'dealer')
  const first = await until(dealerView, () => true)
  expect(first.type).toBe('state')
  expect((first as { state?: WireState }).state?.seat).toBe(0)

  // The view decides which snapshot a connection is sent, not what it may do:
  // the dealer's authority stays with the account.
  dealerView.send({ type: 'dealer', action: 'deal' })
  const refused = await until(dealerView, (m) => m.type === 'error')
  expect(refused).toEqual({ type: 'error', code: 'not_dealer' })

  // The seat follows the account on this connection too, so asking for another
  // seat is refused the way it is for any seated player — the not_dealer answer
  // is the one before it, read from a mark past it.
  dealerView.send({ type: 'join', seat: 1 })
  const second = await until(dealerView, (m) => m.type === 'error', dealerView.log.indexOf(refused) + 1)
  expect(second).toEqual({ type: 'error', code: 'seat_taken' })
})

test(
  'the dealer’s own seat is offered nothing to press, and its asks still count',
  async () => {
    const host = await register('Host')
    const alice = await register('Alice')
    const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    await until(dealer, (m) => m.type === 'dealer_state')

    // One account, two connections: the board, and the shared link it will sit
    // down on. No seat of a room with a dealer is offered a press (issue #252) —
    // the board deals the first hand, and the room opens every street — so the
    // seated account is told nothing, seated before the guests or after them.
    const phone = await open(host.body.token, code)
    expect((await until(phone, (m) => m.type === 'state')).state?.dealer).toBeNull()
    phone.send({ type: 'join', seat: 0 })
    expect((await until(phone, (m) => m.state?.seat === 0)).state?.dealer).toBeNull()

    const mark = phone.log.length
    const player = await open(alice.body.token, code)
    await until(player, (m) => m.type === 'state')
    player.send({ type: 'join', seat: 1 })
    expect((await until(player, (m) => m.state?.seat === 1)).state?.dealer).toBeNull()
    // Two players are seated and the board is the one holding the press.
    expect((await until(phone, (m) => m.type === 'state', mark)).state?.dealer).toBeNull()
    expect((await until(dealer, (m) => m.state?.canDeal === true)).state?.canDeal).toBe(true)

    // What the flags never offered is still the account's to ask for: the room
    // decides by the account, so the shared-link connection deals the first hand
    // and the board is where it is pressed.
    phone.send({ type: 'dealer', action: 'deal' })
    const dealt = await until(phone, (m) => m.state?.phase === 'preflop')
    expect(dealt.state?.holeCards).toHaveLength(2)
    expect(dealt.state?.dealer).toBeNull()
    await until(dealer, (m) => m.state?.phase === 'preflop')

    // Preflop closes on the players' own actions, and the street opens on the
    // room's own beat rather than on anybody's press (issue #252).
    await act(phone, { action: 'call' })
    expect((await act(player, { action: 'check' })).phase).toBe('preflop')
    expect((await until(phone, (m) => m.state?.phase === 'flop')).state?.community).toHaveLength(3)
    expect((await until(phone, (m) => m.state?.dealer === null)).state?.dealer).toBeNull()
  },
  30_000,
)

test('only the dealer deals and opens, and a player who asks is refused', async () => {
  const host = await register('Host')
  const alice = await register('Alice')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const player = await open(alice.body.token, code)
  await until(player, (m) => m.type === 'state')
  player.send({ type: 'join', seat: 0 })
  await until(player, (m) => m.state?.seat === 0)

  for (const action of ['deal', 'reveal']) {
    const mark = player.log.length
    player.send({ type: 'dealer', action })
    expect(await until(player, (m) => m.type === 'error', mark)).toEqual({
      type: 'error',
      code: 'not_dealer',
    })
  }

  // The dealer's own socket is the only one that is listened to, and an action
  // nobody defined is not one of its two moves.
  dealer.send({ type: 'dealer', action: 'flip' })
  expect(await until(dealer, (m) => m.type === 'error')).toEqual({
    type: 'error',
    code: 'invalid_message',
  })
})

test('a room with a dealer waits for the board’s first hand, and arms the street after it', async () => {
  const { code, dealer, table } = await dealerTable(2)

  // Two players are seated and nothing is counting a deal: the first hand is a
  // person's press (issue #252), and the board is the person. What the room's own
  // alarm holds is the idle clock that ends a room nothing happens in.
  expect((await armedAt(code)) - Date.now()).toBeGreaterThan(5_000)

  // The board deals it, and from then on what is armed is the opening of the
  // street the betting closes, a shorter wait.
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')
  await act(table[0], { action: 'call' })
  await act(table[1], { action: 'check' })
  const revealArmed = await armedAt(code)
  expect(revealArmed - Date.now()).toBeGreaterThan(1_000)
  expect(revealArmed - Date.now()).toBeLessThanOrEqual(2_000)
}, 30_000)

test(
  'the room opens each street by itself, and every player is sent the board',
  async () => {
    const { code, dealer, table } = await dealerTable(2)

    // The board deals the first hand — the one press a room with a dealer leaves
    // to a person (issue #252) — and what is dealt is what both seats are sent.
    await until(dealer, (m) => m.state?.canDeal === true)
    const playerMarks = table.map((client) => client.log.length)
    dealer.send({ type: 'dealer', action: 'deal' })
    await Promise.all(
      table.map((client, seat) =>
        until(client, (m) => m.state?.phase === 'preflop', playerMarks[seat]),
      ),
    )
    expect((await until(dealer, (m) => m.state?.phase === 'preflop')).state?.community).toEqual([])

    // Preflop closes on the players' action. The flop is not on the felt the
    // same instant: the room opens it a moment later, so the chips that just
    // went in can be read before the cards land.
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })
    const closedAt = Date.now()
    expect((await until(dealer, (m) => m.state?.awaitingReveal === true)).state?.community).toEqual(
      [],
    )

    const streets = [
      { phase: 'flop', cards: 3 },
      { phase: 'turn', cards: 4 },
      { phase: 'river', cards: 5 },
    ]
    for (const street of streets) {
      const dealerMark = dealer.log.length
      const marks = table.map((client) => client.log.length)

      // Nobody asks for this one: the room opens it on its own, a moment after
      // the street before it closed.
      const opened = await until(
        dealer,
        (m) => m.state?.phase === street.phase && m.state.awaitingReveal === false,
        dealerMark,
      )
      const board = opened.state as DealerWireState
      expect(board.community).toHaveLength(street.cards)
      if (street.phase === 'flop') {
        // The one wait that is measured rather than assumed: the flop waited.
        expect(since(closedAt)).toBeGreaterThan(1_000)
      }

      // What the room opens is what every player is then playing on.
      for (const [seat, client] of table.entries()) {
        const state = await until(client, (m) => m.state?.phase === street.phase, marks[seat])
        expect(state.state?.community).toEqual(board.community)
      }

      if (street.phase !== 'river') {
        // Left of the button acts first on every street after the flop.
        await act(table[1], { action: 'check' })
        await act(table[0], { action: 'check' })
      }
    }

    // The river's betting settled the hand, on the board the room opened.
    await act(table[1], { action: 'check' })
    await act(table[0], { action: 'check' })
    const settled = await until(dealer, (m) => m.state?.phase === 'showdown')
    expect(settled.state?.community).toHaveLength(5)
    expect(settled.state?.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(20)
    // Both players checked the river to the end, so the hands were read: this is
    // the hand the room leaves to the dealer.
    expect(settled.state?.wentToShowdown).toBe(true)

    // Longer than the room's own deal waits, and the hand on the table is still
    // the one it read.
    const settledMark = dealer.log.length
    await new Promise((resolve) => setTimeout(resolve, 6_500))
    expect(dealer.log.slice(settledMark).some((m) => m.state?.phase === 'preflop')).toBe(false)

    // The hand is still the table's until the cards are read, and the board's own
    // deal waits for that like a seat's: the sequence is not skipped by pressing.
    const boardMark = dealer.log.length
    const hands = table.map((client) => client.log.length)
    for (const client of table) client.send({ type: 'showdown', action: 'open' })
    await until(
      dealer,
      (m) => m.state !== undefined && m.state.players.every((player) => player.handCategory !== null),
      boardMark,
    )
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 3_500)
      await runInDurableObject(env.ROOM.getByName(code), (room) => room.alarm())
    } finally {
      vi.useRealTimers()
    }
    await Promise.all(
      table.map((client, seat) =>
        until(client, (m) => m.state?.showdown?.revealed === true, hands[seat]),
      ),
    )

    // The button deals it, and what it deals is a fresh hand.
    dealer.send({ type: 'dealer', action: 'deal' })
    const dealt = await until(dealer, (m) => m.state?.phase === 'preflop', settledMark)
    expect(dealt.state?.hand).toBe(2)
    expect(dealt.state?.wentToShowdown).toBe(false)

    // The dealer's own snapshot never reaches a player's socket: the board is
    // public and rides in the player's state, the dealer's view of the table is
    // not.
    for (const client of table) {
      expect(JSON.stringify(client.log)).not.toContain('dealer_state')
    }
  },
  30_000,
)

test(
  'a hand won on a fold is dealt again by the room, and a hand the dealer deals is not dealt twice',
  async () => {
    const { dealer, table } = await dealerTable(2)

    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(dealer, (m) => m.state?.phase === 'preflop')
    const firstMark = dealer.log.length

    // Heads-up the button posts the small blind and acts first before the flop:
    // folding leaves one player in, so the hand ends without a showdown.
    await act(table[0], { action: 'fold' })
    const settledAt = Date.now()
    const settled = await until(dealer, (m) => m.state?.phase === 'showdown', firstMark)
    expect(settled.state?.wentToShowdown).toBe(false)

    // Nobody presses anything, and the room deals the next hand itself — after
    // a wait long enough to read what happened, and only once.
    const dealt = await until(dealer, (m) => m.state?.phase === 'preflop', firstMark)
    expect(since(settledAt)).toBeGreaterThan(1_000)
    expect(dealt.state?.hand).toBe(2)

    // The second hand ends the same way, and this time the dealer deals it by
    // hand before the room's own wait is out: one hand is dealt, not two.
    const secondMark = dealer.log.length
    await act(table[1], { action: 'fold' })
    await until(dealer, (m) => m.state?.phase === 'showdown', secondMark)
    const thirdMark = dealer.log.length
    dealer.send({ type: 'dealer', action: 'deal' })
    const third = await until(dealer, (m) => m.state?.phase === 'preflop', thirdMark)
    expect(third.state?.hand).toBe(3)

    await new Promise((resolve) => setTimeout(resolve, 6_000))
    expect(
      dealer.log.slice(thirdMark).filter((m) => m.state?.phase === 'preflop'),
    ).toHaveLength(1)
  },
  30_000,
)

test(
  'an all-in board comes out one street for each opening, and the hands are read on it',
  async () => {
    const { code, dealer, table } = await dealerTable(2)

    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(dealer, (m) => m.state?.phase === 'preflop')

    // All in before the flop: nobody has chips behind, so the board is dealt out
    // without betting — one street for each opening, as when the dealer opened
    // them by hand.
    await act(table[0], { action: 'allin' })
    await act(table[1], { action: 'allin' })
    // The river's opening is the one that settles the hand: with nobody left to
    // act, the last street and the result arrive as the same message. That
    // message is the wait rather than the showdown when one seat is all the room
    // has to deal to (issue #238), so the last street may arrive as either.
    const streets = [
      { phases: ['flop'], cards: 3 },
      { phases: ['turn'], cards: 4 },
      { phases: ['showdown', 'waiting'], cards: 5 },
    ]
    let mark = dealer.log.length
    let last: DealerWire | undefined
    for (const street of streets) {
      const opened = await until(
        dealer,
        (m) => m.state !== undefined && street.phases.includes(m.state.phase),
        mark,
      )
      mark = dealer.log.length
      // One street for each opening: the board is never all five at once.
      expect(opened.state?.community).toHaveLength(street.cards)
      last = opened
    }

    // Both players were still in, so the hands were read against the board the
    // room dealt out — but not yet: the all-in seats are the room's own to turn
    // up, one beat after the action ended, and until then the board keeps the
    // hand's own stacks and deals nothing.
    expect(last?.state?.wentToShowdown).toBe(true)
    expect(last?.state?.canDeal).toBe(false)

    // A second later the room turns the all-in hands up on its own, and reads
    // the result with them: nobody chose to show, so nothing waits three seconds
    // for them.
    const readAt = dealer.log.length
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 1_500)
      await runInDurableObject(env.ROOM.getByName(code), (room) => room.alarm())
    } finally {
      vi.useRealTimers()
    }
    const read = await until(
      dealer,
      (m) => m.state?.wentToShowdown === true && m.state.players.some((p) => p.handCategory !== null),
      readAt,
    )
    // Heads-up all in usually ends with one stack taking the other, and then there
    // is nobody left to deal to. The board is dealt at random, so it can also
    // split the pot and leave both seats funded — and the room's answer has to be
    // whatever the stacks it just paid say it is.
    const funded = (read.state?.players ?? []).filter((player) => player.stack > 0).length
    expect(read.state?.canDeal).toBe(funded >= 2)
  },
  30_000,
)

test(
  'the dealer can still open a street by hand, and the room does not open it again',
  async () => {
    const { dealer, table } = await dealerTable(2)

    // The board deals the first hand, and it is the board's only deal.
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    const first = await until(dealer, (m) => m.state?.phase === 'preflop')
    expect(first.state?.hand).toBe(1)
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })

    // The street waits two seconds; the dealer opens it sooner, and the opening
    // the room had standing for that street is not made on top of it.
    const mark = dealer.log.length
    dealer.send({ type: 'dealer', action: 'reveal' })
    const opened = await until(dealer, (m) => m.state?.phase === 'flop', mark)
    expect(opened.state?.community).toHaveLength(3)

    dealer.send({ type: 'dealer', action: 'reveal' })
    expect(await until(dealer, (m) => m.type === 'error', mark)).toEqual({
      type: 'error',
      code: 'nothing_to_reveal',
    })
    await new Promise((resolve) => setTimeout(resolve, 2_500))
    expect(
      dealer.log.slice(mark).filter((m) => m.state?.community.length === 3),
    ).toHaveLength(1)
  },
  30_000,
)


test(
  'a seat holding a hand is refused a step away, and comes back to the big blind',
  async () => {
    const { dealer, table } = await dealerTable(3)
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    expect((await until(table[0], (m) => m.state?.phase === 'preflop')).state?.isTurn).toBe(true)

    // The button acts first three-handed, and it is holding a hand: stepping away
    // is refused rather than folding it for the player.
    const refused = table[0].log.length
    table[0].send({ type: 'away', away: true })
    expect(await until(table[0], (m) => m.type === 'error', refused)).toEqual({
      type: 'error',
      code: 'in_hand',
    })
    // Nothing of the hand moved: the seat still holds its cards and the turn.
    const last = table[0].log.filter((m) => m.state !== undefined).at(-1)?.state
    expect(last?.holeCards).toHaveLength(2)
    expect(last?.isTurn).toBe(true)

    // Folded, the seat has nothing left in this hand to wait for, so it may go.
    await act(table[0], { action: 'fold' })
    const steps = table[0].log.length
    table[0].send({ type: 'away', away: true })
    expect((await until(table[0], (m) => m.state?.away === true, steps)).state).toMatchObject({
      seat: 0,
      away: true,
    })

    // The next hand is dealt without it, and the seat is sent no cards.
    await act(table[1], { action: 'fold' })
    const second = table[0].log.length
    dealer.send({ type: 'dealer', action: 'deal' })
    const satOut = await until(table[0], (m) => m.state?.phase === 'preflop', second)
    expect(satOut.state).toMatchObject({ away: true, holeCards: [] })

    // Coming back during that hand is the flag and the wait for the big blind:
    // the seat is at the table and is dealt nothing until it posts one.
    const back = table[0].log.length
    table[0].send({ type: 'away', away: false })
    expect((await until(table[0], (m) => m.state?.away === false, back)).state).toMatchObject({
      away: false,
      waitingForBigBlind: true,
    })

    await act(table[1], { action: 'fold' })
    const third = table[0].log.length
    dealer.send({ type: 'dealer', action: 'deal' })
    const waiting = await until(table[0], (m) => m.state?.phase === 'preflop', third)
    expect(waiting.state).toMatchObject({ waitingForBigBlind: true, holeCards: [] })
  },
  30_000,
)

test(
  'a move asked for during a hand waits for the deal, and the table is told when it is made',
  async () => {
    const { dealer, table } = await dealerTable(3, 4)
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // Seat 0 asks for a seat nobody holds while the hand it is in is running. The
    // answer says it waits, and the seat it is in stays its own until then.
    const asked = table[0].log.length
    table[0].send({ type: 'move', seat: 3 })
    expect(await until(table[0], (m) => m.type === 'move', asked)).toMatchObject({
      type: 'move',
      status: 'pending',
      from: 0,
      to: 3,
    })
    expect((await until(table[0], (m) => m.state?.moveTo === 3, asked)).state).toMatchObject({
      seat: 0,
      moveTo: 3,
    })

    // The deal is where the move is made, and every seat is told: a chair is read
    // across the felt.
    await act(table[0], { action: 'fold' })
    await act(table[1], { action: 'fold' })
    const marks = table.map((client) => client.log.length)
    dealer.send({ type: 'dealer', action: 'deal' })
    expect(await until(table[1], (m) => m.type === 'move_applied', marks[1])).toMatchObject({
      type: 'move_applied',
      from: 0,
      to: 3,
    })
    // The connection follows its account to the new seat: the snapshot it is sent
    // is built for the seat it holds now, with the stack it brought there.
    const moved = await until(table[0], (m) => m.state?.phase === 'preflop', marks[0])
    expect(moved.state).toMatchObject({ seat: 3, moveTo: null, away: false })
    expect(moved.state?.holeCards).toHaveLength(2)
  },
  30_000,
)

test(
  'a move taken back before the deal is not made, and every seat is sent the state again',
  async () => {
    const { dealer, table } = await dealerTable(3, 4)
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // Seat 0 asks for a seat that waits for the deal, then takes it back: the
    // same message with no seat in it.
    table[0].send({ type: 'move', seat: 3 })
    await until(table[0], (m) => m.state?.moveTo === 3)

    const asked = table[0].log.length
    const theirs = table[1].log.length
    table[0].send({ type: 'move', seat: null })
    expect((await until(table[0], (m) => m.state?.moveTo === null, asked)).state).toMatchObject({
      seat: 0,
    })
    // The request is the room's own state, so every seat is sent its own again
    // rather than only the one that asked being answered.
    await until(table[1], (m) => m.type === 'state', theirs)

    // The deal is where the move would have been made, and the seat it would have
    // left stays its own.
    await act(table[0], { action: 'fold' })
    await act(table[1], { action: 'fold' })
    const mark = table[0].log.length
    dealer.send({ type: 'dealer', action: 'deal' })
    const dealt = await until(table[0], (m) => m.state?.phase === 'preflop', mark)
    expect(dealt.state).toMatchObject({ seat: 0, moveTo: null })
    expect(dealt.state?.holeCards).toHaveLength(2)
  },
  30_000,
)

test(
  'a move that waited is cancelled when somebody takes the seat',
  async () => {
    const { code, dealer, table } = await dealerTable(3, 4)
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    const asked = table[0].log.length
    table[0].send({ type: 'move', seat: 3 })
    await until(table[0], (m) => m.type === 'move', asked)

    // A request is not a player at the seat, so somebody else may sit down in it
    // while the hand is running. The deal is where that is found out.
    const late = await guest()
    const fourth = await open(late.token, code)
    await until(fourth, (m) => m.type === 'state')
    fourth.send({ type: 'join', seat: 3 })
    expect((await until(fourth, (m) => m.state?.seat === 3)).state?.seat).toBe(3)

    await act(table[0], { action: 'fold' })
    await act(table[1], { action: 'fold' })
    const mark = table[0].log.length
    dealer.send({ type: 'dealer', action: 'deal' })
    expect(await until(table[0], (m) => m.type === 'move_cancelled', mark)).toMatchObject({
      type: 'move_cancelled',
      from: 0,
      to: 3,
      code: 'seat_taken',
    })
    // The seat it was in is still its own, and the hand it is dealt is there.
    const kept = await until(table[0], (m) => m.state?.phase === 'preflop', mark)
    expect(kept.state).toMatchObject({ seat: 0, moveTo: null })
    expect(kept.state?.holeCards).toHaveLength(2)
  },
  30_000,
)

test('a move asked for between hands is made at once', async () => {
  const { table } = await dealerTable(2, 3)

  // Nothing is dealt yet, so there is nothing for the move to wait for.
  const asked = table[0].log.length
  const seatMate = table[1].log.length
  table[0].send({ type: 'move', seat: 2 })
  expect(await until(table[0], (m) => m.type === 'move', asked)).toMatchObject({
    type: 'move',
    status: 'applied',
    from: 0,
    to: 2,
  })
  // The chair is the table's news here too: the other seat is told, the same way
  // it is told a move that waited for the deal.
  expect(await until(table[1], (m) => m.type === 'move_applied', seatMate)).toMatchObject({
    type: 'move_applied',
    from: 0,
    to: 2,
  })
  expect((await until(table[0], (m) => m.state?.seat === 2, asked)).state).toMatchObject({
    seat: 2,
    moveTo: null,
  })
})

test('a player who leaves gives the seat up at once', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const alice = await register('Alice')
  const first = await open(alice.body.token, code)
  await until(first, (m) => m.type === 'state')
  first.send({ type: 'join', seat: 0 })
  await until(first, (m) => m.state?.seat === 0)
  await until(dealer, (m) => m.state?.players.length === 1)

  // Leaving is not the socket dropping: the seat goes, so the socket that left
  // holds none and the dealer's table does not go on showing them.
  const ownMark = first.log.length
  const dealerMark = dealer.log.length
  first.send({ type: 'leave' })

  expect((await until(first, (m) => m.type === 'state', ownMark)).state?.seat).toBeNull()
  expect((await until(dealer, (m) => m.type === 'dealer_state', dealerMark)).state?.players).toEqual(
    [],
  )

  // And the seat is free rather than held for a reconnect: somebody else takes it.
  const bob = await register('Bob')
  const second = await open(bob.body.token, code)
  await until(second, (m) => m.type === 'state')
  second.send({ type: 'join', seat: 0 })
  expect((await until(second, (m) => m.state?.seat === 0)).state).toMatchObject({ seat: 0 })
})

/**
 * A two-seat room whose big blind is the whole stack, dealt one hand: heads-up
 * both seats are all-in, so the hand cleans exactly one of them out and leaves
 * it waiting on the choice between buying back in and giving the seat up.
 */
async function cleanedOutRoom(): Promise<{
  code: string
  /** The seat that lost the hand: its connection, its account, its number and the
   * state the room settled it on. */
  loser: { client: Client; token: string; seat: number; state: WireState }
}> {
  const host = await register('Host')
  const code = await newRoom(host.body.token, {
    smallBlind: 400,
    bigBlind: 800,
    seats: 2,
    mode: 'dealerless',
  })
  const guests = await Promise.all([guest(), guest()])
  const table: Client[] = []
  for (const [seat, player] of guests.entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }

  // The first hand of a room with no dealer is one of its seats' to start it.
  // Heads-up the button is the small blind, so seat 0 is the one seat left with
  // a decision once the other has posted its whole stack.
  table[0].send({ type: 'dealer', action: 'deal' })
  const dealt = await Promise.all(
    table.map((client) => until(client, (m) => m.state?.phase === 'preflop')),
  )
  expect(dealt.map((message) => message.state?.isTurn)).toEqual([true, false])
  // The cards are pinned so this hand has one seat cleaned out: the room deals
  // and runs the board itself, and a board both seats play (a split pot) leaves
  // nobody busted — the wait this helper ends on would never arrive. Seat 0 makes
  // the straight and seat 1 is the seat that is gone.
  await forceHand(code, ['Ah Kd', '2c 7d'], '2d 3c Th Jh Qs')

  // Both are all-in, so the room deals the board out itself and settles the hand.
  // One seat is left with chips and the other with none: the result is the seat
  // with chips to press on, and the seat with nothing is asked what it wants to do
  // about that on the same screen (`BustedSheet`), as the table and the wait do.
  // The mark is taken before the call, because the answer to it can already be the
  // hand's end.
  const marks = table.map((client) => client.log.length)
  await act(table[0], { action: 'call' })
  // Both seats are all-in, so the room turns the hands up on its own beat a
  // second after the action and reads the result with them. The wait for that
  // beat is the room's alarm, as it is for a phone: the seat is asked once the
  // result has been read, and not before.
  const settledStates = await Promise.all(
    table.map((client, seat) =>
      until(
        client,
        (m) => m.state?.showdown?.revealed === true,
        marks[seat],
        'the all-in hand to be read',
      ),
    ),
  )
  const cleanedAt = settledStates.findIndex((message) => message.state?.stack === 0)
  expect(cleanedAt).toBeGreaterThanOrEqual(0)
  const seat = settledStates[cleanedAt].state?.seat as number
  expect(settledStates[cleanedAt].state).toMatchObject({ busted: true, stack: 0 })
  expect(settledStates[1 - cleanedAt].state?.busted).toBe(false)

  return {
    code,
    loser: {
      client: table[cleanedAt],
      token: guests[cleanedAt].token,
      seat,
      state: settledStates[cleanedAt].state as WireState,
    },
  }
}

test('a cleaned-out seat is asked on the result screen, and buying back in fills the table', async () => {
  const { loser } = await cleanedOutRoom()

  // The hand that took this seat's chips is the one it is reading: the seat that
  // won it is still at the table, so the result stays until that seat presses 続け
  // る, and the seat with nothing is asked on the same screen. Without the question
  // the room would hold a player who is not being asked anything.
  expect(loser.state).toMatchObject({ phase: 'showdown', busted: true, stack: 0 })

  const mark = loser.client.log.length
  loser.client.send({ type: 'revive' })
  const back = await until(loser.client, (m) => m.state?.busted === false, mark)
  // Two players to deal to again, and the result is still the seat that won it to
  // deal on: this seat is back in the rotation for the next hand, not for this one.
  expect(back.state).toMatchObject({ phase: 'showdown', stack: 800 })
})

test('a seat that has been cleaned out buys back in for the room’s own stack', async () => {
  const { loser } = await cleanedOutRoom()

  // The choice is the seat's own, and this is one of its two answers.
  const mark = loser.client.log.length
  loser.client.send({ type: 'revive' })
  const revived = await until(loser.client, (m) => m.state?.busted === false, mark)
  // The stack is the one the room seats everybody with, and the seat is in the
  // rotation again but dealt nothing until the big blind reaches it.
  expect(revived.state).toMatchObject({
    seat: loser.seat,
    stack: 800,
    busted: false,
    waitingForBigBlind: true,
  })
})

test('a cleaned-out seat is kept for its player, who gives it up by leaving', async () => {
  const { code, loser } = await cleanedOutRoom()

  // A dropped phone comes back to the seat it holds — and is not handed a stack
  // for it: the room does not answer the question the seat is waiting on.
  loser.client.socket.close()
  await settled()
  const back = await open(loser.token, code)
  await until(back, (m) => m.type === 'state', 0, 'the snapshot a reconnect is sent')
  back.send({ type: 'join', seat: loser.seat })
  const rejoined = await until(
    back,
    (m) => m.state?.seat === loser.seat,
    0,
    'the seat the dropped phone held',
  )
  expect(rejoined.state).toMatchObject({ busted: true, stack: 0 })

  // Leaving is the other answer: the seat goes back to the table.
  const mark = back.log.length
  back.send({ type: 'leave' })
  expect(
    (await until(back, (m) => m.state?.seat === null, mark, 'the seat given up')).state?.seat,
  ).toBeNull()

  const next = await guest()
  const arriving = await open(next.token, code)
  await until(arriving, (m) => m.type === 'state', 0, 'the snapshot a new phone is sent')
  arriving.send({ type: 'join', seat: loser.seat })
  const seated = await until(
    arriving,
    (m) => m.state?.seat === loser.seat,
    0,
    'a new phone to take the seat that was given up',
  )
  expect(seated.state).toMatchObject({
    seat: loser.seat,
    stack: 800,
  })
})

test('the dealer closing the table tells every player and ends the room', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, account] of [await register('Alice'), await register('Bob')].entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.players.length === 2)

  // Closing the table is the dealer's way out, and the answer is not a seat.
  const marks = table.map((client) => client.log.length)
  const dealerMark = dealer.log.length
  dealer.send({ type: 'dealer', action: 'close' })

  for (const [index, client] of table.entries()) {
    expect(await until(client, (m) => m.type === 'room_closed', marks[index])).toEqual({
      type: 'room_closed',
    })
  }
  expect(await until(dealer, (m) => m.type === 'room_closed', dealerMark)).toEqual({
    type: 'room_closed',
  })

  // The game is gone, and the code is not a table again: a client that kept the
  // address is told what happened instead of being sat down at a new room.
  const stub = env.ROOM.getByName(code)
  const stored = await runInDurableObject(stub, (_room, state) => state.storage.get('room'))
  expect(stored).toBeUndefined()

  const again = await open((await register('Carol')).body.token, code)
  expect(await until(again, (m) => m.type === 'room_closed')).toEqual({ type: 'room_closed' })
})

test('a waiting room is disbanded from a seat, whoever is dealing it', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }

  // A connection that holds no seat is not at this table, so ending it is not
  // its to ask — the button is the waiting screen's, and only a seat sees it.
  const outsider = await open((await guest()).token, code)
  await until(outsider, (m) => m.type === 'state')
  outsider.send({ type: 'dealer', action: 'close' })
  expect(await until(outsider, (m) => m.type === 'error')).toEqual({
    type: 'error',
    code: 'not_dealer',
  })

  // The room waits for people and the seats are the only people at it: the
  // お開きにする on that screen is theirs, and it ends the table for everybody —
  // the board included, which may have gone to sleep without one.
  const marks = table.map((client) => client.log.length)
  const dealerMark = dealer.log.length
  table[0].send({ type: 'dealer', action: 'close' })
  for (const [index, client] of table.entries()) {
    expect(await until(client, (m) => m.type === 'room_closed', marks[index])).toEqual({
      type: 'room_closed',
    })
  }
  expect(await until(dealer, (m) => m.type === 'room_closed', dealerMark)).toEqual({
    type: 'room_closed',
  })
})

test('a hand in progress is not a waiting room, so a seat cannot close it', async () => {
  const { dealer, table } = await dealerTable(2)
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  const mark = table[0].log.length
  table[0].send({ type: 'dealer', action: 'close' })
  expect(await until(table[0], (m) => m.type === 'error', mark)).toEqual({
    type: 'error',
    code: 'not_dealer',
  })
})

test('a room left with one player shows that seat the waiting screen', async () => {
  const { dealer, table } = await dealerTable(2)
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // The big blind goes home mid-hand, which settles it with one seat left. There
  // is nobody to deal to, so the seat that stayed is sent the wait — the screen
  // with the code and the QR on it — and not a result nothing can follow.
  const mark = table[0].log.length
  table[1].send({ type: 'leave' })
  const back = await until(table[0], (m) => m.state?.phase === 'waiting', mark)
  expect(back.state?.nextDeal).toBeNull()
  expect(back.state?.dealer).toBeNull()

  // And the screen it is sent is the wait, whose お開きにする the room takes: this is a
  // room waiting for people, not the settled hand it fell back from.
  const closed = table[0].log.length
  table[0].send({ type: 'dealer', action: 'close' })
  expect(await until(table[0], (m) => m.type === 'room_closed', closed)).toEqual({
    type: 'room_closed',
  })
})

test('a seat taken again after the hand settled is sent the wait, not the result', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 3 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const accounts = [await register('Alice'), await register('Bob')]
  const table: Client[] = []
  for (const [seat, account] of accounts.entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // Heads-up the button folds its small blind and the big blind takes 30. The two
  // phones read the result of the hand that has just been played.
  const result = await act(table[0], { action: 'fold' })
  expect(result.phase).toBe('showdown')

  // The winner goes home at the result screen. One player is left, so the room
  // falls back to the wait — and the hand it settled is still the seat's that
  // played it.
  const leftMark = table[0].log.length
  table[1].send({ type: 'leave' })
  await until(table[0], (m) => m.state?.phase === 'waiting', leftMark)

  // The same player comes back through the same code and takes a seat again. The
  // hand is not that seat's: nothing in it was played or paid to the seat that is
  // there now, so what it is sent is the wait and not the result it would show on
  // a phone that just arrived (issue #260).
  const again = await open(accounts[1].body.token, code)
  await until(again, (m) => m.type === 'state')
  again.send({ type: 'join', seat: 1 })
  const seated = await until(again, (m) => m.state?.seat === 1)
  expect(seated.state?.phase).toBe('waiting')

  // And the wait screen's own way out is the room's: a seat shown the wait may
  // end the table, which is the press the screen carries.
  const closeMark = again.log.length
  again.send({ type: 'dealer', action: 'close' })
  expect(await until(again, (m) => m.type === 'room_closed', closeMark)).toEqual({
    type: 'room_closed',
  })
})

test(
  'a result screen whose winner has gone is dealt on when the table fills up again',
  async () => {
    await roomAt('resume', { seats: 2 })
    const table: Client[] = []
    for (const [seat, player] of [await guest(), await guest()].entries()) {
      const client = await open(player.token, 'resume')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }
    // The first hand of a room with no dealer is any seat's to deal.
    table[0].send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // A hand with a known winner: seat 0's flush against seat 1's pair of aces.
    await forceHand('resume', ['Ah Kh', 'As Ad'], '4d 3c Qh 9h 2h')
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      await act(table[1], { action: 'check' })
      await act(table[0], { action: 'check' })
    }

    // Both hands are turned up, and the room reads the result on its own clock:
    // what is left standing from here is the winning seat's screen.
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    const marks = table.map((client) => client.log.length)
    table[0].send({ type: 'showdown', action: 'open' })
    table[1].send({ type: 'showdown', action: 'open' })
    await until(table[0], (m) => m.state?.showdown?.revealed === true, marks[0])
    await until(table[1], (m) => m.state?.showdown?.revealed === true, marks[1])

    // The winner goes home at that screen, and one player is left at the table:
    // nobody is there to hold the result and nobody is there to be dealt to, so
    // the room gives the hand up and the seat that stayed reads the wait — with
    // nothing of the hand it played on it (issue #291).
    const left = table[1].log.length
    table[0].send({ type: 'leave' })
    const waiting = await until(table[1], (m) => m.state?.phase === 'waiting', left)
    expect(waiting.state).toMatchObject({
      nextDeal: null,
      community: [],
      handCategory: null,
      showdown: null,
      won: 0,
      delta: 0,
    })

    // Somebody else takes that seat — the only one this table has to give — and
    // the table has the two a hand needs again. The result is nobody's now: the
    // player in the seat was not dealt the hand, so the button it was left for is
    // gone with the seat that won, and the room deals on rather than putting the
    // old result back in front of the seats that came to play (issue #291).
    const late = await guest()
    const newcomer = await open(late.token, 'resume')
    await until(newcomer, (m) => m.type === 'state')
    newcomer.send({ type: 'join', seat: 0 })
    await until(newcomer, (m) => m.state?.seat === 0)

    expect(
      (await until(table[1], (m) => m.state?.phase === 'preflop', left, 'the room’s own deal'))
        .state?.hand,
    ).toBe(2)
    const fresh = await until(newcomer, (m) => m.state?.phase === 'preflop', 0, 'the next hand')
    expect(fresh.state?.hand).toBe(2)
    expect(fresh.state?.holeCards).toHaveLength(2)
  },
  30_000,
)

test(
  'the winner left alone presses 続ける and the room waits, with nothing of the hand in it',
  async () => {
    await roomAt('alone', { seats: 2 })
    const table: Client[] = []
    for (const [seat, player] of [await guest(), await guest()].entries()) {
      const client = await open(player.token, 'alone')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }
    table[0].send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // A hand with a known winner: seat 0's flush against seat 1's pair of aces.
    await forceHand('alone', ['Ah Kh', 'As Ad'], '4d 3c Qh 9h 2h')
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      await act(table[1], { action: 'check' })
      await act(table[0], { action: 'check' })
    }
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    const marks = table.map((client) => client.log.length)
    table[0].send({ type: 'showdown', action: 'open' })
    table[1].send({ type: 'showdown', action: 'open' })
    await until(table[0], (m) => m.state?.showdown?.revealed === true, marks[0])
    await until(table[1], (m) => m.state?.showdown?.revealed === true, marks[1])

    // The losing seat goes home at the result. There is nobody to deal to, but the
    // seat that won it is still at the table, and the result is theirs to be done
    // with: the room does not step over it to the wait on their behalf, so the
    // press is still offered and the finish line is theirs (issue #291).
    const left = table[1].log.length
    table[1].send({ type: 'leave' })
    const held = await until(table[0], (m) => m.state?.phase === 'showdown', left)
    expect(held.state?.handCategory).toBe(FLUSH)
    expect(held.state?.dealer).toEqual({ canDeal: true })
    expect(held.state?.nextDeal).toBeNull()

    // 「続ける」 is the way back to the wait, and what the room falls back to has no
    // board, no 役 and no win of the hand in it: the next player to sit down reads
    // a table that is waiting, not a hand it was dealt nothing of.
    const press = table[0].log.length
    table[0].send({ type: 'dealer', action: 'deal' })
    const waited = await until(table[0], (m) => m.state?.phase === 'waiting', press)
    expect(waited.state).toMatchObject({
      hand: 1,
      community: [],
      handCategory: null,
      showdown: null,
      won: 0,
      delta: 0,
      // The chips the hand paid it are on the seat, and the wait counts none of
      // them as a win: what the hand did is the hand's.
      stack: 820,
    })

    // A second player back at the table is a hand again, and the room deals it
    // itself: a room that has played a hand does not wait on a press for the next.
    const late = await guest()
    const newcomer = await open(late.token, 'alone')
    await until(newcomer, (m) => m.type === 'state')
    newcomer.send({ type: 'join', seat: 1 })
    await until(newcomer, (m) => m.state?.seat === 1)
    expect(
      (await until(table[0], (m) => m.state?.phase === 'preflop', press, 'the room’s own deal'))
        .state?.hand,
    ).toBe(2)
  },
  30_000,
)

test('a seat that stepped away comes back to the hand the winner is still reading', async () => {
  await roomAt('stepped')
  const table: Client[] = []
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, 'stepped')
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  table[0].send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // Heads-up played out: the board is read, and the seat that won the hand holds
  // the result until it presses 続ける.
  await forceHand('stepped', ['Ah Kh', 'As Ad'], '4d 3c Qh 9h 2h')
  await act(table[0], { action: 'call' })
  await act(table[1], { action: 'check' })
  for (let street = 0; street < 3; street += 1) {
    await act(table[1], { action: 'check' })
    await act(table[0], { action: 'check' })
  }
  await new Promise((resolve) => setTimeout(resolve, 1_100))
  const marks = table.map((client) => client.log.length)
  table[0].send({ type: 'showdown', action: 'open' })
  table[1].send({ type: 'showdown', action: 'open' })
  await until(table[0], (m) => m.state?.showdown?.revealed === true, marks[0])
  await until(table[1], (m) => m.state?.showdown?.revealed === true, marks[1])

  // One seat steps away with the result on the table. The hand is the winner's to
  // press on, so the room keeps it rather than falling back to the wait behind
  // their back (issue #291) — and the showdown is one of the two screens that
  // offer 復席, so the seat that stepped away is not stranded there.
  const awayMark = table[1].log.length
  table[1].send({ type: 'away', away: true })
  const stepped = await until(table[1], (m) => m.state?.away === true, awayMark)
  expect(stepped.state?.phase).toBe('showdown')

  const backMark = table[1].log.length
  table[1].send({ type: 'away', away: false })
  const back = await until(table[1], (m) => m.state?.away === false, backMark)
  // Back in the ring, the hand is still the one nobody has dealt over: the seat
  // that won it presses 続ける when it is done with it.
  expect(back.state?.phase).toBe('showdown')
  expect(back.state?.handCategory).toBe(PAIR)
})

test('a table one player is left at is not dealt to', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 3 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, account] of [await register('Alice'), await register('Bob')].entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  expect((await until(dealer, (m) => m.state?.canDeal === true)).state?.players).toHaveLength(2)

  const dealerMark = dealer.log.length
  table[1].send({ type: 'leave' })
  const alone = await until(dealer, (m) => m.type === 'dealer_state', dealerMark)
  expect(alone.state?.players).toHaveLength(1)
  // The one player left has no hand to play, and the dealer is not offered one.
  expect(alone.state?.canDeal).toBe(false)

  const mark = dealer.log.length
  dealer.send({ type: 'dealer', action: 'deal' })
  expect(await until(dealer, (m) => m.type === 'error', mark)).toEqual({
    type: 'error',
    code: 'wrong_phase',
  })

  // Nothing is armed to deal either: the only alarm left is the one that closes
  // a table nobody is connected to.
  const stub = env.ROOM.getByName(code)
  const alarm = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
  expect((alarm as number) - Date.now()).toBeGreaterThan(60_000)
})

test('a table nobody is connected to is closed by its own timer', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // Every phone goes away without a leave. The seats are kept for the reconnect
  // this design promises, so nothing at the table knows it is over. The deal the
  // room was holding goes with the sockets: what is armed now is the empty clock.
  dealer.socket.close()
  for (const client of table) client.socket.close()
  await settled()

  const stub = env.ROOM.getByName(code)
  const scheduled = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
  expect((scheduled as number) - Date.now()).toBeGreaterThan(60_000)
  expect((scheduled as number) - Date.now()).toBeLessThanOrEqual(16 * 60 * 1000)

  // Time passes with nobody at the table: the room's own timer closes it, hand
  // in progress and all.
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(Date.now() + 16 * 60 * 1000)
    await runInDurableObject(stub, (room) => room.alarm())
  } finally {
    vi.useRealTimers()
  }

  const left = await runInDurableObject(stub, (_room, state) => state.storage.get('room'))
  expect(left).toBeUndefined()
})

test('a player who leaves mid-hand is folded out and paid out of the seat', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // The big blind gives up mid-hand. The chips are already in the pot, so the
  // hand is folded out and settled rather than the seat vanishing under it.
  const mark = dealer.log.length
  table[1].send({ type: 'leave' })
  // Settled with one player left, so the room gives the hand up rather than
  // standing on a result nobody can be dealt after (issue #291): the board is the
  // wait, with no pot on it to count.
  const dealt = await until(dealer, (m) => m.state?.phase === 'waiting', mark)
  // Heads-up: the player left takes the 15 both blinds posted — the chips are on
  // its stack now — and the seat goes.
  expect(dealt.state?.players.map((player) => player.seat)).toEqual([0])
  expect(dealt.state?.players[0]).toMatchObject({ stack: 810 })
  expect(dealt.state?.pots).toEqual([])
  // One player is not a hand, so the next one is not offered.
  expect(dealt.state?.canDeal).toBe(false)
})

test('a hand a leave settles is written to the statistics', async () => {
  const host = await register('Host')
  const alice = await register('Alice')
  const bob = await register('Bob')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, account] of [alice, bob].entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // The big blind goes home, which settles the hand there and then. The player
  // who stayed still played a hand, so the statistics have to have it — the next
  // hand that could write it is not dealt until this one has been dealt again.
  const mark = dealer.log.length
  table[1].send({ type: 'leave' })
  // The settle leaves one player, so the board is sent the wait (issue #238) —
  // and the hand is written all the same. Read from the leave: the room's own
  // first state was the wait too.
  await until(dealer, (m) => m.state?.phase === 'waiting', mark)

  expect((await readStats(env.DB, alice.body.user.id)).hands).toBe(1)
  // The leaver's own row is the price of dropping the seat at the settle.
  expect((await readStats(env.DB, bob.body.user.id)).hands).toBe(0)
})

test(
  'a hand settled while the seat that won it is away is written all the same',
  async () => {
    const host = await register('Host')
    const alice = await register('Alice')
    const bob = await register('Bob')
    const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    await until(dealer, () => true)

    const table: Client[] = []
    for (const [seat, account] of [alice, bob].entries()) {
      const client = await open(account.body.token, code)
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }
    await until(dealer, (m) => m.state?.canDeal === true)
    dealer.send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // The seat with the button puts its whole stack in and then steps away from
    // the table: an all-in seat holds no hand, so the step away is its to make,
    // and the chips it put in stay in the pot.
    table[0].send({ type: 'action', action: 'allin' })
    await until(table[0], (m) => m.state?.stack === 0)
    table[0].send({ type: 'away', away: true })
    await until(table[0], (m) => m.state?.away === true)

    // The other seat folding settles the hand for the away seat and leaves one
    // player to deal to, so the room gives the hand up in the same message that
    // settles it — the one path where a hand is settled and dropped together, and
    // so the one where its statistics are at risk (issue #291).
    const mark = dealer.log.length
    table[1].send({ type: 'action', action: 'fold' })
    await until(dealer, (m) => m.state?.phase === 'waiting', mark)

    // Both seats played the hand, so both are owed their row whatever the room
    // does with the hand afterwards.
    expect((await readStats(env.DB, alice.body.user.id)).hands).toBe(1)
    expect((await readStats(env.DB, bob.body.user.id)).hands).toBe(1)
  },
  30_000,
)

test('a seat given up mid-hand is not taken back before the hand settles', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 4 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const accounts = [await register('Alice'), await register('Bob'), await register('Carol')]
  const table: Client[] = []
  for (const [seat, account] of accounts.entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[1], (m) => m.state?.phase === 'preflop')

  // Seat 1 leaves with its chips in the pot, so the seat stays in the game until
  // the hand settles. It is not the player's to come back to, and not free yet
  // either: a socket that took it would hold a seat that is about to vanish.
  table[1].send({ type: 'leave' })
  const again = await open(accounts[1].body.token, code)
  expect((await until(again, (m) => m.type === 'state')).state?.seat).toBeNull()

  const mark = again.log.length
  again.send({ type: 'join', seat: 1 })
  expect(await until(again, (m) => m.type === 'error', mark)).toEqual({
    type: 'error',
    code: 'seat_taken',
  })
  // The walk the screen does next lands on a seat that is really free.
  again.send({ type: 'join', seat: 3 })
  expect((await until(again, (m) => m.state?.seat === 3)).state).toMatchObject({ seat: 3 })
})

test('the empty clock starts when the last socket goes, not at the last change', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }

  // The table has stood quiet for eleven minutes with everybody still on it:
  // nothing about that is abandonment.
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(Date.now() + 11 * 60 * 1000)
    // The hand is settled before the phones go: with a hand running the close of
    // the last socket re-arms a deal the game can no longer take, and this test
    // reads the empty clock, not the room's own move.
    await runInDurableObject(env.ROOM.getByName(code), (room) => room.alarm())
    dealer.socket.close()
    for (const client of table) client.socket.close()
    await settled()

    // The fifteen minutes start here, so the room has all of them left rather
    // than the four a clock started at the last change would have given it.
    // The deal the room was holding was dropped with the sockets, so the empty
    // clock is the only thing left to wake it.
    const stub = env.ROOM.getByName(code)
    const alarm = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
    expect((alarm as number) - Date.now()).toBeGreaterThan(14 * 60 * 1000)
    expect((alarm as number) - Date.now()).toBeLessThan(20 * 60 * 1000)

    // Which is to say: a timer firing now finds the table still within its grace.
    await runInDurableObject(stub, (room) => room.alarm())
    const still = await runInDurableObject(stub, (_room, state) => state.storage.get('room'))
    expect(still).not.toBeUndefined()
  } finally {
    vi.useRealTimers()
  }
})

test('a leave with the board waiting to open ends the hand, not the reveal', async () => {
  const host = await register('Host')
  const alice = await register('Alice')
  const bob = await register('Bob')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)

  const table: Client[] = []
  for (const [seat, account] of [alice, bob].entries()) {
    const client = await open(account.body.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
    table.push(client)
  }
  await until(dealer, (m) => m.state?.canDeal === true)
  dealer.send({ type: 'dealer', action: 'deal' })
  await until(table[0], (m) => m.state?.phase === 'preflop')

  // Both players close the preflop betting, so the flop stands waiting for the
  // dealer to open it.
  table[0].send({ type: 'action', action: 'call' })
  await until(table[1], (m) => m.state?.isTurn === true)
  const closed = dealer.log.length
  table[1].send({ type: 'action', action: 'check' })
  expect((await until(dealer, (m) => m.type === 'dealer_state', closed)).state?.awaitingReveal).toBe(
    true,
  )

  // Then the big blind goes home. The hand is over, so there is nothing left to
  // open — a reveal from here would deal a sixth card and pay the pots again.
  const mark = dealer.log.length
  table[1].send({ type: 'leave' })
  const over = await until(dealer, (m) => m.type === 'dealer_state', mark)
  // One player left, so the board is sent the wait rather than the settle
  // (issue #238); what matters here is that the street it was waiting to open is
  // gone with the hand.
  expect(over.state?.phase).toBe('waiting')
  expect(over.state?.awaitingReveal).toBe(false)

  const revealMark = dealer.log.length
  dealer.send({ type: 'dealer', action: 'reveal' })
  expect(await until(dealer, (m) => m.type === 'error', revealMark)).toEqual({
    type: 'error',
    code: 'nothing_to_reveal',
  })

  // And the hand was written once: the reveal that did not happen cannot write it
  // a second time.
  const rows = await env.DB.prepare('SELECT user_id FROM hand_players WHERE room_id = ?')
    .bind(code)
    .all()
  expect(rows.results).toHaveLength(1)
})

test(
  'a settled hand is opened by its seats, and the result waits for the last of them',
  async () => {
    await roomAt('openers')
    const table: Client[] = []
    for (const [seat, player] of [await guest(), await guest()].entries()) {
      const client = await open(player.token, 'openers')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }
    table[0].send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // A flush against a pair, on a board that comes out the same way every run:
    // one winner, and one hand that is losing to it once the flush is shown.
    await forceHand('openers', ['Ah Kh', 'As Ad'], '4d 3c Qh 9h 2h')
    expect((await act(table[0], { action: 'call' })).phase).toBe('preflop')
    expect((await act(table[1], { action: 'check' })).phase).toBe('flop')
    for (let street = 0; street < 3; street += 1) {
      await act(table[1], { action: 'check' })
      await act(table[0], { action: 'check' })
    }

    // The hand is paid, but not read: the result is held off the wire — no hand,
    // no win, and the stack the hand was dealt with — and the next hand is
    // nobody's while the table has not shown its cards.
    const settled = await until(table[0], (m) => m.state?.showdown !== null)
    const state = settled.state as WireState
    expect(state).toMatchObject({ phase: 'showdown', handCategory: null, won: 0, stack: 800 })
    expect(state.showdown).toMatchObject({ revealed: false, canOpen: true })
    expect(state.nextDeal).toBeNull()
    // The other seat's cards are not on this wire, as they are not in the middle
    // of the table: a showdown is where they are turned up, not where they leak.
    expect(JSON.stringify(state)).not.toContain('"rank":14,"suit":"s"')

    // The button is a second away: a press before it is refused and changes
    // nothing, which is the one way a client can jump the beat.
    const early = table[0].log.length
    table[0].send({ type: 'showdown', action: 'open' })
    expect(await until(table[0], (m) => m.type === 'error', early)).toEqual({
      type: 'error',
      code: 'nothing_to_open',
    })

    await new Promise((resolve) => setTimeout(resolve, 1_100))
    const marks = table.map((client) => client.log.length)
    // The losing hand opens first. The winning one may not be given up: the table
    // is owed the hand that beats the one it has already seen.
    table[1].send({ type: 'showdown', action: 'open' })
    const seen = await until(table[0], (m) => m.state?.showdown?.opened[1] === true, marks[0])
    expect(seen.state?.showdown?.canOpen).toBe(true)
    expect(seen.state?.showdown?.canMuck).toBe(false)
    const winningMuck = table[0].log.length
    table[0].send({ type: 'showdown', action: 'muck' })
    expect(await until(table[0], (m) => m.type === 'error', winningMuck)).toEqual({
      type: 'error',
      code: 'cannot_muck',
    })

    // The last hand turned up is read three seconds later, not at once.
    const last = table[0].log.length
    table[0].send({ type: 'showdown', action: 'open' })
    const decided = await until(table[0], (m) => m.state?.showdown?.resultAt != null, last)
    const clock = decided.state?.showdown as WireState['showdown']
    expect((clock?.resultAt as number) - (clock?.resultSince as number)).toBe(3_000)
    expect(decided.state?.handCategory).toBeNull()
    expect(decided.state?.dealer).toBeNull()

    // The room's own alarm reads it, and then the result is the table's.
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 3_500)
      await runInDurableObject(env.ROOM.getByName('openers'), (room) => room.alarm())
    } finally {
      vi.useRealTimers()
    }
    const read = await Promise.all(
      table.map((client, seat) =>
        until(client, (m) => m.state?.showdown?.revealed === true, marks[seat]),
      ),
    )
    expect(read.map((m) => m.state?.handCategory)).toEqual([FLUSH, PAIR])
    expect(read.map((m) => m.state?.won)).toEqual([40, 0])
    expect(read.map((m) => m.state?.stack)).toEqual([820, 780])
    expect(read.map((m) => m.state?.dealer?.canDeal === true)).toEqual([true, false])
  },
  30_000,
)

test(
  'a hand given up at the showdown is read at once, and a winner may not give it up',
  async () => {
    await roomAt('mucknow')
    const table: Client[] = []
    for (const [seat, player] of [await guest(), await guest()].entries()) {
      const client = await open(player.token, 'mucknow')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }
    table[0].send({ type: 'dealer', action: 'deal' })
    await until(table[0], (m) => m.state?.phase === 'preflop')

    // Queens against kings on a board neither improves: the second seat wins,
    // and the first is the one with a hand worth giving up.
    await forceHand('mucknow', ['Qh Qd', 'Kh Kd'], '4c 3h 9s 7d 2c')
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })
    for (let street = 0; street < 3; street += 1) {
      await act(table[1], { action: 'check' })
      await act(table[0], { action: 'check' })
    }
    await until(table[0], (m) => m.state?.showdown !== null)
    await new Promise((resolve) => setTimeout(resolve, 1_100))

    // The winning hand opens first, and the losing one is then offered マック.
    // Taking it reads the result at once: nobody is going to read a hand that was
    // given up, so the three seconds are not spent on it.
    const winner = table[1].log.length
    table[1].send({ type: 'showdown', action: 'open' })
    const seen = await until(table[0], (m) => m.state?.showdown?.opened[1] === true, winner)
    expect(seen.state?.showdown?.canOpen).toBe(true)
    expect(seen.state?.showdown?.canMuck).toBe(true)
    const muck = table[0].log.length
    table[0].send({ type: 'showdown', action: 'muck' })
    const read = await until(table[0], (m) => m.state?.showdown?.revealed === true, muck)
    expect(read.state?.showdown?.mucked[0]).toBe(true)
    expect(read.state?.showdown?.resultAt).toBe(read.state?.showdown?.resultSince)
    expect(read.state?.handCategory).toBeNull()
    expect(read.state?.won).toBe(0)
  },
  30_000,
)
