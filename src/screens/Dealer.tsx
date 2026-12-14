import type { CSSProperties } from 'react'
import { BOARD_H, BOARD_W, boardBox, type BoardBox } from '../dealerBoard'
import { useTranslation } from 'react-i18next'
import { formatAmount, type DealerState } from '../game'
import { path } from '../routes'
import { Board, useBoardDeal } from '../ui/Board'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { Pill } from '../ui/Pill'
import { Qr } from '../ui/Qr'
import { useFrame } from '../ui/Stage'
import { u } from '../ui/design'
import { useCountUp } from '../ui/countUp'
import { useWakeLock } from '../ui/useWakeLock'
import type { Connection } from '../room'

/**
 * 10–11 — the room creator's screen (palm-dealer): the board the table is played
 * on, lying landscape while the players hold their own phones. Nothing here is
 * about a player: no seats, no stacks, no bets. What the room has to say to
 * everyone at once is the pot and the cards, and what a newcomer has to be told
 * is the code.
 *
 * Opening a room lands here rather than on a screen of its own, so the wait for
 * the first hand and the hand itself are two states of one screen: the code and
 * the QR while the seats fill, the board once they have. A table that falls back
 * to waiting for people — a hand that left too few to deal to — is the wait
 * again, with the room's own count under the code (issue #238). A room that is
 * closed takes the board with it, and that screen is `DealerClosed` below.
 *
 * The board is landscape whatever the glass is: the frame this screen is drawn in
 * is a phone held upright (ui/frame.ts), so the board is turned on the spot
 * inside it (see `boardStyle`) rather than the phone being asked to turn. Every
 * position below is a share of that box and every size is a multiple of a design
 * px of it — `--u`, set below from the box's own width, so the board lies the
 * same at every size and on a frame of any shape.
 */

/** The box the design draws the board in (`dealerBoard`). */
const DW = BOARD_W
const DH = BOARD_H

/**
 * The root both screens are drawn on: the board's box, turned as the glass asks,
 * and the box's own measure as `--u`.
 *
 * The board keeps its 844 x 390 whatever the frame is (`boardBox`), so one design
 * px of the board is not one design px of the frame: on a 320 x 568 phone the
 * frame's is 0.82 of the glass and the board's is 0.67. Everything on these
 * screens is a multiple of the board's — the places below, and the words and the
 * parts that draw themselves in `u()` — so the screen hands the measure down
 * rather than letting `Stage`'s frame unit decide it.
 */
const boardRoot = (board: BoardBox, turned: boolean) =>
  ({ ...boardStyle(board, turned), '--u': `${board.width / BOARD_W}px` }) as CSSProperties

const bx = (px: number) => `calc(100% / ${DW} * ${px})`
const by = (px: number) => `calc(100% / ${DH} * ${px})`

/**
 * The board's five, and the band they lie in, in the design px of the 844×390
 * box. A card is 1.44 times its width (`CARD_RATIO`), so it is the band that
 * bounds the width: the row comes out under the pot and stays clear of the box's
 * bottom edge, which is where the way out sits (`CORNER`) — a card wider than
 * that band runs into it, the pot and the corner taking the rest of the height
 * between them. `BOARD_X` centres what the five slots and their four gaps leave
 * of the width.
 */
export const CARD_W = 140
export const CARD_GAP = 12
export const CARD_Y = 128
/** The five slots centred in the box, wherever the box's edges are. */
export const BOARD_X = DW / 2 - (5 * CARD_W + 4 * CARD_GAP) / 2

/**
 * The white card a code is drawn on: the code, plus the band of card round it
 * twice over — 14 a side round the room-code label, 6 round the corner's. `qrCard`
 * rather than `card`, because the cards this screen deals are the other kind.
 *
 * The card and the code on it are design px of the board, like the code this
 * screen prints at 64 and the button under it: they scale with the board (`u`,
 * and the frame's own unit for the QR's drawing) rather than being a share of
 * it. A card taken from a share goes wrong both ways: narrower than the code it
 * carries, the code hangs out of the card, and wider, the band round the code
 * grows with it.
 */
const qrCard = (code: number, band: number) => code + band * 2
const WAIT_CODE = 122
const WAIT_BAND = 14
const CORNER_CODE = 44
const CORNER_BAND = 6

/**
 * The corner the way out sits in, per state. Its word is the board's own size
 * rather than the cap a reader's screen draws it at (`LeaveConfirm`).
 */
const CORNER: CSSProperties = { left: 'auto', right: u(4), bottom: 0, fontSize: u(13) }

/**
 * The first hand's press, under the QR on the wait and the width of it: the board's
 * own size, in the column a person scanning the screen with a phone already reads,
 * so the two things they do there — sit down with the code, or deal the hand — are
 * one column rather than two corners.
 */
