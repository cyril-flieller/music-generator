import { describe, expect, it } from 'vitest'
import { CHORD_SOUNDS } from '../audio'
import { banksOfInputs, banksOfMix, banksOfScene, banksOfSong } from './banks'
import { counter, fullScene as full, pianoRoll, songWith as songOf } from './fixtures'
import type { IdFn, Song } from './types'

// The drum kit has banks of its own, and the default bass sound too: these tests leave them out.
const fullScene = (newId: IdFn, trackIds: number[] = []) => {
  const scene = full(newId, trackIds)
  return { ...scene, drums: null, bass: scene.bass && { ...scene.bass, sound: 'synth' } }
}

// The reverbs of the default mix have a bank of their own too, which these tests leave out until the last ones.
const dry = (song: Song) => {
  for (const channel of Object.values(song.mix.channels))
    if (channel) channel.fx = channel.fx.filter((s) => s.type !== 'reverb')
  return song
}
const songWith = (tracks: number[][]) => dry(songOf(tracks))

describe('sample banks of a song', () => {
  it('finds none when no sound is sampled', () => {
    expect(banksOfScene(fullScene(counter(), [1]))).toEqual([])
  })

  it('finds the bank of the chords, the melody and the tracks, once for a song', () => {
    const scene = fullScene(counter(), [1])
    scene.chords.sound = 'piano'
    scene.tracks = [{ ...pianoRoll(1), sound: 'piano' }]
    expect(banksOfScene(scene)).toEqual(['piano', 'piano'])
    const song = songWith([[1]])
    const [id] = Object.keys(song.scenes)
    song.scenes[id] = scene
    expect(banksOfSong(song)).toEqual(['piano'])
  })

  it('reads the sounds of the playback inputs', () => {
    const track = { ...pianoRoll(1), sound: 'piano' }
    expect(banksOfInputs({ chordSound: 'keys', bassSound: 'synth', melodies: [track] })).toEqual(['piano'])
    expect(banksOfInputs({ chordSound: 'piano', bassSound: 'synth' })).toEqual(['piano'])
  })

  it('maps the orchestral sounds to their banks, several ids sharing one', () => {
    const scene = fullScene(counter(), [1, 2, 3])
    scene.chords.sound = 'tuttiStrings'
    scene.tracks = [
      { ...pianoRoll(1), sound: 'violin' },
      { ...pianoRoll(2), sound: 'detache' },
      { ...pianoRoll(3), sound: 'horn' },
    ]
    expect(new Set(banksOfScene(scene))).toEqual(new Set(['strings', 'violin', 'horn']))
    expect(banksOfScene(scene)).toHaveLength(4)
  })

  it('reads the chord sounds that stand on a bank, and leaves the oscillator ones out', () => {
    const named = Object.entries(CHORD_SOUNDS).filter(([, inst]) => inst.sample)
    expect(named.map(([id]) => id)).toEqual(
      expect.arrayContaining(['piano', 'strings', 'tuttiStrings', 'spiccato', 'harpsichord', 'harp']),
    )
    expect(banksOfInputs({ chordSound: 'harpsichord', bassSound: 'synth' })).toEqual(['harpsichord'])
    expect(
      banksOfInputs({ chordSound: 'organ', bassSound: 'synth', melodies: [{ ...pianoRoll(1), sound: 'lead' }] }),
    ).toEqual([])
  })

  it('finds every sampled melody sound of a song with a full orchestra', () => {
    const scene = fullScene(counter(), [1, 2, 3, 4, 5, 6])
    const sounds = ['flute', 'oboe', 'clarinet', 'bassoon', 'cello', 'spiccato']
    scene.tracks = sounds.map((sound, i) => ({ ...pianoRoll(i + 1), sound }))
    expect(new Set(banksOfScene(scene))).toEqual(new Set(sounds))
  })
})

