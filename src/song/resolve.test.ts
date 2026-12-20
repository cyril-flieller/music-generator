import { describe, expect, it } from 'vitest'
import type { DrumVoice, Hit } from '../theory/drums'
import { RHYTHMS } from '../theory/bass'
import { pianoRoll } from './fixtures'
import { resolveScene } from './resolve'
import { defaultBass, defaultDrums, defaultScene } from './scene'
import { newSong } from './song'
import type { Scene, SceneChords } from './types'

const song = newSong(() => 'song')

const slot = (degree: number, type: 'triad' | '7') => ({ degree, type, locked: false })

// C, G, Am7, F in C major: every expected value below is written out by hand from this progression.
function baseScene(): Scene {
  const scene = defaultScene(() => 'scene')
  return {
    ...scene,
    chords: {
      ...scene.chords,
      key: 'C',
      mode: 'major-0',
      rhythm: 'quarters',
      changes: 'bar',
      phrase: 'same',
      sound: 'keys',
      slots: [slot(0, 'triad'), slot(4, 'triad'), slot(5, '7'), slot(3, 'triad')],
    },
    bass: { ...defaultBass(), style: 'root-fifth', rhythm: 'quarters', options: { jazz: false, fill: false } },
    drums: { ...defaultDrums(), pattern: 'rock', kit: 'acoustic' },
  }
}

const withChords = (patch: Partial<SceneChords>): Scene => {
  const scene = baseScene()
  return { ...scene, chords: { ...scene.chords, ...patch } }
}

const symbols = (scene: Scene) => resolveScene(scene, song.bpm).chords.map((c) => c.symbol)
const voiced = (scene: Scene) => {
  const out = resolveScene(scene, song.bpm)
  return out.chords.map((_, i) => out.voicingFor(i))
}
const midiOf = (scene: Scene) => voiced(scene).map((v) => v.midi)
const bassMidi = (scene: Scene) => resolveScene(scene, song.bpm).bass.map((bar) => bar.map((n) => n.midi))
const rows = (scene: Scene) =>
  Object.fromEntries(
    Object.entries(resolveScene(scene, song.bpm).drumRows)
      .map(([voice, hits]) => [voice, hits.join('')])
      .filter(([, hits]) => /[^.]/.test(hits)),
  )

// Each bar leans toward the next root: the 5th above when it is higher, the 5th or the octave below when it is lower.
const ROOT_FIFTH = [
  [36, 36, 31, 31],
  [31, 31, 43, 43],
  [33, 33, 45, 45],
  [41, 41, 29, 29],
]

describe('resolveScene chords', () => {
  it('builds the chords of the progression in the key and mode of the scene', () => {
    expect(symbols(baseScene())).toEqual(['C', 'G', 'Am7', 'F'])
  })

  it('voices the piano', () => {
    expect(voiced(baseScene())).toEqual([
      { midi: [60, 64, 67] },
      { midi: [59, 62, 67] },
      { midi: [57, 60, 64, 67] },
      { midi: [57, 60, 65] },
    ])
  })

  it('always plays the piano voicing, whatever the guitar setup of the scene', () => {
    const piano = voiced(baseScene())
    const guitar = withChords({
      tuningId: 'dropD',
      shapeChoices: { 2: { key: 'dropD:Am7', index: 1 }, 3: { key: 'dropD:F', index: 1 } },
    })
    expect(voiced(guitar)).toEqual(piano)
    expect(voiced(withChords({ tuningId: 'nope' }))).toEqual(piano)
  })

  it('applies a forced piano voicing and voice-leads the next chords from it', () => {
    const forced = midiOf(withChords({ pianoChoices: { 1: { key: 'G', index: 2 } } }))
    expect(forced).toEqual([
      [60, 64, 67],
      [62, 67, 71],
      [64, 67, 69, 72],
      [65, 69, 72],
    ])
  })

  it('ignores a forced piano voicing recorded for another chord', () => {
    const stale = midiOf(withChords({ pianoChoices: { 1: { key: 'nope', index: 2 } } }))
    expect(stale).toEqual(midiOf(baseScene()))
  })

  it('takes the chord rhythm from the scene and its phrase', () => {
    expect(resolveScene(baseScene(), song.bpm).chordRhythms).toEqual(['quarters', 'quarters', 'quarters', 'quarters'])
    const phrased = resolveScene(withChords({ phrase: 'buildUp', rhythm: 'eighths', changes: 'push' }), song.bpm)
    expect(phrased.chordRhythms).toEqual(['sustain', 'halves', 'quarters', 'eighths'])
    expect(phrased.changes).toBe('push')
    expect(phrased.chordRhythm).toBe('eighths')
  })

  it('keeps a phrase to the rhythms that fit the meter', () => {
    const waltz = { ...baseScene(), meter: '3/4' as const }
    waltz.chords = { ...waltz.chords, phrase: 'buildUp', rhythm: 'waltz34' }
    expect(resolveScene(waltz, song.bpm).chordRhythms).toEqual(['sustain', 'waltz34', 'waltz34', 'waltz34'])
    waltz.chords = { ...waltz.chords, phrase: 'breakLast' }
    expect(resolveScene(waltz, song.bpm).chordRhythms).toEqual(['waltz34', 'waltz34', 'waltz34', 'singleHit'])
    waltz.chords = { ...waltz.chords, phrase: 'callResponse' }
    expect(resolveScene(waltz, song.bpm).chordRhythms).toEqual(['waltz34', 'waltz34', 'waltz34', 'waltz34'])
  })

  it('passes the tie of each chord through, false for a chord without one', () => {
    const slots = [
      { ...slot(0, 'triad'), tie: true },
      slot(4, 'triad'),
      { ...slot(5, '7'), tie: true },
      slot(3, 'triad'),
    ]
    expect(resolveScene(withChords({ slots }), song.bpm).chordTies).toEqual([true, false, true, false])
  })

  it('lets a rhythm override win over the phrase', () => {
    const out = resolveScene(withChords({ rhythmOverrides: [null, 'halves', null, 'sustain'] }), song.bpm)
    expect(out.chordRhythms).toEqual(['quarters', 'halves', 'quarters', 'sustain'])
  })

  it('passes the chord sound and the change pattern through', () => {
    const out = resolveScene(withChords({ sound: 'pad', changes: 'tresillo' }), song.bpm)
    expect(out.chordSound).toBe('pad')
    expect(out.changes).toBe('tresillo')
  })
})