const DEAL: CSSProperties = {
  left: bx(574),
  right: 'auto',
  top: by(282),
  width: u(150),
  height: u(52),
  borderRadius: u(26),
  fontSize: u(17),
}
const TOP_CORNER: CSSProperties = { left: 'auto', right: u(4), top: 0, bottom: 'auto', fontSize: u(13) }

export function Dealer({
  code,
  state,
  connection,
  error,
  onDeal,
  onLeave,
}: {
  /** The room's code, so the wait has something to show before the first snapshot. */
  code: string
  state: DealerState | null
  connection: Connection
  error: string | null
  /** Deal the room's first hand: the one press the board holds (issue #252). */
  onDeal: () => void
  onLeave: () => void
}) {
  const frame = useFrame()
  const board = boardBox(frame.width, frame.height)
  // The screen stays on while the board is up (issue #274): this device lies on
  // the table and nobody presses it, so a screen dimming under nobody's hand
  // takes the table with it — the code being scanned and the play being read are
  // both on it. `DealerClosed` is a table already gone, and asks for nothing.
  useWakeLock()
  const { t, i18n } = useTranslation()
  const unit = board.width / BOARD_W
  const waiting = state === null || state.phase === 'waiting'
  const roomId = state?.roomId ?? code
  // How many are sitting, read off the seats the board is sent: the count the
  // wait carries, and the same one a phone's wait screen counts.
  const seated = state === null ? null : state.players.length
  // The chips the board reads: what is settled in the middle, which does not move
  // while the table is betting and stands at the whole pot once the hand has
  // settled, until the showdown turns the hands up and it is counted down to
  // nothing (issue #252, #290). Chips going in are counted rather than announced,
  // so the number travels to what the room now holds.
  const pot = useCountUp(state === null ? 0 : state.settledPot)
  // The cards this screen is laying and turning: the row reads them from here so
  // that the beat the table watches is one beat (issue #226, #290). Until the room
  // has sent a state there is no board to compare against, so `null` rather than
  // an empty one: a board that is already out when this screen opens — a reload
  // mid-hand, or a phone joining one — is the table's, not a deal to play.
  const { dealt } = useBoardDeal(state === null ? null : state.community.length)
  const url = `${window.location.origin}${path.room(roomId)}`
  const trouble = connection === 'lost' ? t('common.connecting') : error
  // The room's first hand waits for this press (issue #252): the room deals none
  // of its own before a person has asked for it, and the board is the person here.
  // Every later hand is the room's or the seat that won the showdown, so the board
  // offers nothing once the play has begun.
  const firstHand = state !== null && state.hand === 0 && state.canDeal

  return (
    <div
      className="screen glass gesture"
      style={boardRoot(board, frame.turned)}
    >
      {waiting ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: bx(120),
              top: by(70),
              fontSize: u(9.5),
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.2em',
              color: 'var(--fg-50)',
            }}
          >
            {t('dealer.code')}
          </div>
          <div
            className="num"
            style={{
              position: 'absolute',
              left: bx(118),
              top: by(110),
              fontSize: u(64),
              lineHeight: 1,
              letterSpacing: '0.18em',
            }}
          >
            {roomId}
          </div>
          {/* The wait is the room's own count, in the seat wait screen's words
              (issue #238): how many are sitting, and what makes a hand dealable.
              The board is where the room has no other screen for either — a
              room with a dealer has no ring on it. */}
          <div
            style={{
              position: 'absolute',
              left: bx(120),
              top: by(190),
              fontSize: u(15),
              fontWeight: 500,
              lineHeight: 1,
              color: 'var(--fg-64)',
            }}
          >
            {seated === null ? '' : t('dealer.seated', { seated })}
          </div>
          <div
            style={{
              position: 'absolute',
              left: bx(574),
              top: by(112),
              width: qrCard(WAIT_CODE, WAIT_BAND) * unit,
              height: qrCard(WAIT_CODE, WAIT_BAND) * unit,
              borderRadius: u(18),
              background: 'var(--fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Qr text={url} size={WAIT_CODE * unit} />
          </div>
          {/* The first hand is the board's press (issue #252): the room deals
              none of its own before somebody asks, and with a dealer there is no
              seat to ask from. It appears once a hand could be dealt at all — two
              players with chips in front of them — and is gone for good after the
              first one. */}
          {firstHand && (
            <Pill primary onPress={onDeal} style={DEAL}>
              <span style={{ fontWeight: 600 }}>{t('deal.first')}</span>
            </Pill>
          )}
          <LeaveConfirm closing onLeave={onLeave} style={TOP_CORNER} />
        </>
      ) : (
        <>
          <div
            style={{
              position: 'absolute',
              left: bx(24),
              top: by(36),
              fontSize: u(12),
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.18em',
            }}
          >
            {roomId}
          </div>
          <div
            style={{
              position: 'absolute',
              left: bx(756),
              top: by(24),
              width: qrCard(CORNER_CODE, CORNER_BAND) * unit,
              height: qrCard(CORNER_CODE, CORNER_BAND) * unit,
              borderRadius: u(7),
              background: 'var(--fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Qr text={url} size={CORNER_CODE * unit} />
          </div>

          {/* The row is drawn before the pot, so a card on its way down to it
              passes behind the number rather than across it: the pot is what the
              chips are counted in, and it is never the thing obscured. The
              measure is this screen's own — a share of the box the board lies in
              rather than of a phone held upright. The box keeps the design's
              844 x 390 (`boardBox`), so the frame's unit is the board's own
              design px and a card is the same width as the slot it is placed in.
              The board cards the winning hand was made of stand out of the row
              after a showdown (`DealerState.used`) — indices into the board the
              room worked out where it holds the cards, so what the table already
              has in front of it is all this screen is told. */}
          <Board
            cards={state.community}
            used={state.used}
            width={CARD_W * unit}
            top={by(CARD_Y)}
            place={(index) => bx(BOARD_X + index * (CARD_W + CARD_GAP))}
            dealt={dealt}
          />

          {/* The pot is at the top of the box rather than a third of the way
              down it: the height it holds is the band the cards take (see
              `CARD_Y`), and the room's code and the QR share that top line. */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: by(40),
              transform: 'translateX(-50%)',
              fontSize: u(10),
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.18em',
              color: 'var(--fg-50)',
            }}
          >
            {t('table.pot')}
          </div>
          <div
            className="num"
            style={{
              position: 'absolute',
              left: '50%',
              top: by(56),
              transform: 'translateX(-50%)',
              fontSize: u(58),
              lineHeight: 1,
              color: 'var(--acc)',
            }}
          >
            {formatAmount(pot, i18n.language)}
          </div>

          {/* Nothing to press once the play is under way: the street the betting
              closed is opened by the room two seconds later, and the deal a
              showdown leaves standing belongs to the seat that won it (issue
              #252). */}
          <LeaveConfirm closing onLeave={onLeave} style={CORNER} />
        </>
      )}

      {trouble !== null && (
        <div
          style={{
            position: 'absolute',
            left: bx(24),
            bottom: by(18),
            fontSize: u(11),
            lineHeight: 1,
            color: 'var(--fg-50)',
          }}
        >
          {trouble}
        </div>
      )}
    </div>
  )
}

