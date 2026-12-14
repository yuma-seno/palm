import type { CSSProperties } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BustedSheet } from '../table/BustedSheet'
import { SeatMap } from '../table/SeatMap'
import { LeaveConfirm, clearOfFoot, footRoom } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { PILL_HEIGHT, Pill } from '../ui/Pill'
import { RoomInvite } from '../ui/RoomInvite'
import { useUnit } from '../ui/Stage'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { DESIGN_H, MOVE_MS, t, u, x, y } from '../ui/design'
import { dealerMove, type DealerAction } from '../dealerMove'
import { MIN_PLAYERS, type TableState } from '../game'

/**
 * 04 — seated, waiting for the first hand (designs/249 v4). The ring is the
 * chooser's ring, with this device's own seat in paper, so the screen that says
 * you are in the room is the same picture as the one that put you there.
 *
 * The room is at the top of it: a room with no dealer has no board showing the
 * code and the QR, so the wait does — above the ring, where it can be held up to
 * the next person to join (`RoomInvite`). What the ring does not say — why no
 * hand has started yet, and who starts it — is written under it. How many are
 * sitting the ring does say: a face per seat that is taken, and the same count as
 * the ring's own name, because a face is not read out and a seat's name is only
 * its number (`SeatMap`).
 *
 * The first hand is dealt from here in a room with no dealer: a waiting table is
 * on this screen, so this is where the deal button belongs — on every seat of a
 * room that has nobody else to start it. A room with a dealer deals its first
 * hand from its board, so no seat of that room is offered one (issue #252).
 *
 * The way out is the seat's, and the table's too — a room with no board has no
 * other screen to disband from (`waitingForSeat` in game/engine.ts lets a seat ask
 * it). They are two questions only while the two orders do different things:
 * with a dealer the table stays after its last seat goes, so both stay, and that
 * is also true of a dealerless room with somebody still in it. A lone seat of a
 * room with no dealer leaving *is* the table closing, so that one is asked once,
 * and the question says what the answer does.
 *
 * A room is on this screen between hands: it falls back here when the hand it
 * played is given up because nobody is left to deal to (`clearHand` in
 * game/engine.ts), and a room that has not dealt yet waits here from the start.
 * That is where a seat that stepped away is waiting too: the table and the
 * showdown are the screens that offer the way back, and neither is drawn on this
 * phase, so the line under the ring carries it (`onAway`).
 *
 * A seat that was cleaned out is the other one the fallback can strand: the hand
 * that took its chips is what took the room down to one player to deal to, and a
 * seat with nothing on it is dealt nothing until it answers — so the wait asks the
 * same question the table and the showdown ask (`BustedSheet`). Without it the
 * room would wait for a player who is not being asked anything.
 */

/**
 * The column the room, the ring and the line under it are drawn in (designs/249
 * v4): under the room's own line at the top, and above whatever the bottom of the
 * screen holds — the way the deal is offered, or the way out. The two margins
 * round the picture are equal (`justify-content: centre`), so a smaller plate and
 * a line that appeared change the height of the picture, not its balance.
 */
const COLUMN_TOP = 50
const DEAL_TOP = 706
/** The last of the screen: the quiet way out, a thumb's box against the bottom. */
const EXIT_BOTTOM = 44
/** The room the deal leaves under the picture, measured from the frame's foot. */
const DEAL_BOTTOM = DESIGN_H - DEAL_TOP

/** The line under the ring: 24 below it, 15 of type. */
const STATUS_GAP = 24
const STATUS_TYPE = 15
const STATUS_HEIGHT = STATUS_GAP + STATUS_TYPE

