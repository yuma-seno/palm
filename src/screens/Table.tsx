import { useEffect, useRef, useState } from 'react'
import { BetZone } from '../table/BetZone'
import { CallChips } from '../table/CallChips'
import { CommitLine } from '../table/CommitLine'
import { DragLayer } from '../table/DragLayer'
import { FirstHint } from '../table/FirstHint'
import { Hand } from '../table/Hand'
import { Knock } from '../table/Knock'
import { OddsPanel } from '../table/OddsPanel'
import { Stack } from '../table/Stack'
import { useBetDrag } from '../table/useBetDrag'
import { Felt } from '../ui/Felt'
import { LiveEdge } from '../ui/LiveEdge'
import { Y_COMMIT, y, Y_STATE } from '../ui/design'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { vibrate } from '../haptics'
import { sound } from '../sound'
import { handOdds, type CategoryOdds } from '../../game/odds'
import type { Action, TableState } from '../game'
import type { DragView } from '../table/useBetDrag'

/**
 * 05, 06, 07 and 08 — one screen. It is nearly empty when it is not your turn,
 * and on your turn it grows only what you can act on: the call chips, the line,
 * and the word. Every action is a gesture on this screen (spec §2, principle 4).
 */
export function Table({
  state,
  showHint,
  onAction,
  onAway,
  onHintDone,
  peek,
  arm,
  carried,
}: {
  state: TableState
  showHint: boolean
  onAction: (action: Action, amount?: number) => void
  /** Step away from the table, or come back to it. The room keeps the seat. */
  onAway: (away: boolean) => void
  onHintDone: () => void
  /** Dev gallery only: hold the hand's lifted state open without a gesture. */
  peek?: boolean
  /** Dev gallery only: hold the armed fold carry open without a gesture. */
  arm?: boolean
  /** Dev gallery only: show chips mid-carry, as if a drag were running. */
  carried?: { drag: DragView; from: { x: number; y: number } }
}) {
  const root = useRef<HTMLDivElement>(null)
  const [lineY, setLineY] = useState(500)
  const [heldPeek, setPeeking] = useState(false)
  const peeking = peek ?? arm ?? heldPeek
  const [odds, setOdds] = useState<CategoryOdds[]>([])
  const oddsOf = useRef<{ cards: string; odds: CategoryOdds[] } | null>(null)
  const [folded, setFolded] = useState(false)
  const grabFrom = useRef({ x: 0, y: 0 })
  const longPress = useRef(0)

  useEffect(() => {
    const measure = () => setLineY((root.current?.clientHeight ?? 844) * (Y_COMMIT / 844))
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  // A new hand hands you cards again, whatever you did with the last ones.
  useEffect(() => setFolded(false), [state.phase])

  const { drag, begin, promoteToAllIn } = useBetDrag({
    min: state.minBet,
    max: state.stack + state.bet,
    step: state.bigBlind,
    lineY,
    onCross: () => {
      vibrate('medium')
      sound.chip()
    },
    onCommit: (action, amount) => {
      vibrate('medium')
      sound.confirm()
      onAction(action, amount)
    },
  })

  // A fixed carry (dev gallery) reads the same to the rest of the screen as a
  // real one: the things that step back while chips are in hand step back here.
  const carrying = drag !== null || carried !== undefined

  useEffect(() => {
    const clear = () => window.clearTimeout(longPress.current)
    window.addEventListener('pointerup', clear)
    window.addEventListener('pointercancel', clear)
    return () => {
      window.removeEventListener('pointerup', clear)
      window.removeEventListener('pointercancel', clear)
    }
  }, [])

  const centreOf = (element: Element) => {
    const rect = element.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }

  const grabStack = (event: React.PointerEvent) => {
    if (!state.isTurn || drag !== null) return
    grabFrom.current = centreOf(event.currentTarget)
    begin('bet', event)
    window.clearTimeout(longPress.current)
    longPress.current = window.setTimeout(promoteToAllIn, 450)
  }

  const grabCall = (event: React.PointerEvent) => {
    if (!state.isTurn || drag !== null) return
    grabFrom.current = centreOf(event.currentTarget)
    begin('call', event, state.callAmount)
  }

  // Lifting the cards is the only thing that asks for the odds, so they are
  // sampled here rather than on a render: sampling a preflop board walks a few
  // thousand runouts, and the felt deals a street on renders of its own. The
  // result is kept per set of cards, so pressing again costs nothing.
  const readOdds = () => {
    const cards = [...state.holeCards, ...state.community]
      .map((card) => `${card.rank}${card.suit}`)
      .join('')
    if (oddsOf.current?.cards !== cards) {
      oddsOf.current = { cards, odds: handOdds(state.holeCards, state.community) }
    }
    return oddsOf.current.odds
  }

  const lift = (on: boolean) => {
    setPeeking(on)
    if (on) setOdds(readOdds())
  }

  const fold = () => {
    if (!state.isTurn) return
    setFolded(true)
    vibrate('heavy')
    sound.flip()
    onAction('fold')
  }

  const checking = () => {
    vibrate('light')
    sound.confirm()
    onAction('check')
  }

  return (
    // A player seated after the game has started never passes the waiting screen
    // that asks for the whole screen, so the table asks on their first tap. The
    // screen keeps no flag of its own: it unmounts for the showdown between hands.
    <div ref={root} className="screen gesture" onPointerDown={enterFullscreenOnce}>
      <Felt />
      <LiveEdge on={state.isTurn} />

      {/* Stepping away, and the way back. It sits in the top corner, as far from
          the felt's gestures as the screen gets, in the quietest weight the text
          scale has: it is what a player reaches for when they are putting the
          phone down, not something to catch on the way to a bet. No question is
          asked — the seat and the chips on it stay — and the room answers with
          the snapshot that turns the word below into 離席中. */}
      <button
        type="button"
        onClick={() => onAway(!state.away)}
        style={{
          position: 'absolute',
          right: 8,
          top: 'calc(var(--safe-top) + 2px)',
          minWidth: 44,
          minHeight: 44,
          padding: '10px 14px',
          fontSize: 12,
          letterSpacing: '0.08em',
          color: state.away ? 'var(--fg)' : 'var(--fg-50)',
        }}
      >
        {state.away ? '復席' : '離席'}
      </button>

      {/* One word at the top of the felt: whose move it is, or that this seat is
          not at the table. Away takes the turn's place, because there is no turn
          to announce — the hand in progress folded this player out of it and the
          next one is dealt without them. */}
      {(state.away || (state.isTurn && !peeking)) && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: y(Y_STATE - 10),
            textAlign: 'center',
            fontSize: 13,
            letterSpacing: '0.18em',
            textIndent: '0.18em',
            color: state.away ? 'var(--fg-50)' : 'var(--acc)',
          }}
        >
          {state.away ? '離席中' : 'あなたの番'}
        </div>
      )}

      <BetZone amount={state.bet} dim={!state.isTurn || carrying || peeking} />

      {(state.isTurn || carrying) && (
        <CommitLine lit={drag?.past ?? carried?.drag.past ?? false} />
      )}

      {/* A bet to call cannot be knocked past — chips are the only answer, so
          the knock is off while one is on the table. */}
      <Knock
        enabled={state.isTurn && !carrying && state.callAmount === 0}
        onCheck={checking}
      />

      {state.isTurn && state.callAmount > 0 && !carrying && !peeking && (
        <CallChips amount={state.callAmount} onGrab={grabCall} />
      )}

      <Stack stack={state.stack} dim={carrying} onGrab={grabStack} />

      {peeking && <div className="layer" style={{ background: 'rgba(8,8,10,0.26)' }} />}

      {state.holeCards.length > 0 && (
        <Hand
          cards={state.holeCards}
          folded={folded}
          dimmed={carrying}
          peek={peek}
          arm={arm}
          onPeek={lift}
          onFold={fold}
        />
      )}

      {/* The dev gallery holds the lift open without a gesture, so its picture
          asks for the odds on the render that draws it. */}
      <OddsPanel odds={peek === true ? readOdds() : odds} peeking={peeking} />

      {drag !== null ? (
        <DragLayer drag={drag} from={grabFrom.current} />
      ) : carried ? (
        <DragLayer drag={carried.drag} from={carried.from} />
      ) : null}

      {showHint && <FirstHint onDone={onHintDone} />}
    </div>
  )
}
