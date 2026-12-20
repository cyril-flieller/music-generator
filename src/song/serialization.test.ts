import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX, FX_PRESETS, FX_TYPES, TRACK_CHANNEL, defaultParams, trackBus } from '../audio/fx'
import { counter, songWith } from './fixtures'
import { parseSong, serializeSong } from './serialization'
import { duplicatePart, newSong, saveAsPart } from './song'
import { MAX_FILE_CHARS, MAX_PARTS, MAX_REPEAT, MAX_SLOTS, type Song } from './types'

const parsed = (json: string) => {
  const result = parseSong(json)
  if (!result.ok) throw new Error(result.error)
  return result.song
}

const error = (value: unknown) => {
  const result = parseSong(JSON.stringify(value))
  if (result.ok) throw new Error('expected an error')
  return result.error
}

const clone = (song: Song) => JSON.parse(serializeSong(song))

describe('round trip', () => {
  it('returns an empty song unchanged', () => {
    const song = newSong(counter())
    expect(parsed(serializeSong(song))).toEqual(song)
  })

  it('returns a full song unchanged', () => {
    const song = songWith([[1, 2], [3], []])
    song.scenes[song.parts[0].sceneId].bass!.bars = [{ seed: 7, locked: true }]
    song.scenes[song.parts[0].sceneId].drums!.edits = Object.fromEntries(
      ['crash', 'ride', 'openHat', 'closedHat', 'tom', 'clap', 'rim', 'snare', 'kick'].map((v) => [
        v,
        ['x', '.', 'g', 'X'],
      ]),
    ) as never
    song.scenes[song.parts[0].sceneId].chords.pianoChoices = { 1: { key: 'C', index: 2 } }
    song.scenes[song.parts[0].sceneId].chords.rhythmOverrides = [null, 'strum']
    expect(parsed(serializeSong(song))).toEqual(song)
  })

  it('keeps the meter of a scene', () => {
    const song = songWith([[]])
    const id = song.parts[0].sceneId
    song.scenes[id].meter = '3/4'
    expect(parsed(serializeSong(song)).scenes[id].meter).toBe('3/4')
    song.scenes[id].meter = '6/8'
    expect(parsed(serializeSong(song)).scenes[id].meter).toBe('6/8')
  })

  it('round trips a part tempo, and a part without one', () => {
    const song = songWith([[1], []])
    song.parts[0] = { ...song.parts[0], bpm: 132 }
    const back = parsed(serializeSong(song))
    expect(back).toEqual(song)
    expect(back.parts.map((p) => p.bpm)).toEqual([132, undefined])
    expect('bpm' in back.parts[1]).toBe(false)
    expect(serializeSong(song)).not.toContain('undefined')
  })

  it('reads a missing or unknown meter as 4/4', () => {
    const raw = clone(songWith([[]]))
    const id = raw.parts[0].sceneId
    delete raw.scenes[id].meter
    expect(parsed(JSON.stringify(raw)).scenes[id].meter).toBe('4/4')
    raw.scenes[id].meter = '7/8'
    expect(parsed(JSON.stringify(raw)).scenes[id].meter).toBe('4/4')
  })

  it('is stable after a second round', () => {
    const json = serializeSong(songWith([[1], [2]]))
    expect(serializeSong(parsed(json))).toBe(json)
  })

  it('keeps a linked scene shared', () => {
    const song = songWith([[]])
    const linked = { ...song, parts: [...song.parts, { ...song.parts[0], id: 'linked' }] }
    const back = parsed(serializeSong(linked))
    expect(back.parts.map((p) => p.sceneId)).toEqual([song.parts[0].sceneId, song.parts[0].sceneId])
  })

  it('round trips songs built with the part operations', () => {
    const ids = counter()
    const base = songWith([[1]], ids)
    const saved = saveAsPart(base, base.scenes[base.parts[0].sceneId], 'Bridge', null, ids).song
    const song = duplicatePart(saved, saved.parts[0].id, ids)!.song
    expect(parsed(serializeSong(song))).toEqual(song)
  })
})

