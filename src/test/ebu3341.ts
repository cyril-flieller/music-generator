import { loudness, RATE, STEREO } from './loudness'

// Test cases 1 to 6 of EBU Tech 3341 (2023), Table 1, https://tech.ebu.ch/docs/tech/tech3341.pdf
// Not covered: 7 and 8 (authentic programme files), 9 to 11 and 13 to 14 (short-term window, or maxima read on a 20 ms
// grid, which this meter does not have), 15 to 23 (true peak). The expected values are LUFS, the tolerance is 0.1.
export const TOLERANCE = 0.1

const tone = (seconds: number, dbfs: number) => {
  const samples = new Float32Array(Math.round(seconds * RATE))
  const amplitude = 10 ** (dbfs / 20)
  for (let i = 0; i < samples.length; i++) samples[i] = amplitude * Math.sin((2 * Math.PI * 1000 * i) / RATE)
  return samples
}

const join = (parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

const stereo = (...tones: [seconds: number, dbfs: number][]) => {
  const samples = join(tones.map(([seconds, dbfs]) => tone(seconds, dbfs)))
  return { channels: [samples, samples], weights: STEREO }
}

interface Case {
  name: string
  signal: () => { channels: Float32Array[]; weights: number[] }
  integrated: number
  momentary?: number
}

export const EBU_CASES: Case[] = [
  { name: '1: 1 kHz stereo, -23 dBFS', signal: () => stereo([20, -23]), integrated: -23, momentary: -23 },
  { name: '2: 1 kHz stereo, -33 dBFS', signal: () => stereo([20, -33]), integrated: -33, momentary: -33 },
  {
    name: '3: -36, -23, -36 dBFS (relative gate)',
    signal: () => stereo([10, -36], [60, -23], [10, -36]),
    integrated: -23,
  },
  {
    name: '4: -72, -36, -23, -36, -72 dBFS (both gates)',
    signal: () => stereo([10, -72], [10, -36], [60, -23], [10, -36], [10, -72]),
    integrated: -23,
  },
  {
    name: '5: -26, -20, -26 dBFS',
    signal: () => stereo([20, -26], [20.1, -20], [20, -26]),
    integrated: -23,
  },
  {
    name: '6: 5.0 channels, L R -28, C -24, Ls Rs -30 dBFS',
    signal: () => {
      const [l, r, c, ls, rs] = [-28, -28, -24, -30, -30].map((dbfs) => tone(20, dbfs))
      return { channels: [l, r, c, ls, rs], weights: [1, 1, 1, 1.41, 1.41] }
    },
    integrated: -23,
  },
]

export interface CaseResult {
  name: string
  integrated: number
  expectedIntegrated: number
  momentary: number
  expectedMomentary: number | null
}

export function runEbuCases(): CaseResult[] {
  return EBU_CASES.map(({ name, signal, integrated, momentary }) => {
    const { channels, weights } = signal()
    const measured = loudness(channels, weights)
    return {
      name,
      integrated: measured.lufs,
      expectedIntegrated: integrated,
      momentary: measured.momentary,
      expectedMomentary: momentary ?? null,
    }
  })
}