describe('sample banks of the basses, the folk instruments and the electric pianos', () => {
  it('maps each of them to the bank that holds its recordings', () => {
    const scene = fullScene(counter(), [1, 2, 3])
    scene.chords.sound = 'rhodes'
    scene.bass = scene.bass && { ...scene.bass, sound: 'upright' }
    scene.tracks = ['bagpipe', 'reed', 'marimba'].map((sound, i) => ({ ...pianoRoll(i + 1), sound }))
    expect(new Set(banksOfScene(scene))).toEqual(new Set(['rhodes', 'upright', 'bagpipe', 'reed', 'marimba']))
  })

  it('reads the bass sound of the playback inputs', () => {
    expect(banksOfInputs({ chordSound: 'keys', bassSound: 'picked' })).toEqual(['picked'])
    expect(banksOfInputs({ chordSound: 'wurli', bassSound: 'finger' })).toEqual(['wurli', 'finger'])
  })
})

describe('sample banks of the drum kit', () => {
  const withKit = (kit: string, sound = 'organ') => {
    const scene = full(counter(), [])
    scene.chords.sound = sound
    scene.bass = null
    scene.melody = null
    scene.drums = { pattern: 'rock', kit, edits: null }
    return scene
  }

  it('maps every recorded kit to its bank, and the electronic ones to none', () => {
    expect(banksOfScene(withKit('acoustic'))).toEqual(['drums/close'])
    expect(banksOfScene(withKit('rock'))).toEqual(['drums/rock'])
    expect(banksOfScene(withKit('vintage'))).toEqual(['drums/vintage'])
    expect(banksOfScene(withKit('lofi'))).toEqual(['drums/close'])
    expect(banksOfScene(withKit('jazz'))).toEqual(['drums/brush'])
    for (const kit of ['tr808', 'tr909', 'trap', 'techno', 'unknown'])
      expect(banksOfScene(withKit(kit)), kit).toEqual([])
  })

  it('finds nothing when the scene has no drums', () => {
    expect(banksOfScene({ ...withKit('acoustic'), drums: null })).toEqual([])
  })

  it('lists the drum bank next to the instrument ones, once for a song of several kits', () => {
    expect(banksOfScene(withKit('rock', 'piano'))).toEqual(['drums/rock', 'piano'])
    const song = songWith([[], []])
    const [a, b] = Object.keys(song.scenes)
    song.scenes[a] = withKit('acoustic')
    song.scenes[b] = withKit('lofi')
    expect(banksOfSong(song)).toEqual(['drums/close'])
    song.scenes[b] = withKit('jazz')
    expect(banksOfSong(song)).toEqual(['drums/close', 'drums/brush'])
  })

  it('reads the kit of the playback inputs when the drums play', () => {
    const inputs = { chordSound: 'organ', bassSound: 'synth', drumKit: 'vintage' }
    expect(banksOfInputs({ ...inputs, withDrums: true })).toEqual(['drums/vintage'])
    expect(banksOfInputs({ ...inputs, withDrums: false })).toEqual([])
  })
})

describe('sample banks of the reverb spaces', () => {
  const impulses = (song: Song) => banksOfSong(song).filter((id) => id.startsWith('ir/'))
  const mixWith = (space: 'room' | 'hall' | 'plate', on = true) => {
    const song = dry(songOf([[]]))
    song.mix.channels.chords.fx = [{ id: 1, on, type: 'reverb', params: { space, level: 0.3 } }]
    return song
  }

  it('asks for the measured hall to the songs that have a hall reverb', () => {
    expect(banksOfMix(mixWith('hall').mix)).toEqual(['ir/hall'])
    expect(impulses(mixWith('hall'))).toEqual(['ir/hall'])
  })

  it('leaves the procedural spaces, a bypassed reverb and a song with none out', () => {
    expect(banksOfMix(mixWith('room').mix)).toEqual([])
    expect(banksOfMix(mixWith('plate').mix)).toEqual([])
    expect(banksOfMix(mixWith('hall', false).mix)).toEqual([])
    expect(impulses(dry(songOf([[]])))).toEqual([])
  })

  it('finds the hall of the default mix, which puts one on the melody and the drone', () => {
    expect(banksOfSong(songOf([[]]))).toContain('ir/hall')
  })

  it('lists the hall once for a song that has it on two channels', () => {
    const song = mixWith('hall')
    song.mix.channels.melody.fx = [{ id: 1, on: true, type: 'reverb', params: { space: 'hall', level: 0.3 } }]
    expect(banksOfMix(song.mix)).toEqual(['ir/hall', 'ir/hall'])
    expect(impulses(song)).toEqual(['ir/hall'])
  })
})