export function SeatWait({
  state,
  onMove,
  onDealerMove,
  onLeave,
  onClose,
  onAway,
  onRevive,
  warnLostSeat = false,
  armed = false,
  sheet = false,
}: {
  state: TableState
  /** Ask for another seat: here every empty seat on the ring is one press away. */
  onMove: (seat: number) => void
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  /** Disband the room: what the dealer's board does instead of leaving a seat. */
  onClose: () => void
  /**
   * Step away from the seat, or come back to it. A seat that stepped away waits
   * the hands out on this screen when the room is short of players, and the table
   * and the showdown — the two screens that carry the way back — are not drawn here.
   */
  onAway: (away: boolean) => void
  /** Buy back in after being cleaned out: the two answers `BustedSheet` offers. */
  onRevive: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
  /** Dev gallery only: show the room-code sheet already open (designs/144). */
  sheet?: boolean
}) {
  const { t: tr } = useTranslation()
  const still = usePrefersReducedMotion()
  const unit = useUnit()
  // The picture is the room's plate and the ring, and the room it has is what the
  // line above it and the foot below it leave. Both are measured rather than
  // worked out: the plate changes size, the line under the ring comes and goes,
  // and the way out's row is a thumb's box the glass decides the height of. On a
  // frame of the design's shape the room holds the picture and nothing is scaled;
  // on a squarer one the block gives way as a whole, so the ring and the numbers
  // on it stay one picture instead of one part crossing the deal button or the way
  // out (issue #251).
  const column = useRef<HTMLDivElement>(null)
  const block = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const holding = column.current
    const picture = block.current
    if (holding === null || picture === null) return
    const read = () => {
      const room = holding.clientHeight
      const height = picture.offsetHeight
      if (room <= 0 || height <= 0) return
      // The block is drawn in the frame's unit, so its height is that unit's own
      // share of it: the scale that fits is the share of the one it has now.
      setScale((was) => {
        const next = Math.min(1, (was * room) / height)
        return Math.abs(next - was) < 0.002 ? was : next
      })
    }
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(holding)
    watcher.observe(picture)
    return () => watcher.disconnect()
  }, [])
  const move = dealerMove(state.dealer, state.hand, tr)
  const seated = state.seat
  const count = state.taken.filter(Boolean).length
  const alone = count <= 1
  // The plate is the bigger one while the table is one seat: the screen is the
  // room's until a second seat takes its share of it.
  const plate = alone ? 'first' : 'filling'
  // Leaving is closing only where nothing is left behind. A room with a dealer
  // keeps its table after its last seat goes (`leave` in worker/room.ts), so the
  // two ways out are two results there however few are sitting.
  const lastOut = alone && !state.hasDealer
  const beat = still ? undefined : `${MOVE_MS}ms var(--ease-out)`

  // The line names this seat's own condition rather than a person who may not be
  // there (designs/142 §4). A room with no dealer has nobody to wait for: its
  // first hand is the table's to start, so the seat holding the deal is offered
  // it as a button, and the line says only what the ring cannot — that the seat
  // stepped away, when it is dealt again, or how many are still missing.
  const status =
    state.away ? (
      // Away, and this is the only screen the room draws it: the way back is here
      // or it is nowhere, and without it the seat could not be dealt to again.
      <button
        type="button"
        onClick={() => onAway(false)}
        style={{
          padding: `${u(6)} ${u(24)}`,
          fontSize: t(13),
          lineHeight: 1,
          letterSpacing: '0.08em',
          color: 'var(--fg)',
        }}
      >
        {tr('away.back')}
      </button>
    ) : state.waitingForBigBlind ? (
      // The seat is back and the ring includes it, but nothing is dealt until the
      // big blind reaches it.
      tr('wait.untilBigBlind')
    ) : move !== null && state.hand > 0 ? (
      // A settled hand's next deal is nobody else's: a room with a dealer deals
      // its first hand from the board and never the hand a showdown left standing
      // (issue #252). So the seat holding that press is the one the table waits
      // on, and the line names it rather than the dealer it would otherwise point
      // at (issue #260).
      tr('wait.youDeal')
    ) : state.hasDealer ? (
      // A room with a dealer deals its first hand from the board, so no seat of it
      // is ever offered that deal (issue #252): the line is the whole of what this
      // screen can say about who starts the play.
      tr('wait.dealerStarts')
    ) : count < MIN_PLAYERS ? (
      tr('wait.missing', { rest: MIN_PLAYERS - count })
    ) : null

  return (
    <div className="screen">
      <LiveEdge on={move !== null} />

      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(30),
          textAlign: 'right',
          fontSize: t(13),
          color: 'var(--muted)',
        }}
      >
        {state.smallBlind}/{state.bigBlind}
        {state.ante > 0 ? tr('common.ante', { amount: state.ante }) : ''}
      </div>

      <div
        ref={column}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(COLUMN_TOP),
          // The foot of the column is the way out's own row, and the design's
          // place stops on it whichever frame this is drawn in: `footRoom` is
          // where that row ends, plus the room the deal button takes over it.
          bottom: `max(${y(move === null ? EXIT_BOTTOM : DEAL_BOTTOM)}, ${footRoom(move === null ? 0 : PILL_HEIGHT)})`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          // The deal arriving takes the room the way out had, and the picture
          // slides up into it rather than being redrawn there.
          transition: still ? undefined : `bottom ${beat}`,
        }}
      >
        {/* The block carries its own `--u`: the frame's unit where the room holds
            it, and the share of it that fits where the room does not. */}
        <div ref={block} style={{ flexShrink: 0, '--u': `${unit * scale}px` } as CSSProperties}>
          <RoomInvite code={state.roomId} open={sheet} plate={plate} />
          <SeatMap
            seats={state.seats}
            taken={state.taken}
            mine={seated}
            chosen={state.moveTo}
            onChoose={seated === null ? undefined : onMove}
            label={tr('wait.seated', { seated: count })}
          />
          {/* The line fades in rather than appearing, and the ring slides to make
              the room for it: `max-height` is what can be moved here, so the row
              is cut to nothing while there is nothing to say. */}
          <div
            style={{
              overflow: 'hidden',
              maxHeight: status === null ? 0 : u(STATUS_HEIGHT + 24),
              opacity: status === null ? 0 : 1,
              transition: still ? undefined : `max-height ${beat}, opacity ${beat}`,
            }}
          >
            <div
              style={{
                marginTop: u(STATUS_GAP),
                textAlign: 'center',
                fontSize: t(STATUS_TYPE),
                lineHeight: 1,
                color: 'var(--fg-64)',
              }}
            >
              {status}
            </div>
          </div>
        </div>
      </div>

      {move !== null && (
        <Pill
          primary
          onPress={() => onDealerMove(move.move)}
          style={{ top: `min(${y(DEAL_TOP)}, ${clearOfFoot(PILL_HEIGHT)})` }}
        >
          {move.label}
        </Pill>
      )}

      {/* The way out, twice while the two orders do different things: the seat, and
          the table. A room with a dealer keeps its table after the last seat goes,
          and a dealerless room with somebody in it has people to leave behind; a
          room with no board has only this screen, so the same question is here for
          both — the room lets a seat ask it while it is waiting for people, and
          refuses it once a hand is running. */}
      {lastOut ? (
        <LeaveConfirm
          onLeave={onLeave}
          warnLostSeat={warnLostSeat}
          armed={armed}
          note={tr('leave.lastOut')}
        />
      ) : (
        <>
          <LeaveConfirm
            onLeave={onLeave}
            warnLostSeat={warnLostSeat}
            armed={armed}
            style={{ left: x(24), right: 'auto' }}
          />
          <LeaveConfirm closing onLeave={onClose} style={{ left: 'auto', right: x(24) }} />
        </>
      )}

      {/* Last, so it covers both ways out: a cleaned-out seat's two answers are the
          sheet's own, and the quiet way out under a buy-back would be the same
          answer said twice. The room's code and QR stay above it — the room is
          waiting for people, and this seat is one of the people it waits for. */}
      {state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}
    </div>
  )
}
