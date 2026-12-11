import { env, runInDurableObject } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { seatAt } from '../src/game'
import { readStats } from '../worker/stats'
import { guest, register } from './account'
import {
  newRoom,
  open,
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

/** Long enough for the close of a socket to be seen by the object. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

test('a seat holding chips belongs to the player in it, not to whoever asks next', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')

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
  'a hand is dealt by the room itself and plays through to the showdown',
  async () => {
    const alice = await register('Alice')
    const bob = await register('Bob')

    const table: Client[] = []
    for (const [seat, account] of [alice, bob].entries()) {
      const client = await open(account.body.token, 'hand')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // Nothing here asks for a deal: the room deals on its own alarm once it has
    // been quiet for a moment, and this waits for that.
    const dealt = await until(table[0], (m) => m.state?.phase === 'preflop')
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

test('a taken seat is refused, and the next one round the table is taken instead', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')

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

test('a full table refuses every seat, and the walk ends at the room\'s own size', async () => {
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

  // The third walks the table the way the screen does: the state says how many
  // seats there are, and each refusal moves on until the walk returns nothing.
  const last = await open(abc[2].body.token, code)
  const first = await until(last, (m) => m.type === 'state')
  expect(first.state?.seats).toBe(2)

  let cursor = last.log.length
  const refusals: string[] = []
  for (let attempt = 0; ; attempt += 1) {
    const seat = seatAt(0, attempt, first.state?.seats as number)
    if (seat === null) break
    last.send({ type: 'join', seat })
    const refusal = await until(last, (m) => m.type !== 'state', cursor)
    cursor = last.log.length
    expect(refusal.type).toBe('error')
    refusals.push(refusal.code as string)
  }
  // Both seats said no, and a third ask would have been past the table: the walk
  // never reached it, because it stopped at the room's two seats.
  expect(refusals).toEqual(['seat_taken', 'seat_taken'])
}, 30000)

test('a guest comes back to the seat they left when the page reloads', async () => {
  const player = await guest()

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

    const table: Client[] = []
    for (const [seat, player] of guests.entries()) {
      const client = await open(player.token, 'guests')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // Nothing about a player comes from D1, so the room deals to two players who
    // never signed in exactly as it deals to two who did.
    const dealt = (m: Wire) => m.state?.phase === 'preflop'
    expect((await until(table[0], dealt)).state?.isTurn).toBe(true)
    for (const client of table) {
      expect((await until(client, dealt)).state?.holeCards).toHaveLength(2)
    }

    expect((await act(table[0], { action: 'call' })).phase).toBe('preflop')
    expect((await act(table[1], { action: 'check' })).phase).toBe('flop')
  },
  30000,
)

/** The dealer's next snapshot of the table after `mark`. */
async function nextDealer(dealer: Client<DealerWire>, mark: number): Promise<DealerWireState> {
  const message = await until(dealer, (m) => m.type === 'dealer_state', mark)
  return message.state as DealerWireState
}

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
  'the dealer’s own seat is told what the dealer may do, and no other seat is',
  async () => {
    const host = await register('Host')
    const alice = await register('Alice')
    const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
    const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
    await until(dealer, (m) => m.type === 'dealer_state')

    // One account, two connections: the board, and the shared link it will sit
    // down on. Nothing is seated yet, so nothing is offered.
    const phone = await open(host.body.token, code)
    expect((await until(phone, (m) => m.type === 'state')).state?.dealer).toBeNull()
    phone.send({ type: 'join', seat: 0 })
    expect((await until(phone, (m) => m.state?.seat === 0)).state?.dealer).toEqual({
      canDeal: false,
      canReveal: false,
    })

    const player = await open(alice.body.token, code)
    await until(player, (m) => m.type === 'state')
    player.send({ type: 'join', seat: 1 })
    // Two players are seated, so a hand can be dealt — but only the seat that is
    // the dealer's account is told so.
    expect((await until(player, (m) => m.state?.seat === 1)).state?.dealer).toBeNull()
    expect((await until(phone, (m) => m.state?.dealer?.canDeal === true)).state?.dealer).toEqual({
      canDeal: true,
      canReveal: false,
    })

    // The same account deals from the seat it holds: the room still deals by
    // hand, and the hand is the account's, not the connection's.
    phone.send({ type: 'dealer', action: 'deal' })
    const dealt = await until(phone, (m) => m.state?.phase === 'preflop')
    expect(dealt.state?.holeCards).toHaveLength(2)
    expect(dealt.state?.dealer).toEqual({ canDeal: false, canReveal: false })
    await until(dealer, (m) => m.state?.phase === 'preflop')

    // Preflop closes on the players' own actions, and the only screen that may
    // open the street is told there is one waiting.
    await act(phone, { action: 'call' })
    expect((await act(player, { action: 'check' })).phase).toBe('preflop')
    expect((await until(phone, (m) => m.state?.dealer?.canReveal === true)).state?.dealer).toEqual({
      canDeal: false,
      canReveal: true,
    })

    phone.send({ type: 'dealer', action: 'reveal' })
    const flop = await until(phone, (m) => m.state?.phase === 'flop')
    expect(flop.state?.community).toHaveLength(3)
    expect(flop.state?.dealer).toEqual({ canDeal: false, canReveal: false })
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

test(
  'the dealer deals a hand and opens each street for every player',
  async () => {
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

    // A room with a dealer deals nothing itself: the two seated players wait
    // until the dealer asks for a hand.
    expect((await until(dealer, (m) => m.state?.canDeal === true)).state?.players).toHaveLength(2)

    const playerMarks = table.map((client) => client.log.length)
    dealer.send({ type: 'dealer', action: 'deal' })
    await Promise.all(
      table.map((client, seat) =>
        until(client, (m) => m.state?.phase === 'preflop', playerMarks[seat]),
      ),
    )
    expect((await until(dealer, (m) => m.state?.phase === 'preflop')).state?.community).toEqual([])

    // Preflop closes on the players' action, and the flop is not dealt until
    // the dealer opens it: the board nobody has seen cannot be bet into.
    await act(table[0], { action: 'call' })
    await act(table[1], { action: 'check' })
    expect((await until(dealer, (m) => m.state?.awaitingReveal === true)).state?.community).toEqual(
      [],
    )

    const streets = [
      { phase: 'flop', cards: 3 },
      { phase: 'turn', cards: 4 },
      { phase: 'river', cards: 5 },
    ]
    for (const street of streets) {
      const marks = table.map((client) => client.log.length)
      const mark = dealer.log.length
      dealer.send({ type: 'dealer', action: 'reveal' })

      // What the dealer opens is what every player is then playing on.
      const board = await nextDealer(dealer, mark)
      expect(board.phase).toBe(street.phase)
      expect(board.community).toHaveLength(street.cards)
      for (const [seat, client] of table.entries()) {
        const state = await until(client, (m) => m.type === 'state', marks[seat])
        expect(state.state?.phase).toBe(street.phase)
        // The board is on the table, not in the dealer's pocket: a player's
        // phone is sent the cards the dealer just turned over.
        expect(state.state?.community).toEqual(board.community)
      }

      if (street.phase !== 'river') {
        // Left of the button acts first on every street after the flop.
        await act(table[1], { action: 'check' })
        await act(table[0], { action: 'check' })
      }
    }

    // The river's betting settled the hand, on the board the dealer opened.
    await act(table[1], { action: 'check' })
    await act(table[0], { action: 'check' })
    const settled = await until(dealer, (m) => m.state?.phase === 'showdown')
    expect(settled.state?.community).toHaveLength(5)
    expect(settled.state?.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(20)

    // The dealer's own snapshot never reaches a player's socket: the board is
    // public and rides in the player's state, the dealer's view of the table is
    // not.
    for (const client of table) {
      expect(JSON.stringify(client.log)).not.toContain('dealer_state')
    }
  },
  30_000,
)

test('a room with a dealer never arms a hand of its own', async () => {
  const host = await register('Host')
  const code = await newRoom(host.body.token, { smallBlind: 5, bigBlind: 10, seats: 2 })
  const dealer = await open<DealerWire>(host.body.token, code, 'dealer')
  await until(dealer, () => true)
  for (const [seat, player] of [await guest(), await guest()].entries()) {
    const client = await open(player.token, code)
    await until(client, (m) => m.type === 'state')
    client.send({ type: 'join', seat })
    await until(client, (m) => m.state?.seat === seat)
  }

  // Two players are seated and a deal is possible, so a room that dealt itself
  // would have the deal alarm standing. What is scheduled is the idle TTL.
  const stub = env.ROOM.getByName(code)
  const alarm = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
  expect(alarm).not.toBeNull()
  expect((alarm as number) - Date.now()).toBeGreaterThan(60_000)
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
  // this design promises, so nothing at the table knows it is over.
  dealer.socket.close()
  for (const client of table) client.socket.close()
  await settled()

  const stub = env.ROOM.getByName(code)
  const scheduled = await runInDurableObject(stub, (_room, state) => state.storage.getAlarm())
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
  const dealt = await until(dealer, (m) => m.state?.phase === 'showdown', mark)
  // Heads-up: the player left takes the 15 both blinds posted, and the seat goes.
  expect(dealt.state?.players.map((player) => player.seat)).toEqual([0])
  expect(dealt.state?.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(15)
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
  table[1].send({ type: 'leave' })
  await until(dealer, (m) => m.state?.phase === 'showdown')

  expect((await readStats(env.DB, alice.body.user.id)).hands).toBe(1)
  // The leaver's own row is the price of dropping the seat at the settle.
  expect((await readStats(env.DB, bob.body.user.id)).hands).toBe(0)
})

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
    dealer.socket.close()
    for (const client of table) client.socket.close()
    await settled()

    // The fifteen minutes start here, so the room has all of them left rather
    // than the four a clock started at the last change would have given it.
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
  expect(over.state?.phase).toBe('showdown')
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
