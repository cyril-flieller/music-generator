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
import { at, doubleTime, line } from './build'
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