describe('resolveScene key and mode changes', () => {
  it('moves the chords, the piano voicings and the bass to another key', () => {
    const scene = withChords({ key: 'F#' })
    expect(symbols(scene)).toEqual(['F♯', 'C♯', 'D♯m7', 'B'])
    expect(midiOf(scene)).toEqual([
      [54, 58, 61],
      [53, 56, 61],
      [54, 58, 61, 63],
      [54, 59, 63],
    ])
    expect(bassMidi(scene)).toEqual([
      [42, 42, 37, 37],
      [37, 37, 49, 49],
      [39, 39, 34, 34],
      [35, 35, 47, 47],
    ])
  })

  it('rebuilds the chords from the degrees of another mode', () => {
    const scene = withChords({ key: 'A', mode: 'major-5' })
    expect(symbols(scene)).toEqual(['Am', 'Em', 'Fmaj7', 'Dm'])
    expect(midiOf(scene)).toEqual([
      [57, 60, 64],
      [55, 59, 64],
      [57, 60, 64, 65],
      [57, 62, 65],
    ])
    expect(bassMidi(scene)).toEqual([
      [33, 33, 40, 40],
      [40, 40, 52, 52],
      [41, 41, 29, 29],
      [38, 38, 33, 33],
    ])
  })
})

describe('resolveScene bass', () => {
  it('plays a phrase rhythm one step per chord, starting again in every scene', () => {
    const phrase = RHYTHMS.phraseSteadyPush
    const withPhrase = (slots: number) => {
      const scene = baseScene()
      return {
        ...scene,
        chords: { ...scene.chords, slots: Array.from({ length: slots }, (_, i) => slot(i % 7, 'triad')) },
        bass: { ...scene.bass!, rhythm: 'phraseSteadyPush' },
      }
    }
    for (const count of [4, 5]) {
      const out = resolveScene(withPhrase(count), song.bpm)
      expect(out.bass.map((bar) => bar.map((n) => [n.beat, n.beats]))).toEqual(
        Array.from({ length: count }, (_, i) => phrase.steps![i % 2].onsets),
      )
    }
  })

  it('writes a root and fifth line, one bar per chord', () => {
    expect(bassMidi(baseScene())).toEqual(ROOT_FIFTH)
    const out = resolveScene(baseScene(), song.bpm)
    expect(out.bass[0].map((n) => [n.beat, n.beats, n.role])).toEqual([
      [0, 1, 'R'],
      [1, 1, 'R'],
      [2, 1, '5'],
      [3, 1, '5'],
    ])
    expect(out.withBass).toBe(true)
    expect(out.bassSound).toBe('finger')
  })

  it('plays the bass of any scene that has one: there is no scene mute', () => {
    const scene = baseScene()
    expect(scene.bass).not.toHaveProperty('muted')
    expect(resolveScene(scene, song.bpm).withBass).toBe(true)
  })

  it('has no line and no bass when the scene has no bass module', () => {
    const out = resolveScene({ ...baseScene(), bass: null }, song.bpm)
    expect(out.withBass).toBe(false)
    expect(out.bass).toEqual([])
  })

  it('generates the funk line from the seed of each bar', () => {
    const scene = baseScene()
    const seeded = {
      ...scene,
      bass: {
        ...scene.bass!,
        style: 'funk' as const,
        bars: [
          { seed: 11, locked: true },
          { seed: 7, locked: false },
        ],
      },
    }
    const unseeded = { ...scene, bass: { ...scene.bass!, style: 'funk' as const } }
    const seededOut = resolveScene(seeded, song.bpm).bass
    const unseededOut = resolveScene(unseeded, song.bpm).bass
    expect(seededOut[0].map((n) => [n.midi, n.beat, n.beats, n.role])).toEqual([
      [36, 0, 0.75, 'R'],
      [36, 0.75, 0.25, 'R'],
      [36, 1.25, 0.25, 'ghost'],
      [48, 1.5, 0.25, 'R'],
      [31, 2, 0.5, '5'],
      [36, 2.75, 0.25, 'ghost'],
      [35, 3, 0.25, '7'],
      [48, 3.25, 0.25, 'R'],
      [31, 3.5, 0.5, '5'],
    ])
    expect(seededOut[0]).not.toEqual(unseededOut[0])
    expect(seededOut[1]).not.toEqual(unseededOut[1])
    expect(seededOut[2]).toEqual(unseededOut[2])
    expect(seededOut[3]).toEqual(unseededOut[3])
  })

  it('falls back to the standard bass tuning for an unknown tuning', () => {
    const scene = baseScene()
    expect(bassMidi({ ...scene, bass: { ...scene.bass!, tuningId: 'nope' } })).toEqual(ROOT_FIFTH)
  })
})