describe('invalid input', () => {
  const base = () => clone(songWith([[1]]))

  it('rejects text that is not JSON', () => {
    expect(parseSong('{nope')).toEqual({ ok: false, error: 'This file is not valid JSON.' })
  })

  it('rejects an oversized file', () => {
    const result = parseSong(' '.repeat(MAX_FILE_CHARS + 1))
    expect(result).toEqual({ ok: false, error: 'This file is too large to be a song.' })
  })

  it('rejects another format', () => {
    expect(error({ ...base(), format: 'other' })).toMatch(/format/)
  })

  it('rejects a future version without trying to read it', () => {
    expect(error({ version: 99, scenes: 'garbage' })).toMatch(/newer version of the app \(file version 99/)
  })

  it('names the path of a structural error', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].chords.slots[0].degree = 'x'
    expect(error(song)).toBe(`scenes.${song.parts[0].sceneId}.chords.slots[0].degree: expected a number`)
  })

  it('rejects a non integer degree', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].chords.slots[0].degree = 1.5
    expect(error(song)).toMatch(/degree: expected an integer/)
  })

  it('rejects a part that points at an unknown scene', () => {
    const song = base()
    song.parts[0].sceneId = 'ghost'
    expect(error(song)).toBe('parts[0].sceneId: unknown scene "ghost"')
  })

  it('rejects duplicate part ids', () => {
    const song = base()
    song.parts.push({ ...song.parts[0] })
    expect(error(song)).toMatch(/duplicate part id/)
  })

  it('rejects a scene filed under another id', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].id = 'else'
    expect(error(song)).toMatch(/expected "/)
  })

  it('rejects an empty progression', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].chords.slots = []
    expect(error(song)).toMatch(/at least one chord/)
  })

  it('rejects a track id used twice', () => {
    const song = clone(songWith([[1], [2]]))
    song.scenes[song.parts[1].sceneId].tracks[0].id = 1
    expect(error(song)).toMatch(/track id 1 is used twice/)
  })

  it('rejects an unknown track kind', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].tracks[0].kind = 'audio'
    expect(error(song)).toMatch(/unsupported track kind/)
  })

  it('rejects a wrong type for a flag', () => {
    const song = base()
    song.scenes[song.parts[0].sceneId].bass.options.jazz = 'yes'
    expect(error(song)).toMatch(/bass\.options\.jazz: expected true or false/)
  })
})

describe('size bounds', () => {
  it('rejects too many parts', () => {
    const song = clone(songWith([[]]))
    song.parts = Array.from({ length: MAX_PARTS + 1 }, (_, i) => ({ ...song.parts[0], id: `p${i}` }))
    expect(error(song)).toMatch(/parts: too many entries/)
  })

  it('rejects too many chords', () => {
    const song = clone(songWith([[]]))
    const chords = song.scenes[song.parts[0].sceneId].chords
    chords.slots = Array.from({ length: MAX_SLOTS + 1 }, () => ({ degree: 0, type: 'triad', locked: false }))
    expect(error(song)).toMatch(/too many entries/)
  })

  it('rejects too many tracks and too many notes', () => {
    const tracks = clone(songWith([Array.from({ length: 17 }, (_, i) => i + 1)]))
    expect(error(tracks)).toMatch(/tracks: too many entries/)
    const notes = clone(songWith([[1]]))
    notes.scenes[notes.parts[0].sceneId].tracks[0].notes = Array.from({ length: 4097 }, () => ({
      step: 0,
      length: 1,
      midi: 60,
    }))
    expect(error(notes)).toMatch(/notes: too many entries/)
  })
})

