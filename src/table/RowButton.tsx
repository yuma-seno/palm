import { u } from '../ui/design'

/**
 * One button of a row of answers: the same 58 and the same 29 as the pill a
 * screen commits with, but sharing the width rather than owning it. A row is for
 * two or three answers of one question — the actions of a turn, or what a seat
 * with no chips does next — where a column of full-width pills would read as a
 * list of one thing after another.
 *
 * `fill` is the answer the row is really asking for; the outlined ones are the
 * other two thirds of a turn.
 */
export function RowButton({
  label,
  fontSize,
  tone = 'outline',
  onPress,
}: {
  label: string
  /** 12 for a word that has to fit a third of the row, 15 for one that has half. */
  fontSize: number
  tone?: 'outline' | 'fill'
  onPress: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        flex: 1,
        height: u(58),
        borderRadius: u(29),
        fontSize: u(fontSize),
        whiteSpace: 'nowrap',
        background: tone === 'fill' ? 'var(--fg)' : 'var(--bg-800)',
        color: tone === 'fill' ? 'var(--bg-950)' : 'var(--fg)',
        border: `1px solid ${tone === 'fill' ? 'transparent' : 'rgba(246, 244, 238, 0.14)'}`,
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
}
