import type { Chord } from '../chords'
import { mod, type SpelledNote } from '../notes'
import { DRONE_VOICES, type DroneFollow } from '../droneTypes'

// MIDI of the lowest voice: the root sits in octave 2 (C2 is 36), moved by the octave setting.
const BASE = 36
const LOW = 24
const HIGH = 96
// How far a voice may travel to the next chord in Shared notes.
const REACH = 7

const above = (pc: number, floor: number) => floor + 1 + mod(pc - floor - 1, 12)

const rootMidi = (pc: number, octave: number) => BASE + mod(pc, 12) + 12 * octave

// Stacks pitch classes upward from a root, each one the first of its pitch class above the previous voice.
function stack(root: number, pcs: number[]): number[] {
  const out = [root]
  for (const pc of pcs) out.push(above(pc, out[out.length - 1]))
  return out
}

function keyVoicing(scale: SpelledNote[], octave: number): number[] {
  const tonic = rootMidi(scale[0].pc, octave)
  const fifth = mod(scale[4].pc - scale[0].pc, 12)
  const second = mod(scale[1].pc - scale[0].pc, 12)
  return [tonic, tonic + fifth, tonic + 12, tonic + 24 + second]
}

function rootVoicing(chord: Chord, octave: number): number[] {
  const root = rootMidi(chord.root.pc, octave)
  const fifth = chord.intervals[2]
  return [root, root + fifth, root + 12, root + 12 + fifth]
}

// Root, fifth, third, then the seventh or the next colour tone, or the root again on a triad.
function openVoicing(chord: Chord, octave: number): number[] {
  const t = chord.tones.map((n) => n.pc)
  const upper = t[3] ?? t[0]
  return stack(rootMidi(t[0], octave), [t[2], t[1], upper])
}

const distinct = (pitches: number[]) => new Set(pitches.map((p) => mod(p, 12))).size

// The next voicing for Shared notes. Bottom-up, no crossing and no unison. In order of priority: cover as many
// chord notes as the voices allow, keep the most held notes, move the least. Ties go to the first found.
function lead(prev: number[], chord: Chord): number[] {
  const pcs = new Set(chord.tones.map((n) => n.pc))
  const goal = Math.min(prev.length, pcs.size)
  const options = prev.map((p) => {
    const out: number[] = []
    for (let m = Math.max(LOW, p - REACH); m <= Math.min(HIGH, p + REACH); m++) if (pcs.has(mod(m, 12))) out.push(m)
    return out.sort((a, b) => Math.abs(a - p) - Math.abs(b - p) || a - b)
  })
  let best: number[] | null = null
  let score = [-1, -1, -Infinity]
  const pick: number[] = []
  const walk = (i: number) => {
    if (i === prev.length) {
      const s = [
        Math.min(goal, distinct(pick)),
        pick.filter((m, k) => m === prev[k]).length,
        -pick.reduce((sum, m, k) => sum + Math.abs(m - prev[k]), 0),
      ]
      if (s[0] > score[0] || (s[0] === score[0] && (s[1] > score[1] || (s[1] === score[1] && s[2] > score[2])))) {
        score = s
        best = [...pick]
      }
      return
    }
    for (const m of options[i]) {
      if (i > 0 && m <= pick[i - 1]) continue
      pick.push(m)
      walk(i + 1)
      pick.pop()
    }
  }
  walk(0)
  return best ?? openVoicing(chord, Math.round((prev[0] - rootMidi(chord.root.pc, 0)) / 12))
}

// The MIDI note of every voice on every chord, voice 1 (the highest) first. Computed from the first chord
// forward, so a start in the middle of the progression and the loop back to the top hear the same notes.
export function droneVoicing(follow: DroneFollow, scale: SpelledNote[], chords: Chord[], octave = 0): number[][] {
  if (chords.length === 0) return []
  const up: number[][] = []
  if (follow === 'key') {
    const v = keyVoicing(scale, octave)
    for (let i = 0; i < chords.length; i++) up.push(v)
  } else if (follow === 'root') {
    for (const c of chords) up.push(rootVoicing(c, octave))
  } else {
    up.push(openVoicing(chords[0], octave))
    for (let i = 1; i < chords.length; i++) up.push(lead(up[i - 1], chords[i]))
  }
  return up.map((v) => v.slice(0, DRONE_VOICES).reverse())
}
