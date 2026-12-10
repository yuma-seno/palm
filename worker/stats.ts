import type { PlayerStats, Ratio } from '../game/stats'

/**
 * One player's statistics, counted by D1 over the rows `hand_players` holds.
 *
 * The rows are the ones `extractHandPlayers` wrote — a hand it counted and the
 * player's own seat in it — so what this module does is arithmetic and nothing
 * else. Every statistic is a numerator and the chances it was taken out of:
 * `user_id` is the only thing filtered on, which is what keeps one player's
 * screen to one player's hands.
 */

/** What the boolean columns add up to. The names are the SQL's own. */
interface Tally {
  hands: number
  vpip: number
  pfr: number
  steal: number
  steal_chances: number
  three_bet: number
  three_bet_chances: number
  saw_flop: number
  showdowns: number
  showdown_wins: number
  flop_wins: number
  flop_folds: number
  turn_chances: number
  turn_folds: number
  river_chances: number
  river_folds: number
  won: number
}

/** How many of each action the player took on every street together. */
interface ActionTally {
  checks: number
  calls: number
  bets: number
  allins: number
}

/**
 * A player folds on the turn only if the turn was dealt and they were still in
 * when it came, so each street's rate is taken over the hands that reached it.
 * The row keeps how far the hand dealt in `last_street`, which is what narrows
 * those hands: without it, a hand that ended on the flop would put its winner
 * into the turn's and the river's denominators.
 */
const TALLY = `
  SELECT
    COUNT(*) AS hands,
    COALESCE(SUM(vpip), 0) AS vpip,
    COALESCE(SUM(pfr), 0) AS pfr,
    COALESCE(SUM(steal_attempt), 0) AS steal,
    COALESCE(SUM(steal_opportunity), 0) AS steal_chances,
    COALESCE(SUM(three_bet), 0) AS three_bet,
    COALESCE(SUM(three_bet_opportunity), 0) AS three_bet_chances,
    COALESCE(SUM(saw_flop), 0) AS saw_flop,
    COALESCE(SUM(went_showdown), 0) AS showdowns,
    COALESCE(SUM(won_showdown), 0) AS showdown_wins,
    COALESCE(SUM(CASE WHEN saw_flop = 1 AND won_hand = 1 THEN 1 ELSE 0 END), 0) AS flop_wins,
    COALESCE(SUM(CASE WHEN folded_on = 'flop' THEN 1 ELSE 0 END), 0) AS flop_folds,
    COALESCE(SUM(CASE WHEN last_street IN ('turn', 'river')
                       AND (folded_on IS NULL OR folded_on IN ('turn', 'river'))
                      THEN 1 ELSE 0 END), 0) AS turn_chances,
    COALESCE(SUM(CASE WHEN folded_on = 'turn' THEN 1 ELSE 0 END), 0) AS turn_folds,
    COALESCE(SUM(CASE WHEN last_street = 'river' AND (folded_on IS NULL OR folded_on = 'river')
                      THEN 1 ELSE 0 END), 0) AS river_chances,
    COALESCE(SUM(CASE WHEN folded_on = 'river' THEN 1 ELSE 0 END), 0) AS river_folds,
    COALESCE(SUM(won_hand), 0) AS won
  FROM hand_players
  WHERE user_id = ?`

const STREETS = ['preflop', 'flop', 'turn', 'river'] as const

/** One action's count on every street, from the per-street JSON the row holds. */
function countOf(action: 'check' | 'call' | 'bet' | 'allin'): string {
  return `(${STREETS.map((street) => `json_extract(actions, '$.${street}.${action}')`).join(' + ')})`
}

/**
 * Aggression frequency: of the actions that were not a fold, the share that put
 * chips in. A check is in the denominator on purpose — a player who checks a
 * street instead of betting it is less aggressive than one who bets.
 */
const ACTIONS = `
  SELECT
    COALESCE(SUM(${countOf('check')}), 0) AS checks,
    COALESCE(SUM(${countOf('call')}), 0) AS calls,
    COALESCE(SUM(${countOf('bet')}), 0) AS bets,
    COALESCE(SUM(${countOf('allin')}), 0) AS allins
  FROM hand_players
  WHERE user_id = ?`

/** One player's statistics. A player with no hands gets zeroes, not a division. */
export async function readStats(db: D1Database, userId: string): Promise<PlayerStats> {
  const [tally, actions] = await Promise.all([
    db.prepare(TALLY).bind(userId).first<Tally>(),
    db.prepare(ACTIONS).bind(userId).first<ActionTally>(),
  ])
  // Both are aggregates: a row with zeroes comes back even when no hand does.
  if (tally === null || actions === null) throw new Error('the statistics query returned no row')

  const ratio = (numerator: number, denominator: number): Ratio => ({ numerator, denominator })
  return {
    hands: tally.hands,
    vpip: ratio(tally.vpip, tally.hands),
    pfr: ratio(tally.pfr, tally.hands),
    ats: ratio(tally.steal, tally.steal_chances),
    threeBet: ratio(tally.three_bet, tally.three_bet_chances),
    wtsd: ratio(tally.showdowns, tally.saw_flop),
    wsd: ratio(tally.showdown_wins, tally.showdowns),
    wwsf: ratio(tally.flop_wins, tally.saw_flop),
    folds: {
      flop: ratio(tally.flop_folds, tally.saw_flop),
      turn: ratio(tally.turn_folds, tally.turn_chances),
      river: ratio(tally.river_folds, tally.river_chances),
    },
    aggression: ratio(
      actions.bets + actions.allins,
      actions.checks + actions.calls + actions.bets + actions.allins,
    ),
    won: ratio(tally.won, tally.hands),
  }
}
