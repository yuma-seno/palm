import { env, SELF } from 'cloudflare:test'
import { expect, test } from 'vitest'
import type { PlayerStats } from '../game/stats'
import { readStats } from '../worker/stats'
import { ORIGIN, guest, register } from './account'

/** The shape of one `hand_players` row, with every column given a default. */
interface Row {
  vpip?: number
  pfr?: number
  threeBet?: number
  threeBetChance?: number
  steal?: number
  stealChance?: number
  sawFlop?: number
  foldedOn?: string | null
  lastStreet?: string
  showdown?: number
  wonShowdown?: number
  wonHand?: number
  actions?: Partial<Record<string, Partial<Record<'check' | 'call' | 'bet' | 'allin', number>>>>
}

/** Write one row the way the room's own insert does, for a player and a hand. */
async function write(userId: string, hand: number, row: Row = {}): Promise<void> {
  const counts = (street: string) => {
    const given = row.actions?.[street] ?? {}
    return {
      check: given.check ?? 0,
      call: given.call ?? 0,
      bet: given.bet ?? 0,
      allin: given.allin ?? 0,
    }
  }
  const actions = {
    preflop: counts('preflop'),
    flop: counts('flop'),
    turn: counts('turn'),
    river: counts('river'),
  }
  await env.DB.prepare(
    `INSERT INTO hand_players (
       room_id, hand_no, played_at, user_id, seat, position, vpip, pfr, three_bet,
       three_bet_opportunity, steal_attempt, steal_opportunity, saw_flop, folded_on,
       last_street, went_showdown, won_showdown, won_hand, chips_won, actions, blinds
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      'room',
      hand,
      1,
      userId,
      0,
      'btn',
      row.vpip ?? 0,
      row.pfr ?? 0,
      row.threeBet ?? 0,
      row.threeBetChance ?? 0,
      row.steal ?? 0,
      row.stealChance ?? 0,
      row.sawFlop ?? 1,
      row.foldedOn ?? null,
      row.lastStreet ?? 'preflop',
      row.showdown ?? 0,
      row.wonShowdown ?? 0,
      row.wonHand ?? 0,
      0,
      JSON.stringify(actions),
      '10/20',
    )
    .run()
}

test('the ten statistics are counted from one player’s rows and nobody else’s', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')
  const id = alice.body.user.id

  // A raised-and-taken-down hand: raised first in, saw every street, won it.
  await write(id, 1, {
    vpip: 1,
    pfr: 1,
    steal: 1,
    stealChance: 1,
    showdown: 1,
    wonShowdown: 1,
    wonHand: 1,
    lastStreet: 'river',
    actions: { preflop: { bet: 1 }, flop: { bet: 1 }, turn: { check: 1 }, river: { check: 1 } },
  })
  // A hand called in the blinds, checked a flop and folded on it.
  await write(id, 2, {
    vpip: 1,
    threeBetChance: 1,
    foldedOn: 'flop',
    lastStreet: 'turn',
    actions: { preflop: { call: 1 }, flop: { check: 1 } },
  })
  // Folded in a stealing position, before a flop was dealt.
  await write(id, 3, { stealChance: 1, sawFlop: 0, foldedOn: 'preflop' })
  // 3-bet, bet the flop, jammed the turn and gave up the river.
  await write(id, 4, {
    vpip: 1,
    pfr: 1,
    threeBet: 1,
    threeBetChance: 1,
    foldedOn: 'river',
    lastStreet: 'river',
    actions: { preflop: { bet: 2 }, flop: { bet: 1 }, turn: { allin: 1 } },
  })

  // Somebody else's hands, which the query must not see.
  for (const hand of [1, 2, 3]) {
    await write(bob.body.user.id, hand, { vpip: 1, pfr: 1, steal: 1, stealChance: 1, wonHand: 1 })
  }

  const expected: PlayerStats = {
    hands: 4,
    vpip: { numerator: 3, denominator: 4 },
    pfr: { numerator: 2, denominator: 4 },
    ats: { numerator: 1, denominator: 2 },
    threeBet: { numerator: 1, denominator: 2 },
    wtsd: { numerator: 1, denominator: 3 },
    wsd: { numerator: 1, denominator: 1 },
    wwsf: { numerator: 1, denominator: 3 },
    folds: {
      flop: { numerator: 1, denominator: 3 },
      turn: { numerator: 0, denominator: 2 },
      river: { numerator: 1, denominator: 2 },
    },
    aggression: { numerator: 6, denominator: 10 },
    won: { numerator: 1, denominator: 4 },
  }

  expect(await readStats(env.DB, id)).toEqual(expected)
  expect((await readStats(env.DB, bob.body.user.id)).hands).toBe(3)
})

test('a hand that settled before a street puts nobody into that street’s fold rate', async () => {
  const account = await register('ShortHand')
  const id = account.body.user.id

  // A winner on the flop: saw it, never folded, and the turn was never dealt.
  await write(id, 1, { sawFlop: 1, foldedOn: null, lastStreet: 'flop', wonHand: 1 })
  // A winner on the turn: the turn was dealt, the river was not.
  await write(id, 2, { sawFlop: 1, foldedOn: null, lastStreet: 'turn', wonHand: 1 })

  const stats = await readStats(env.DB, id)
  // The flop winner reaches no fold rate; the turn winner only reaches the turn's.
  expect(stats.folds.turn).toEqual({ numerator: 0, denominator: 1 })
  expect(stats.folds.river).toEqual({ numerator: 0, denominator: 0 })
})

test('a player with no hands has no division to make', async () => {
  const account = await register('Nobody')
  const stats = await readStats(env.DB, account.body.user.id)

  expect(stats.hands).toBe(0)
  expect(stats.vpip).toEqual({ numerator: 0, denominator: 0 })
  expect(stats.aggression).toEqual({ numerator: 0, denominator: 0 })
  expect(stats.folds.river).toEqual({ numerator: 0, denominator: 0 })
})

test('GET /api/stats answers the account whose token it is, and nobody else', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')
  await write(alice.body.user.id, 1, { vpip: 1 })
  await write(bob.body.user.id, 1, { vpip: 1 })
  await write(bob.body.user.id, 2, { vpip: 1 })

  const read = (token: string) =>
    SELF.fetch(`${ORIGIN}/api/stats`, { headers: { Authorization: `Bearer ${token}` } })

  const withoutToken = await SELF.fetch(`${ORIGIN}/api/stats`)
  expect(withoutToken.status).toBe(401)

  const alices = await read(alice.body.token)
  expect(alices.status).toBe(200)
  expect(((await alices.json()) as PlayerStats).hands).toBe(1)

  const bobs = await read(bob.body.token)
  expect(((await bobs.json()) as PlayerStats).hands).toBe(2)

  // A guest's token is a name nobody's hands are ever written under.
  const guests = await read((await guest()).token)
  expect(((await guests.json()) as PlayerStats).hands).toBe(0)
})