describe('resolveScene drums', () => {
  const edited = (voice: DrumVoice, hits: string) => {
    const base = resolveScene(baseScene(), song.bpm).drumRows
    return { ...base, [voice]: [...hits] as Hit[] }
  }

  it('expands the pattern of the scene into one row per voice', () => {
    expect(rows(baseScene())).toEqual({
      closedHat: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'X.......X.X.....',
    })
    const out = resolveScene(baseScene(), song.bpm)
    expect(out.drumKit).toBe('acoustic')
    expect(out.withDrums).toBe(true)
  })

  it('follows another pattern', () => {
    const scene = baseScene()
    expect(rows({ ...scene, drums: { ...scene.drums!, pattern: 'rockDrive' } })).toEqual({
      crash: 'X...............',
      closedHat: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'X......XX.X.....',
    })
  })

  it('prefers the edited rows over the pattern', () => {
    const scene = baseScene()
    const edits = edited('rim', 'x...............')
    expect(rows({ ...scene, drums: { ...scene.drums!, pattern: 'rockDrive', edits } })).toEqual({
      closedHat: 'X.x.X.x.X.x.X.x.',
      rim: 'x...............',
      snare: '....X.......X...',
      kick: 'X.......X.X.....',
    })
  })

  it('passes the kit through', () => {
    const scene = baseScene()
    expect(resolveScene({ ...scene, drums: { ...scene.drums!, kit: 'electronic' } }, song.bpm).drumKit).toBe(
      'electronic',
    )
  })

  it('plays the drums of any scene that has them: there is no scene mute', () => {
    const scene = baseScene()
    expect(scene.drums).not.toHaveProperty('muted')
    expect(resolveScene(scene, song.bpm).withDrums).toBe(true)
    expect(resolveScene({ ...scene, drums: null }, song.bpm).withDrums).toBe(false)
  })
})

describe('resolveScene melody tracks and song', () => {
  it('hands the melody tracks of the scene to the transport untouched', () => {
    const tracks = [pianoRoll(1), { ...pianoRoll(2), on: false, transpose: 12 }]
    expect(resolveScene({ ...baseScene(), tracks }, song.bpm).melodies).toEqual(tracks)
    expect(resolveScene(baseScene(), song.bpm).melodies).toEqual([])
  })

  it('schedules the chords only for a scene without modules', () => {
    const out = resolveScene({ ...baseScene(), bass: null, drums: null, melody: null }, song.bpm)
    expect(out.chords).toHaveLength(4)
    expect(out.bass).toEqual([])
    expect(out.withBass).toBe(false)
    expect(out.withDrums).toBe(false)
  })

  it('takes the tempo it is given and never loops', () => {
    const out = resolveScene(baseScene(), 133)
    expect(out.bpm).toBe(133)
    expect(out.loop).toBe(false)
  })
})
