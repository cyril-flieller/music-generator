import { describe, expect, it } from 'vitest'
import { MAX_FX, trackBus, type Channel, type FxType } from '../audio/fx'
import { FADER_MAX_GAIN } from '../components/mixer/scales'
import { deriveScene } from '../song/derive'
import { sceneBeats } from '../song/scene'
import type { Song } from '../song/types'
import { parseSong, serializeSong } from '../song/serialization'
import { STEPS_PER_BEAT } from '../theory/melody'
import { RHYTHMS } from '../theory/bass'
import { CHANGE_PATTERNS, CHORD_RHYTHMS } from '../theory/comping'
import { DRUM_PATTERNS } from '../theory/drums'
import { fitsMeter } from '../theory/time'
import { at, DYNAMICS, doubleTime, line } from './build'
import { danseMacabre } from './danseMacabre'
import { fourSeasons } from './fourSeasons'
import { greensleeves } from './greensleeves'
import { gymnopedie } from './gymnopedie'
import { DEMOS } from './index'
import { mountainKing } from './mountainKing'
import { nachtmusik } from './nachtmusik'
import { promenade } from './promenade'
import { symphony40 } from './symphony40'

describe('line', () => {
  it('reads pitches, lengths and rests', () => {
    expect(line('C4:4 r:2 F#4:2 Bb3:1 E#4:1 B#3:1')).toEqual([
      { step: 0, length: 4, midi: 60 },
      { step: 6, length: 2, midi: 66 },
      { step: 8, length: 1, midi: 58 },
      { step: 9, length: 1, midi: 65 },
      { step: 10, length: 1, midi: 60 },
    ])
  })

  it('rejects a bad token', () => {
    expect(() => line('C4')).toThrow('Bad note length')
    expect(() => line('H4:2')).toThrow('Bad pitch')
  })

  it('reads a velocity and an articulation after the length', () => {
    expect(line('C4:4@0.7 D4:2~ E4:2. F4:4@0.6~ G4:4@0.5. A4:2@1')).toEqual([
      { step: 0, length: 4, midi: 60, velocity: 0.7 },
      { step: 4, length: 2, midi: 62, articulation: 'legato' },
      { step: 6, length: 2, midi: 64, articulation: 'staccato' },
      { step: 8, length: 4, midi: 65, velocity: 0.6, articulation: 'legato' },
      { step: 12, length: 4, midi: 67, velocity: 0.5, articulation: 'staccato' },
      { step: 16, length: 2, midi: 69 },
    ])
  })

  it('rejects a malformed velocity or articulation', () => {
    for (const token of [
      'C4:4@',
      'C4:4@0',
      'C4:4@1.5',
      'C4:4@.5',
      'C4:4@10',
      'C4:4~@0.5',
      'C4:4~~',
      'C4:4@x',
      'C4:4!',
    ]) {
      expect(() => line(token), token).toThrow(/Bad note/)
    }
    expect(() => line('r:4@0.5')).toThrow('A rest has no')
    expect(() => line('r:4~')).toThrow('A rest has no')
  })

  it('gives the notes after a dynamic marking its velocity until the next one', () => {
    expect(line('C4:4 mf D4:4 E4:4 p F4:4 ff G4:4').map((n) => n.velocity)).toEqual([
      undefined,
      DYNAMICS.mf,
      DYNAMICS.mf,
      DYNAMICS.p,
      undefined,
    ])
    expect(line('p C4:4@0.9').map((n) => n.velocity)).toEqual([0.9])
  })

  it('ramps the notes of a hairpin up to the marking that ends it', () => {
    const swell = line('p < C4:4 D4:4 E4:4 F4:4 f G4:4').map((n) => n.velocity)
    expect(swell).toEqual([0.45, 0.55, 0.65, 0.75, DYNAMICS.f])
    expect(line('f > C4:4 D4:4 p E4:4').map((n) => n.velocity)).toEqual([0.85, 0.65, DYNAMICS.p])
  })

  it('ends a hairpin that names no level one marking further', () => {
    const notes = line('pp < C4:4 D4:4 ! E4:4 > F4:4 G4:4 ! A4:4')
    expect(notes.map((n) => n.velocity)).toEqual([DYNAMICS.pp, 0.38, DYNAMICS.p, DYNAMICS.p, 0.38, DYNAMICS.pp])
  })

  it('makes every note of a slur but the last legato', () => {
    expect(line('( C4:4 D4:4 E4:4 ) F4:4 ( G4:4 A4:4 )').map((n) => n.articulation)).toEqual([
      'legato',
      'legato',
      undefined,
      undefined,
      'legato',
      undefined,
    ])
    expect(line('( C4:4. D4:4 )')[0].articulation).toBe('staccato')
  })

  it('rejects a hairpin, a slur or a marking that is left open or has no start', () => {
    expect(() => line('p < C4:4')).toThrow('never ended')
    expect(() => line('< C4:4 p')).toThrow('needs a dynamic')
    expect(() => line('p < < C4:4')).toThrow('already open')
    expect(() => line('C4:4 !')).toThrow('No hairpin')
    expect(() => line('( C4:4')).toThrow('never closed')
    expect(() => line('C4:4 )')).toThrow('No slur')
    expect(() => line('( ( C4:4 ) )')).toThrow('already open')
  })

  it('moves and speeds up a line', () => {
    expect(at(line('C4:4'), 8)).toEqual([{ step: 8, length: 4, midi: 60 }])
    expect(doubleTime(line('r:4 C4:2'))).toEqual([{ step: 2, length: 1, midi: 60 }])
    expect(() => doubleTime(line('C4:1'))).toThrow('Odd step')
  })
})