describe('bounds and fallbacks', () => {
  const edit = (change: (song: ReturnType<typeof clone>, scene: any) => void) => {
    const song = clone(songWith([[1]]))
    change(song, song.scenes[song.parts[0].sceneId])
    return parsed(JSON.stringify(song))
  }

  it('clamps bpm', () => {
    expect(edit((s) => (s.bpm = 5)).bpm).toBe(50)
    expect(edit((s) => (s.bpm = 1e6)).bpm).toBe(180)
    expect(edit((s) => (s.bpm = 97.6)).bpm).toBe(98)
  })

  it('clamps the bpm of a part and keeps it absent when missing', () => {
    expect(edit((s) => (s.parts[0].bpm = 5)).parts[0].bpm).toBe(50)
    expect(edit((s) => (s.parts[0].bpm = 1e6)).parts[0].bpm).toBe(180)
    expect(edit((s) => (s.parts[0].bpm = 97.6)).parts[0].bpm).toBe(98)
    expect('bpm' in edit(() => {}).parts[0]).toBe(false)
  })

  it('rejects a bpm of a part that is not a number', () => {
    const song = clone(songWith([[1]]))
    song.parts[0].bpm = '120'
    expect(error(song)).toMatch(/parts\[0\]\.bpm/)
  })

  it('clamps repeat', () => {
    expect(edit((s) => (s.parts[0].repeat = 0)).parts[0].repeat).toBe(1)
    expect(edit((s) => (s.parts[0].repeat = 1e6)).parts[0].repeat).toBe(MAX_REPEAT)
  })

  it('clamps note values and mix levels', () => {
    const song = edit((s, scene) => {
      scene.tracks[0].notes[0] = { step: -4, length: 0, midi: 300 }
      s.mix.master = 9
      s.mix.channels.bass.pan = -4
    })
    const scene = Object.values(song.scenes)[0]
    expect(scene.tracks[0].notes[0]).toEqual({ step: 0, length: 1, midi: 127 })
    expect(song.mix.master).toBe(1.5)
    expect(song.mix.channels.bass.pan).toBe(-1)
  })

  it('keeps the velocity and articulation of a note through a round trip', () => {
    const song = songWith([[1]])
    const notes = song.scenes[song.parts[0].sceneId].tracks[0].notes
    notes[0] = { ...notes[0], velocity: 0.35, articulation: 'staccato' }
    notes[1] = { ...notes[1], articulation: 'legato' }
    expect(parsed(serializeSong(song))).toEqual(song)
  })

  it('writes a note without expression the way it always was', () => {
    const song = songWith([[1]])
    const json = JSON.parse(serializeSong(song))
    expect(Object.keys(json.scenes[song.parts[0].sceneId].tracks[0].notes[0])).toEqual(['step', 'length', 'midi'])
    expect(parsed(JSON.stringify(json))).toEqual(song)
  })

  it('clamps a velocity and drops an unknown articulation or a full velocity', () => {
    const song = edit((_, scene) => {
      scene.tracks[0].notes[0] = { step: 0, length: 1, midi: 60, velocity: 4, articulation: 'marcato' as never }
      scene.tracks[0].notes[1] = { step: 1, length: 1, midi: 60, velocity: -2, articulation: 'legato' }
      scene.tracks[0].notes[2] = { step: 2, length: 1, midi: 60, velocity: 'loud' as never }
    })
    expect(Object.values(song.scenes)[0].tracks[0].notes.slice(0, 3)).toEqual([
      { step: 0, length: 1, midi: 60 },
      { step: 1, length: 1, midi: 60, velocity: 0, articulation: 'legato' },
      { step: 2, length: 1, midi: 60 },
    ])
  })

  it('keeps the dynamic of a chord through a round trip and writes a chord without one the way it was', () => {
    const song = songWith([[1]])
    const slots = song.scenes[song.parts[0].sceneId].chords.slots
    slots[0] = { ...slots[0], dynamic: 0.3 }
    expect(parsed(serializeSong(song))).toEqual(song)
    const json = JSON.parse(serializeSong(songWith([[1]])))
    expect(Object.keys(json.scenes[song.parts[0].sceneId].chords.slots[1])).toEqual(
      Object.keys(songWith([[1]]).scenes[song.parts[0].sceneId].chords.slots[1]),
    )
    expect(Object.keys(json.scenes[song.parts[0].sceneId].chords.slots[0])).not.toContain('dynamic')
  })

  it('keeps the tie of a chord through a round trip and drops one that is not true', () => {
    const song = songWith([[1]])
    const slots = song.scenes[song.parts[0].sceneId].chords.slots
    slots[0] = { ...slots[0], tie: true }
    expect(parsed(serializeSong(song))).toEqual(song)
    const json = JSON.parse(serializeSong(song))
    const written = json.scenes[song.parts[0].sceneId].chords.slots
    expect(written[0].tie).toBe(true)
    expect(Object.keys(written[1])).not.toContain('tie')
    const read = edit((_, scene) => {
      const { slots: list } = scene.chords
      list[0] = { ...list[0], tie: false }
      list[1] = { ...list[1], tie: 'yes' as never }
      list[2] = { ...list[2], tie: true }
    })
    const tied = Object.values(read.scenes)[0].chords.slots.map((s) => s.tie)
    expect(tied.slice(0, 3)).toEqual([undefined, undefined, true])
  })

  it('clamps the dynamic of a chord and drops a full or unreadable one', () => {
    const song = edit((_, scene) => {
      const { slots } = scene.chords
      slots[0] = { ...slots[0], dynamic: -2 }
      slots[1] = { ...slots[1], dynamic: 4 }
      slots[2] = { ...slots[2], dynamic: 'loud' as never }
      slots[3] = { ...slots[3], dynamic: 0.5 }
    })
    expect(Object.values(song.scenes)[0].chords.slots.map((s) => s.dynamic)).toEqual([0, undefined, undefined, 0.5])
  })

  it('falls back to defaults for unknown catalog ids', () => {
    const song = edit((_, scene) => {
      Object.assign(scene.chords, {
        key: 'H',
        mode: 'nope-9',
        source: 'No such preset',
        rhythm: 'x',
        phrase: 'x',
        changes: 'x',
        sound: 'x',
        tuningId: 'x',
        rhythmOverrides: ['x', 'strum', 4],
      })
      Object.assign(scene.bass, { style: 'x', rhythm: 'x', tuningId: 'x', sound: 'x' })
      Object.assign(scene.drums, { pattern: 'x', kit: 'x', edits: { kick: ['x'] } })
      Object.assign(scene.melody, {
        sound: 'x',
        rate: 'x',
        arp: 'x',
        follow: 'x',
        neckMode: 'x',
        triadView: 'x',
        stringSets: [9],
      })
      Object.assign(scene.tracks[0], { sound: 'x' })
    })
    const scene = Object.values(song.scenes)[0]
    expect(scene.chords).toMatchObject({
      key: 'C',
      mode: 'major-0',
      source: 'random',
      modified: false,
      rhythm: 'eighths',
      phrase: 'same',
      changes: 'bar',
      sound: 'keys',
      tuningId: 'standard',
      rhythmOverrides: [null, 'strum', null],
    })
    expect(scene.bass).toMatchObject({ style: 'root-fifth', rhythm: 'pop', tuningId: 'standard', sound: 'finger' })
    expect(scene.drums).toMatchObject({ pattern: 'pop', kit: 'acoustic', edits: null })
    expect(scene.melody).toMatchObject({
      sound: 'lead',
      rate: 'eighths',
      arp: 'line',
      follow: 'key',
      neckMode: 'scale',
      triadView: 'current',
      stringSets: [2],
      context: true,
    })
    expect(scene.tracks[0].sound).toBe('lead')
  })

  it('ignores the scene mute and the voicing that older songs carry', () => {
    const song = edit((_, scene) => {
      scene.bass.muted = true
      scene.drums.muted = true
      scene.chords.voicing = 'guitar'
    })
    const scene = Object.values(song.scenes)[0]
    expect(scene.bass).not.toHaveProperty('muted')
    expect(scene.drums).not.toHaveProperty('muted')
    expect(scene.chords).not.toHaveProperty('voicing')
  })

  it('keeps the melody options of a scene', () => {
    const song = edit((_, scene) => {
      Object.assign(scene.melody, {
        sound: 'flute',
        rate: 'swing',
        penta: true,
        neckMode: 'triads',
        stringSets: [1, 3],
      })
    })
    expect(Object.values(song.scenes)[0].melody).toMatchObject({
      sound: 'flute',
      rate: 'swing',
      penta: true,
      neckMode: 'triads',
      stringSets: [1, 3],
    })
  })

  it('defaults the melody context for songs saved without it', () => {
    const song = edit((_, scene) => {
      delete scene.melody.context
    })
    expect(Object.values(song.scenes)[0].melody?.context).toBe(true)
  })

  it('treats missing optional sections as absent', () => {
    const song = edit((_, scene) => {
      delete scene.bass
      scene.drums = null
      delete scene.melody
      delete scene.tracks
    })
    expect(Object.values(song.scenes)[0]).toMatchObject({ bass: null, drums: null, melody: null, tracks: [] })
  })

  it('drops scenes no part uses and channels no track owns', () => {
    const song = edit((s, scene) => {
      s.scenes.orphan = { ...scene, id: 'orphan' }
      s.mix.channels['track-42'] = { ...s.mix.channels.melody }
      s.mix.channels['not-a-bus'] = { ...s.mix.channels.melody }
    })
    expect(Object.keys(song.scenes)).toHaveLength(1)
    expect(Object.keys(song.mix.channels).sort()).toEqual(['bass', 'chords', 'drone', 'drums', 'melody', trackBus(1)])
  })

  it('restores missing fixed channels and raises nextTrackId above the tracks', () => {
    const song = edit((s) => {
      delete s.mix.channels.drums
      s.nextTrackId = 1
    })
    expect(song.mix.channels.drums.volume).toBe(1)
    expect(song.nextTrackId).toBe(2)
  })

  it('cuts the name and the overrides down to size', () => {
    const song = edit((s, scene) => {
      s.name = 'x'.repeat(500)
      scene.chords.rhythmOverrides = Array.from({ length: 8 }, () => 'strum')
    })
    expect(song.name).toHaveLength(80)
    expect(Object.values(song.scenes)[0].chords.rhythmOverrides).toHaveLength(4)
  })
})

