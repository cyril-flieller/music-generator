import { describe, expect, it } from 'vitest'
import type { MelodyTrack } from '../audio/transport'
import { remapDegree, remapTracks } from './transposeTracks'

const MAJOR = 'major-0'
const MINOR = 'major-5'
const C = (mode: string) => ({ key: 'C', mode })

const track = (midis: number[], transpose = 0): MelodyTrack => ({
  kind: 'pianoRoll',
  id: 1,
  name: 'Lead',
  notes: midis.map((midi, i) => ({ step: i * 2, length: 2, midi })),
  sound: 'lead',
  on: true,
  transpose,
})

const midis = (t: MelodyTrack[]) => t[0].notes.map((n) => n.midi)

// C4 D4 E4 F4 G4 A4 B4
const SCALE = [60, 62, 64, 65, 67, 69, 71]

describe('remapTracks key change', () => {
  it('moves C major to D major up two semitones', () => {
    const out = remapTracks([track(SCALE)], { key: 'C', mode: MAJOR }, { key: 'D', mode: MAJOR })
    expect(midis(out)).toEqual(SCALE.map((m) => m + 2))
  })

  it('takes the nearest direction', () => {
    const up = remapTracks([track([60])], { key: 'C', mode: MAJOR }, { key: 'G', mode: MAJOR })
    expect(midis(up)).toEqual([55])
    const down = remapTracks([track([60])], { key: 'C', mode: MAJOR }, { key: 'F', mode: MAJOR })
    expect(midis(down)).toEqual([65])
  })

  it('sends a tritone down', () => {
    const out = remapTracks([track(SCALE)], { key: 'C', mode: MAJOR }, { key: 'F#', mode: MAJOR })
    expect(midis(out)).toEqual(SCALE.map((m) => m - 6))
  })

  it('shifts chromatic notes with the key', () => {
    const out = remapTracks([track([61, 66])], { key: 'C', mode: MAJOR }, { key: 'D', mode: MAJOR })
    expect(midis(out)).toEqual([63, 68])
  })

  it('restores the notes after a key change and back', () => {
    const notes = [48, 60, 61, 64, 71, 79]
    for (const key of ['D', 'Eb', 'F', 'G', 'A', 'B']) {
      const there = remapTracks([track(notes)], { key: 'C', mode: MAJOR }, { key, mode: MAJOR })
      const back = remapTracks(there, { key, mode: MAJOR }, { key: 'C', mode: MAJOR })
      expect(midis(back)).toEqual(notes)
    }
  })

  it('returns the same tracks when nothing changes', () => {
    const tracks = [track(SCALE)]
    expect(remapTracks(tracks, C(MAJOR), C(MAJOR))).toBe(tracks)
  })
})

describe('remapTracks mode change', () => {
  it('maps C major to C minor by degree: E to Eb, A to Ab, B to Bb', () => {
    const out = remapTracks([track(SCALE)], C(MAJOR), C(MINOR))
    expect(midis(out)).toEqual([60, 62, 63, 65, 67, 68, 70])
  })

  it('keeps the octave of each note', () => {
    const out = remapTracks([track([40, 52, 76, 88])], C(MAJOR), C(MINOR))
    expect(midis(out)).toEqual([39, 51, 75, 87])
  })

  it('maps C major to A minor by degree onto the nearest A', () => {
    const out = remapTracks([track(SCALE)], C(MAJOR), { key: 'A', mode: MINOR })
    // A is 3 semitones below C: A3 is the tonic, then B C D E F G of A natural minor
    expect(midis(out)).toEqual([57, 59, 60, 62, 64, 65, 67])
  })

  it('keeps a chromatic note at its offset above the degree below it', () => {
    // C#4 is one over C, F#4 one over F: both keep that offset
    const out = remapTracks([track([61, 66])], C(MAJOR), C(MINOR))
    expect(midis(out)).toEqual([61, 66])
    // G#4 is one over G, which stays G
    expect(midis(remapTracks([track([68])], C(MAJOR), C(MINOR)))).toEqual([68])
    // Bb4 is one over A, which becomes Ab: it lands one over Ab
    expect(midis(remapTracks([track([70])], C(MAJOR), C(MINOR)))).toEqual([69])
  })

  it('restores the notes after a mode change and back when the notes are in the scale', () => {
    const there = remapTracks([track(SCALE)], C(MAJOR), C(MINOR))
    const back = remapTracks(there, C(MINOR), C(MAJOR))
    expect(midis(back)).toEqual(SCALE)
  })

  it('maps by relative position when the scales differ in size', () => {
    const major = [0, 2, 4, 5, 7, 9, 11]
    const pentatonic = [0, 2, 4, 7, 9]
    // degree index scaled by 5/7 and rounded: 0 1 2 3 4 5 6 -> 0 1 1 2 3 4 4
    const out = SCALE.map((m) => remapDegree(m, 0, major, 0, pentatonic))
    expect(out).toEqual([60, 62, 62, 64, 67, 69, 69])
    // a degree that rounds past the last one wraps to the next tonic
    expect(remapDegree(71, 0, major, 0, [0, 3, 7])).toBe(72)
  })
})

describe('remapTracks leaves the rest alone', () => {
  it('keeps timing, length and the transpose of the track', () => {
    const [out] = remapTracks([track(SCALE, 5)], C(MAJOR), { key: 'E', mode: MINOR })
    const [src] = [track(SCALE, 5)]
    expect(out.transpose).toBe(5)
    expect(out.notes.map(({ step, length }) => ({ step, length }))).toEqual(
      src.notes.map(({ step, length }) => ({ step, length })),
    )
  })

  it('clamps to the MIDI range', () => {
    const out = remapTracks([track([0, 127])], C(MAJOR), { key: 'F', mode: MAJOR })
    expect(midis(out)).toEqual([5, 127])
    const down = remapTracks([track([0, 125])], C(MAJOR), { key: 'G', mode: MAJOR })
    expect(midis(down)).toEqual([0, 120])
  })
})