describe.each(DEMOS)('$name', (demo) => {
  const song = demo.build()

  it('survives an export and an import unchanged', () => {
    expect(parseSong(serializeSong(song))).toEqual({ ok: true, song })
  })

  it('keeps every note inside its scene', () => {
    for (const scene of Object.values(song.scenes)) {
      const steps = sceneBeats(scene) * STEPS_PER_BEAT
      for (const track of scene.tracks) {
        expect(track.notes.length).toBeGreaterThan(0)
        for (const n of track.notes) expect(n.step + n.length).toBeLessThanOrEqual(steps)
      }
    }
  })

  it('derives every scene', () => {
    for (const scene of Object.values(song.scenes)) {
      const derived = deriveScene(scene)
      expect(derived.chords).toHaveLength(scene.chords.slots.length)
      if (scene.bass) expect(derived.bass.flat().length).toBeGreaterThan(0)
    }
  })

  it('only uses rhythms and patterns that fit the meter of each scene', () => {
    for (const { meter, chords, bass, drums } of Object.values(song.scenes)) {
      expect(fitsMeter(CHORD_RHYTHMS[chords.rhythm], meter)).toBe(true)
      expect(fitsMeter(CHANGE_PATTERNS[chords.changes], meter)).toBe(true)
      if (bass) expect(fitsMeter(RHYTHMS[bass.rhythm], meter)).toBe(true)
      if (drums) expect(fitsMeter(DRUM_PATTERNS[drums.pattern], meter)).toBe(true)
    }
  })

  it('gives each part a scene and each track a channel', () => {
    expect(song.parts.length).toBeGreaterThan(1)
    const ids = Object.values(song.scenes).flatMap((s) => s.tracks.map((t) => t.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(song.nextTrackId).toBe(Math.max(...ids) + 1)
    for (const id of ids) expect(song.mix.channels[trackBus(id)]).toBeDefined()
  })
})

describe('Greensleeves', () => {
  it('borrows E major and plays two chords a bar in 6/8', () => {
    const scene = Object.values(greensleeves().scenes)[1]
    expect(scene.meter).toBe('6/8')
    expect(deriveScene(scene).chords.map((c) => c.symbol)).toEqual([
      'Am',
      'C',
      'G',
      'G',
      'Am',
      'Dm',
      'E',
      'Am',
      'Am',
      'C',
      'G',
      'G',
      'Am',
      'E',
      'Am',
      'Am',
    ])
  })
})

describe('marked notes', () => {
  const notes = (song: Song) => Object.values(song.scenes).flatMap((s) => s.tracks.flatMap((t) => t.notes))

  it('keeps every velocity above 0 and at most 1', () => {
    for (const demo of DEMOS) {
      for (const n of notes(demo.build())) expect(n.velocity ?? 1, demo.name).toBeGreaterThan(0)
      for (const n of notes(demo.build())) expect(n.velocity ?? 1, demo.name).toBeLessThanOrEqual(1)
    }
  })

  it('leaves the pieces whose source marks nothing without any marking', () => {
    for (const id of ['korobeiniki', 'michao']) {
      const song = DEMOS.find((d) => d.id === id)!.build()
      expect(
        notes(song).filter((n) => n.velocity !== undefined || n.articulation !== undefined),
        id,
      ).toEqual([])
    }
  })

  it('plays the Symphony 40 theme p and slurred, then the answer f, as the score marks them', () => {
    const [theme, , tutti] = Object.values(symphony40().scenes)
    const violin = theme.tracks[0].notes
    expect(violin[0]).toMatchObject({ velocity: DYNAMICS.p, articulation: 'legato' })
    expect(violin.some((n) => n.articulation === 'legato')).toBe(true)
    expect(tutti.tracks[0].notes[0].velocity).toBe(DYNAMICS.f)
    expect(tutti.tracks[0].notes.some((n) => n.velocity === DYNAMICS.p)).toBe(true)
  })

  it('plays the Gymnopedie melody pp and bound, as the top staff marks it', () => {
    const first = Object.values(gymnopedie().scenes)[1].tracks[0].notes
    expect(first[0]).toMatchObject({ midi: 78, velocity: DYNAMICS.pp, articulation: 'legato' })
    expect(first.at(-1)?.articulation).toBeUndefined()
  })

  it('plays the Mountain King theme staccato with the accents the score writes', () => {
    const theme = Object.values(mountainKing().scenes)[0].tracks[0].notes
    expect(theme.every((n) => n.articulation === 'staccato' || n.length > 2)).toBe(true)
    expect(theme[0].velocity).toBe(DYNAMICS.pp)
    expect(theme[4].velocity).toBeGreaterThan(DYNAMICS.pp)
  })
})

describe('Eine kleine Nachtmusik', () => {
  it('answers the call over a D7', () => {
    const scene = Object.values(nachtmusik().scenes)[2]
    expect(deriveScene(scene).chords.map((c) => c.symbol)).toEqual(['G', 'D7', 'G', 'D7'])
  })
})

describe('The Four Seasons', () => {
  it('plays two parts for each season, Summer in 3/4 with a D7 and the Largo in E flat', () => {
    const scenes = Object.values(fourSeasons().scenes)
    expect(scenes.map((s) => s.meter)).toEqual(['4/4', '4/4', '3/4', '3/4', '4/4', '4/4', '4/4', '4/4'])
    expect(deriveScene(scenes[2]).chords.map((c) => c.symbol)).toEqual([
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'D7',
      'D7',
      'D7',
      'D7',
      'D7',
      'Gm',
      'Gm',
      'Cm',
      'Cm',
      'E♭',
      'E♭',
    ])
    expect(deriveScene(scenes[6]).chords.map((c) => c.symbol)).toEqual([
      'Fm',
      'Fm',
      'Fm',
      'G°',
      'E°',
      'Fm',
      'B♭m',
      'F7',
      'G7',
      'G♭°',
      'G',
    ])
    expect(
      deriveScene(scenes[7])
        .chords.map((c) => c.symbol)
        .slice(0, 4),
    ).toEqual(['E♭', 'B♭', 'B♭7', 'E♭'])
  })
})

describe('Danse macabre', () => {
  const song = danseMacabre()
  const scenes = Object.values(song.scenes)
  const find = (scene: (typeof scenes)[number], name: string) => scene.tracks.find((t) => t.name === name)!.notes

  it('strikes twelve f harp D strokes, then plays the tritone chords of the solo violin, in seven parts of 3/4', () => {
    expect(scenes).toHaveLength(7)
    expect(scenes.every((s) => s.meter === '3/4')).toBe(true)
    const harp = find(scenes[0], 'Harp')
    expect(harp).toHaveLength(12)
    expect(harp.every((n) => n.midi === 62 && n.velocity === DYNAMICS.f)).toBe(true)
    const fiddle = find(scenes[0], 'Solo violin')
    expect(fiddle[0]).toMatchObject({ midi: 69, velocity: DYNAMICS.f })
    expect(fiddle.some((n) => n.midi === 75)).toBe(true)
    expect(find(scenes[0], 'Cellos and basses').map((n) => n.midi)).toEqual([50, 57, 48, 54, 45, 48, 51, 50])
    expect(song.parts.find((p) => p.bpm !== undefined)?.name).toBe('Second theme')
  })

  it('quotes the Dies irae in the flutes and bassoons two octaves apart, p, over the held E of the tuba', () => {
    const dies = scenes[song.parts.findIndex((p) => p.name === 'Dies irae')]
    const bassoons = find(dies, 'Bassoons')
    expect(bassoons).toHaveLength(35)
    expect(bassoons.slice(0, 5).map((n) => n.midi)).toEqual([64, 61, 59, 61, 57])
    expect(find(dies, 'Flutes').map((n) => n.midi)).toEqual(bassoons.map((n) => n.midi + 24))
    expect(find(dies, 'Flutes').every((n) => n.velocity === DYNAMICS.p && n.articulation === 'staccato')).toBe(true)
    expect(find(dies, 'Tuba').map((n) => n.midi)).toEqual([40, 40])
  })

  it('ends on the fingered tremolo of D and E flat, in sixteenths', () => {
    const fiddle = find(scenes[6], 'Solo violin')
    expect(fiddle).toHaveLength(37)
    expect(fiddle.slice(0, 4).map((n) => [n.midi, n.length])).toEqual([
      [62, 1],
      [63, 1],
      [62, 1],
      [63, 1],
    ])
  })

  it('keeps one drone, one pad and the same effects on a voice in every part', () => {
    expect(new Set(scenes.map((s) => s.drone?.preset))).toEqual(new Set(['Bowed metal']))
    expect(new Set(scenes.map((s) => s.chords.sound)).size).toBe(1)
    expect(new Set(scenes.flatMap((s) => s.chords.slots.map((c) => c.dynamic))).size).toBe(1)
    const fx = new Map<string, string>()
    for (const t of scenes.flatMap((s) => s.tracks)) {
      const slots = JSON.stringify(song.mix.channels[trackBus(t.id)]!.fx.map(({ type, params }) => ({ type, params })))
      expect(fx.get(t.name) ?? slots).toBe(slots)
      fx.set(t.name, slots)
    }
  })

  it('balances the voices sounding together, so no part is louder than another for its arrangement', () => {
    const power = scenes.map((scene) => {
      const steps = sceneBeats(scene) * STEPS_PER_BEAT
      const sounding = new Array<number>(steps).fill(0)
      for (const t of scene.tracks) {
        const volume = song.mix.channels[trackBus(t.id)]!.volume
        const on = new Array<boolean>(steps).fill(false)
        for (const n of t.notes) for (let i = n.step; i < n.step + n.length; i++) on[i] = true
        on.forEach((v, i) => {
          if (v) sounding[i] += volume ** 2
        })
      }
      const active = sounding.filter((p) => p > 0)
      return active.reduce((a, b) => a + b, 0) / active.length
    })
    for (const p of power) expect(10 * Math.log10(p / Math.min(...power))).toBeLessThan(1.5)
  })
})

describe('Symphony No. 40', () => {
  it('plays a G minor ground, then the diminished and dominant chords of the storm', () => {
    const scenes = Object.values(symphony40().scenes)
    expect(scenes).toHaveLength(5)
    expect(deriveScene(scenes[0]).chords.map((c) => c.symbol)).toEqual([
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Gm',
      'Cm',
      'Cm',
      'Cm',
      'Cm',
      'F♯°',
      'D7',
      'D7',
      'D7',
    ])
    expect(deriveScene(scenes[1]).chords.map((c) => c.symbol)).toEqual(['Gm', 'C°', 'B♭', 'C°', 'B♭', 'E°', 'E♭7'])
    expect(scenes[2].tracks.length).toBeGreaterThan(scenes[0].tracks.length)
  })
})

const fxOf = (channel: Channel, type: FxType) => channel.fx.find((f) => f.type === type)
const reverbLevel = (channel: Channel) => {
  const slot = fxOf(channel, 'reverb')
  return slot?.type === 'reverb' ? slot.params.level : 0
}
const channelOfTrack = (song: Song, id: number) => song.mix.channels[trackBus(id)] as Channel
const trackChannels = (song: Song, name: string) =>
  Object.values(song.scenes)
    .flatMap((s) => s.tracks)
    .filter((t) => t.name === name)
    .map((t) => channelOfTrack(song, t.id))

// A full scene sums to about 2 with the default mix (chords, bass, drums and one track at 1). The channels add up
// incoherently, so the root of the sum of squares is the figure that stays in range.
const DEFAULT_LEVEL = 2

describe.each(DEMOS)('the mix of $name', (demo) => {
  const song = demo.build()
  const channels = Object.values(song.mix.channels).filter((c) => c !== undefined)

  it('stays inside what the mixer accepts', () => {
    expect(song.mix.master).toBeLessThanOrEqual(FADER_MAX_GAIN)
    for (const channel of channels) {
      expect(channel.volume).toBeGreaterThanOrEqual(0)
      expect(channel.volume).toBeLessThanOrEqual(FADER_MAX_GAIN)
      expect(Math.abs(channel.pan)).toBeLessThanOrEqual(1)
      expect(channel.fx.length).toBeLessThanOrEqual(MAX_FX)
      expect(channel.fx.filter((f) => f.type === 'reverb').length).toBeLessThanOrEqual(1)
    }
  })

  it('keeps every scene near the level of the default mix', () => {
    for (const scene of Object.values(song.scenes)) {
      const { chords, bass, drums, drone } = song.mix.channels
      const active = [
        chords,
        ...(scene.bass ? [bass] : []),
        ...(scene.drums ? [drums] : []),
        ...(scene.drone ? [drone] : []),
        ...scene.tracks.map((t) => channelOfTrack(song, t.id)),
      ]
      const level = Math.sqrt(active.reduce((sum, c) => sum + c.volume ** 2, 0))
      expect(level).toBeLessThanOrEqual(DEFAULT_LEVEL * 1.25)
    }
  })
})

describe('the mix by family', () => {
  it('puts a hall around the piano of the Satie pieces and keeps the chords soft', () => {
    const song = gymnopedie()
    for (const name of ['Melody', 'Bass']) {
      for (const channel of trackChannels(song, name)) {
        expect(fxOf(channel, 'reverb')?.params).toMatchObject({ space: 'hall' })
        expect(reverbLevel(channel)).toBeGreaterThan(0.3)
      }
    }
    expect(song.mix.channels.chords.volume).toBeLessThan(trackChannels(song, 'Melody')[0].volume)
  })

  it('seats the violins of the orchestra left of the cellos and violas', () => {
    const song = symphony40()
    const pans = (...names: string[]) => names.flatMap((n) => trackChannels(song, n).map((c) => c.pan))
    expect(Math.max(...pans('Violin I', 'Violin II'))).toBeLessThan(Math.min(...pans('Cello', 'Viola', 'Viola low')))
    expect(Math.max(...pans('Violin I', 'Violin II'))).toBeLessThan(0)
    expect(Math.min(...pans('Cello', 'Viola'))).toBeGreaterThan(0)
    const seasons = fourSeasons()
    const seat = (...names: string[]) => names.flatMap((n) => trackChannels(seasons, n).map((c) => c.pan))
    expect(Math.max(...seat('Solo violin', 'Violin I', 'Violin II'))).toBeLessThan(Math.min(...seat('Viola', 'Cello')))
    expect(seasons.mix.channels.chords.pan).toBe(0)
    const nacht = nachtmusik()
    expect(trackChannels(nacht, 'Violin')[0].pan).toBeLessThan(trackChannels(nacht, 'Viola')[0].pan)
  })

  it('gives the Largo more room than the storm of Summer', () => {
    const song = fourSeasons()
    const [storm, largo] = [Object.values(song.scenes)[3], Object.values(song.scenes)[7]]
    const lead = (scene: typeof storm) => channelOfTrack(song, scene.tracks[0].id)
    expect(reverbLevel(lead(largo))).toBeGreaterThan(reverbLevel(lead(storm)))
  })

  it('keeps the bass and the drums of the band pieces up front and compressed', () => {
    for (const song of [promenade(), mountainKing()]) {
      const { chords, bass, drums } = song.mix.channels
      expect(bass.volume).toBeGreaterThanOrEqual(chords.volume)
      expect(drums.volume).toBeGreaterThanOrEqual(chords.volume)
      expect(fxOf(drums, 'compressor')).toBeDefined()
      expect(fxOf(bass, 'compressor')).toBeDefined()
    }
  })

  it('echoes the Moog lead of the Promenade solo in time with the song', () => {
    const [lead] = trackChannels(promenade(), 'Moog').filter((c) => fxOf(c, 'pingpong'))
    expect(fxOf(lead, 'pingpong')?.params).toMatchObject({ division: '1/8.' })
  })

  it('keeps Greensleeves gentle with a soft kit', () => {
    const { bass, drums } = greensleeves().mix.channels
    expect(drums.volume).toBeLessThan(bass.volume)
    expect(fxOf(drums, 'compressor')?.params).toMatchObject({ ratio: 2 })
  })
})
