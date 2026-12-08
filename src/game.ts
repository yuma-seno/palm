/**
 * What the UI knows about the table, and the arithmetic that turns a finger
 * position into a number.
 *
 * The shape is #12's contract: the server filters every state to the player it
 * is sending to. There is no field here for another player's stack, the pot, or
 * anyone else's cards — the screen's rule ("your information only", spec §2) is
 * enforced by the type, not by remembering not to render something.
 */
export type Phase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown'
export type Action = 'check' | 'fold' | 'bet' | 'call' | 'allin'
export type Suit = 's' | 'h' | 'd' | 'c'

export interface HoleCard {
  rank: string
  suit: Suit
}

export interface ActionResult {
  action: Action
  amount?: number
  /** The hand you finished with, named at the showdown. */
  hand?: string
  /** What the hand did to your stack, signed. */
  delta?: number
}

export interface TableState {
  roomId: string
  phase: Phase
  seat: number | null
  holeCards: HoleCard[]
  stack: number
  /** What you have already pushed out this round. */
  bet: number
  isTurn: boolean
  callAmount: number
  /** The room's big blind: the step a bet is counted in, and the smallest raise. */
  bigBlind: number
  /**
   * Set false by the server while the room is short of players, which is what
   * keeps "start" dark on screen 02. Absent means it has not said otherwise.
   */
  canStart?: boolean
  actionResult: ActionResult | null
}

/** `1,250` — grouped, tabular at the call site, no currency sign: chips are count. */
export function formatAmount(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

/** `+375` / `-375` — a sign rather than a colour, so it survives colour blindness. */
export function formatSigned(n: number): string {
  return `${n >= 0 ? '+' : '-'}${formatAmount(Math.abs(n))}`
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface DragRange {
  /** Where the finger starts: the stack's centre. */
  startY: number
  /** Where the drag reaches all-in. */
  topY: number
  /** The smallest legal raise. */
  min: number
  /** The whole stack. */
  max: number
  /** Bets are counted in chips of this size. */
  step: number
}

/**
 * The amount the chips in hand are worth, from how far up the screen they have
 * been carried. Nothing at the start, the smallest raise as soon as they leave
 * the stack, all-in at the top, and always on a chip boundary so no bet is a
 * number the table cannot pay.
 */
export function amountFromDrag(y: number, r: DragRange): number {
  const progress = clamp((r.startY - y) / (r.startY - r.topY), 0, 1)
  if (progress === 0) return 0
  const raw = r.min + progress * (r.max - r.min)
  const stepped = Math.round(raw / r.step) * r.step
  return clamp(stepped, Math.min(r.min, r.max), r.max)
}

/** Carrying the whole stack is an all-in, not a bet of the same size. */
export function betAction(amount: number, stack: number): Action {
  return amount >= stack ? 'allin' : 'bet'
}
