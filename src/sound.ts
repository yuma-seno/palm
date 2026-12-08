/**
 * The three sounds the app has (spec §6): a chip touching, a card turning, a
 * confirmation. Synthesised so the shell stays small and works offline.
 */
let ctx: AudioContext | null = null

function audio(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function noise(duration: number, type: BiquadFilterType, frequency: number, gain: number) {
  const ac = audio()
  const frames = Math.floor(ac.sampleRate * duration)
  const buffer = ac.createBuffer(1, frames, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2
  }
  const source = ac.createBufferSource()
  source.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = type
  filter.frequency.value = frequency
  const amp = ac.createGain()
  amp.gain.value = gain
  source.connect(filter).connect(amp).connect(ac.destination)
  source.start()
}

function tone(frequency: number, duration: number, gain: number, type: OscillatorType = 'sine') {
  const ac = audio()
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = type
  osc.frequency.value = frequency
  amp.gain.setValueAtTime(gain, ac.currentTime)
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration)
  osc.connect(amp).connect(ac.destination)
  osc.start()
  osc.stop(ac.currentTime + duration)
}

export const sound = {
  /** A chip landing on the felt. */
  chip: () => noise(0.06, 'bandpass', 2400, 0.5),
  /** A card leaving the pack. */
  flip: () => noise(0.12, 'highpass', 1400, 0.22),
  /** The one confirmation: low, short, and it does not bounce (spec §5, rule 2). */
  confirm: () => {
    tone(180, 0.16, 0.18, 'triangle')
    tone(90, 0.18, 0.12)
    noise(0.03, 'bandpass', 1800, 0.3)
  },
}
