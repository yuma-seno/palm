import { u, x, y } from '../ui/design'

/**
 * 〔3番 ⌄〕 — the seat this device holds, made pressable (designs/134,
 * palm-away-states). Pressing it opens the sheet the seat is moved from.
 *
 * While a move waits it reads 〔3番 → 7番〕: the seat number does not move until
 * the deal moves it, so the chip says where this seat is *and* where it asked to
 * be. The arrow is drawn rather than typed, because the phone's font is not a
 * font this app controls.
 */
export function SeatChip({
  seat,
  moveTo,
  onPress,
}: {
  seat: number
  /** The seat a move is waiting for, if one is. */
  moveTo?: number | null
  onPress: () => void
}) {
  const waiting = moveTo !== null && moveTo !== undefined
  return (
    <button
      type="button"
      aria-label={`${seat + 1}番から席を移動`}
      onClick={onPress}
      style={{
        position: 'absolute',
        right: x(24),
        top: y(33),
        height: u(30),
        padding: `0 ${u(12)}`,
        display: 'inline-flex',
        alignItems: 'center',
        gap: u(6),
        borderRadius: u(15),
        background: 'var(--bg-800)',
        border: '1px solid rgba(246, 244, 238, 0.18)',
        fontSize: u(13),
        fontWeight: 500,
        color: 'var(--fg)',
        fontVariantNumeric: 'tabular-nums',
        cursor: 'pointer',
      }}
    >
      <span>{seat + 1}番</span>
      {waiting && (
        <>
          <svg
            width="12"
            height="8"
            viewBox="0 0 13 8"
            fill="none"
            aria-hidden="true"
            style={{ display: 'block', color: 'var(--fg-50)' }}
          >
            <path
              d="M0.75 4H12.25M8.5 1 11.5 4 8.5 7"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{moveTo + 1}番</span>
        </>
      )}
      <svg
        width="6"
        height="4"
        viewBox="0 0 6 4"
        fill="none"
        aria-hidden="true"
        style={{ display: 'block', color: 'var(--fg-50)' }}
      >
        <path
          d="M0.75 0.75 3 3l2.25-2.25"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}