describe('mix channels', () => {
  const channel = (raw: Record<string, unknown>) => {
    const song = clone(songWith([[1]]))
    song.mix.channels.bass = raw
    return parsed(JSON.stringify(song)).mix.channels.bass
  }
  const slot = (type: string, id: number, params: Record<string, unknown> = {}, on = true) => ({
    id,
    on,
    type,
    params,
  })
  const base = { volume: 0.8, muted: false, pan: 0.25 }

  it('replaces a channel without an effect list by its default', () => {
    const song = clone(songWith([[1]]))
    song.mix.channels.bass = { volume: 0.2, muted: true, compression: 0.5, reverb: 0.3 }
    song.mix.channels[trackBus(1)] = { volume: 0.2, muted: true }
    const { mix } = parsed(JSON.stringify(song))
    expect(mix.channels.bass).toEqual(DEFAULT_MIX.channels.bass)
    expect(mix.channels[trackBus(1)]).toEqual(TRACK_CHANNEL)
  })

  it('reads a version 1 file through the identity migration', () => {
    const song = clone(songWith([[1]]))
    song.version = 1
    for (const c of Object.values<Record<string, unknown>>(song.mix.channels)) {
      delete c.fx
      c.compression = 0.2
    }
    const read = parsed(JSON.stringify(song))
    expect(read.version).toBe(5)
    expect(read.mix.channels.chords).toEqual(DEFAULT_MIX.channels.chords)
  })

  it('clamps pan and volume and defaults a missing pan to the center', () => {
    expect(channel({ ...base, pan: 3, volume: 9, fx: [] })).toMatchObject({ pan: 1, volume: 1.5 })
    expect(channel({ volume: 1, muted: false, fx: [] }).pan).toBe(0)
  })

  it('fills the params of a slot and clamps them to their range', () => {
    const [s] = channel({
      ...base,
      fx: [slot('delay', 4, { feedback: 5, mix: -1, tone: 'loud', division: 'nope', extra: 1 })],
    }).fx
    expect(s).toEqual({
      id: 4,
      on: true,
      type: 'delay',
      params: { division: '1/8.', feedback: 0.9, tone: 3500, mix: 0 },
    })
  })

  it('round-trips every effect type with its defaults and clamps junk params to the range', () => {
    for (const type of FX_TYPES) {
      const [kept] = channel({ ...base, fx: [slot(type, 1, defaultParams(type))] }).fx
      expect(kept).toEqual({ id: 1, on: true, type, params: defaultParams(type) })
      for (const preset of FX_PRESETS[type]) {
        expect(channel({ ...base, fx: [slot(type, 1, { ...preset.params })] }).fx[0].params).toEqual(preset.params)
      }
    }
    const [loud] = channel({ ...base, fx: [slot('eq', 1, { low: 40, mid: -40, midFreq: 1, high: 'x' })] }).fx
    expect(loud.params).toEqual({ low: 12, mid: -12, midFreq: 300, high: 0 })
    const [swept] = channel({
      ...base,
      fx: [slot('envelope', 1, { mode: 'highpass', direction: 'sideways', range: 99, response: 0, mix: -1 })],
    }).fx
    expect(swept.params).toEqual({ ...defaultParams('envelope'), range: 5, response: 2, mix: 0 })
    const [crushed] = channel({ ...base, fx: [slot('lofi', 1, { bits: 99, tone: 5, mix: 3 })] }).fx
    expect(crushed.params).toEqual({ bits: 12, tone: 500, mix: 1 })
  })

  it('keeps the bypass flag', () => {
    expect(channel({ ...base, fx: [slot('filter', 1, {}, false)] }).fx[0].on).toBe(false)
  })

  it('drops unknown types, duplicate ids, invalid ids and junk entries', () => {
    const { fx } = channel({
      ...base,
      fx: [
        slot('vibrato', 1),
        slot('drive', 2),
        slot('chorus', 2),
        slot('filter', 0),
        slot('tremolo', 1.5),
        'x',
        null,
        slot('filter', 3),
      ],
    })
    expect(fx.map((s) => [s.id, s.type])).toEqual([
      [2, 'drive'],
      [3, 'filter'],
    ])
  })

  it('keeps at most MAX_FX slots and one reverb', () => {
    const many = Array.from({ length: 9 }, (_, i) => slot('chorus', i + 1))
    expect(channel({ ...base, fx: many }).fx.map((s) => s.id)).toEqual([1, 2, 3, 4])
    const { fx } = channel({ ...base, fx: [slot('reverb', 1), slot('delay', 2), slot('reverb', 3), slot('filter', 4)] })
    expect(fx.map((s) => s.id)).toEqual([1, 2, 4])
  })
})
