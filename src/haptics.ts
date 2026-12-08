/**
 * Haptics. iOS Safari has no `navigator.vibrate`, so a confirmation is never
 * carried by this alone: the line's light and the sound carry it, and this rides
 * along on Android.
 */
type Strength = 'light' | 'medium' | 'heavy'

const MS: Record<Strength, number> = { light: 8, medium: 18, heavy: 32 }

export function vibrate(strength: Strength) {
  navigator.vibrate?.(MS[strength])
}