/**
 * The board of a table that is no longer there: the room was closed from outside,
 * so the code has nobody left to invite, the cards are a hand nobody is playing
 * and the pot is chips nobody can win. None of them is drawn — what is left is
 * the sentence a player's phone is given (`RoomClosed`) and the way home
 * (issue #238).
 *
 * It is drawn in the board's box rather than as a phone screen, because that is
 * the screen this one replaces: the dealer's device lies the same way it did
 * while the table was there, and the sentence is the whole of the glass.
 */
export function DealerClosed({ onHome }: { onHome: () => void }) {
  const { t } = useTranslation()
  const frame = useFrame()
  const board = boardBox(frame.width, frame.height)
  return (
    <div className="screen glass gesture" style={boardRoot(board, frame.turned)}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: by(118),
          textAlign: 'center',
          fontSize: u(30),
          fontWeight: 500,
          lineHeight: 1,
          letterSpacing: '0.04em',
        }}
      >
        {t('roomClosed.title')}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: by(168),
          textAlign: 'center',
          fontSize: u(12),
          lineHeight: 1,
          color: 'var(--muted)',
        }}
      >
        {t('roomClosed.dealerNote')}
      </div>
      <Pill
        primary
        onPress={onHome}
        style={{
          left: '50%',
          right: 'auto',
          top: by(226),
          width: u(240),
          marginLeft: u(-120),
          height: u(52),
          borderRadius: u(26),
          // The pill's word is part of the picture here too (see `CORNER`).
          fontSize: u(17),
        }}
      >
        <span style={{ fontWeight: 600 }}>{t('common.home')}</span>
      </Pill>
    </div>
  )
}

/**
 * Where the board is drawn: a box with the frame's two sides swapped, turned a
 * quarter turn about its middle, so the board lies landscape in the glass rather
 * than the phone being asked to turn. Pinned to the frame rather than to the
 * screen, so the middle it turns about is the middle of the glass — and because
 * the frame itself is turned when the glass is landscape (ui/frame.ts), the
 * board's turn is the other way there: the two quarter turns add up to none, and
 * the board lies landscape in the glass either way.
 *
 * Hit testing follows a transform, so the buttons and the way out stay under the
 * finger where they are drawn.
 */
function boardStyle(board: BoardBox, turned: boolean): CSSProperties | undefined {
  if (!board.turned) return undefined
  return {
    position: 'fixed',
    left: '50%',
    top: '50%',
    width: board.width,
    height: board.height,
    transform: `translate(-50%,-50%) rotate(${turned ? -90 : 90}deg)`,
  }
}
