import { describe, expect, it } from 'vitest'
import { trackBus } from '../audio'
import { counter, fullScene, songWith } from './fixtures'
import { defaultScene } from './scene'
import {
  clampBpm,
  clampRepeat,
  duplicatePart,
  movePart,
  newSong,
  removePart,
  partBpm,
  renamePart,
  saveAsPart,
  setPartBpm,
  setRepeat,
  songDuration,
  songSeconds,
  updatePart,
} from './song'
import { MAX_BPM, MAX_NAME, MAX_REPEAT, MIN_BPM } from './types'

const names = (song: { parts: { name: string }[] }) => song.parts.map((p) => p.name)

describe('newSong', () => {
  it('is empty with default mix', () => {
    const song = newSong(counter('song'))
    expect(song).toMatchObject({ format: 'music-generator-song', version: 5, id: 'song-1', bpm: 90, nextTrackId: 1 })
    expect(song.scenes).toEqual({})
    expect(song.parts).toEqual([])
    expect(Object.keys(song.mix.channels).sort()).toEqual(['bass', 'chords', 'drone', 'drums', 'melody'])
  })

  it('has its own mix', () => {
    const a = newSong(counter())
    a.mix.channels.bass.volume = 0.1
    expect(newSong(counter()).mix.channels.bass.volume).toBe(1)
  })
})

describe('saveAsPart', () => {
  it('stores an independent copy of the scene', () => {
    const ids = counter()
    const draft = fullScene(ids, [1])
    const song = { ...newSong(ids), nextTrackId: 2 }
    const { song: next, part } = saveAsPart(song, draft, '  Verse  ', null, ids)
    expect(part).toMatchObject({ name: 'Verse', repeat: 1 })
    expect(part.sceneId).not.toBe(draft.id)
    expect(next.parts).toEqual([part])
    expect(next.scenes[part.sceneId].id).toBe(part.sceneId)
    expect(next.scenes[part.sceneId].tracks[0].id).toBe(2)
    expect(next.nextTrackId).toBe(3)
    draft.chords.key = 'F#'
    expect(next.scenes[part.sceneId].chords.key).toBe('C')
  })

  it('inserts after the given part, else appends', () => {
    const ids = counter()
    let song = songWith([[], [], []], ids)
    const [a] = song.parts
    song = saveAsPart(song, defaultScene(ids), 'After A', a.id, ids).song
    expect(names(song)).toEqual(['Part 1', 'After A', 'Part 2', 'Part 3'])
    song = saveAsPart(song, defaultScene(ids), 'End', 'missing', ids).song
    expect(names(song).at(-1)).toBe('End')
  })

  it('names an empty or oversized name', () => {
    const ids = counter()
    const empty = saveAsPart(newSong(ids), defaultScene(ids), '   ', null, ids)
    expect(empty.part.name).toBe('Part 1')
    const long = saveAsPart(newSong(ids), defaultScene(ids), 'x'.repeat(500), null, ids)
    expect(long.part.name).toHaveLength(MAX_NAME)
  })

  it('does not mutate the input song', () => {
    const ids = counter()
    const song = newSong(ids)
    const snapshot = structuredClone(song)
    saveAsPart(song, defaultScene(ids), 'A', null, ids)
    expect(song).toEqual(snapshot)
  })
})

describe('duplicatePart', () => {
  it('copies scene, repeat and channels under new ids, right after the source', () => {
    const ids = counter()
    let song = songWith([[1, 2], []], ids)
    song = setRepeat(song, song.parts[0].id, 3)
    const result = duplicatePart(song, song.parts[0].id, ids)!
    const { part, song: next } = result
    expect(names(next)).toEqual(['Part 1', 'Part 1 copy', 'Part 2'])
    expect(part.repeat).toBe(3)
    expect(part.sceneId).not.toBe(song.parts[0].sceneId)
    expect(Object.keys(next.scenes)).toHaveLength(3)
    expect(next.scenes[part.sceneId].tracks.map((t) => t.id)).toEqual([3, 4])
    expect(next.nextTrackId).toBe(5)
    expect(next.mix.channels[trackBus(3)]).toEqual(song.mix.channels[trackBus(1)])
    expect(next.mix.channels[trackBus(4)]).toEqual(song.mix.channels[trackBus(2)])
  })

  it('keeps the own tempo of the part', () => {
    const song = songWith([[]], counter())
    const own = setPartBpm(song, song.parts[0].id, 140)
    expect(duplicatePart(own, own.parts[0].id, counter('d'))!.part.bpm).toBe(140)
    expect('bpm' in duplicatePart(song, song.parts[0].id, counter('d'))!.part).toBe(false)
  })

  it('returns null for an unknown part', () => {
    expect(duplicatePart(songWith([[]]), 'missing', counter())).toBeNull()
  })
})

describe('updatePart', () => {
  it('replaces the scene and keeps its id', () => {
    const song = songWith([[1]])
    const part = song.parts[0]
    const draft = structuredClone(song.scenes[part.sceneId])
    draft.chords.key = 'A'
    const next = updatePart(song, part.id, draft)
    expect(next.scenes[part.sceneId].chords.key).toBe('A')
    expect(song.scenes[part.sceneId].chords.key).toBe('C')
    draft.chords.key = 'B'
    expect(next.scenes[part.sceneId].chords.key).toBe('A')
  })

  it('forces the scene id and raises nextTrackId above new tracks', () => {
    const song = songWith([[1]])
    const part = song.parts[0]
    const draft = { ...fullScene(counter('other'), [1, 8]), id: 'other-1' }
    const next = updatePart(song, part.id, draft)
    expect(next.scenes[part.sceneId].id).toBe(part.sceneId)
    expect(next.nextTrackId).toBe(9)
  })

  it('drops the channels of removed tracks only', () => {
    const song = songWith([[1, 2], [3]])
    const part = song.parts[0]
    const draft = { ...song.scenes[part.sceneId], tracks: [song.scenes[part.sceneId].tracks[0]] }
    const next = updatePart(song, part.id, draft)
    expect(next.mix.channels[trackBus(1)]).toBeDefined()
    expect(next.mix.channels[trackBus(2)]).toBeUndefined()
    expect(next.mix.channels[trackBus(3)]).toBeDefined()
  })

  it('updates every part linked to the same scene', () => {
    const song = songWith([[]])
    const linked = { ...song, parts: [...song.parts, { ...song.parts[0], id: 'linked' }] }
    const draft = structuredClone(linked.scenes[linked.parts[0].sceneId])
    draft.chords.key = 'G'
    const next = updatePart(linked, 'linked', draft)
    expect(next.scenes[next.parts[0].sceneId].chords.key).toBe('G')
  })

  it('ignores an unknown part', () => {
    const song = songWith([[]])
    expect(updatePart(song, 'missing', defaultScene(counter()))).toBe(song)
  })
})

describe('removePart', () => {
  it('drops the orphan scene and its track channels', () => {
    const song = songWith([[1, 2], [3]])
    const next = removePart(song, song.parts[0].id)
    expect(names(next)).toEqual(['Part 2'])
    expect(Object.keys(next.scenes)).toEqual([song.parts[1].sceneId])
    expect(next.mix.channels[trackBus(1)]).toBeUndefined()
    expect(next.mix.channels[trackBus(2)]).toBeUndefined()
    expect(next.mix.channels[trackBus(3)]).toBeDefined()
    expect(next.nextTrackId).toBe(song.nextTrackId)
  })

  it('keeps a scene another part still uses', () => {
    const song = songWith([[1]])
    const linked = { ...song, parts: [...song.parts, { ...song.parts[0], id: 'linked' }] }
    const next = removePart(linked, song.parts[0].id)
    expect(next.parts.map((p) => p.id)).toEqual(['linked'])
    expect(Object.keys(next.scenes)).toHaveLength(1)
    expect(next.mix.channels[trackBus(1)]).toBeDefined()
  })

  it('ignores an unknown part', () => {
    const song = songWith([[]])
    expect(removePart(song, 'missing')).toBe(song)
  })
})

describe('movePart', () => {
  const song = songWith([[], [], [], []])
  const ids = song.parts.map((p) => p.id)

  it('moves forward and backward', () => {
    expect(names(movePart(song, ids[0], 2))).toEqual(['Part 2', 'Part 3', 'Part 1', 'Part 4'])
    expect(names(movePart(song, ids[3], 1))).toEqual(['Part 1', 'Part 4', 'Part 2', 'Part 3'])
  })

  it('clamps the target index', () => {
    expect(names(movePart(song, ids[1], 99)).at(-1)).toBe('Part 2')
    expect(names(movePart(song, ids[2], -5))[0]).toBe('Part 3')
  })

  it('returns the same song when nothing moves', () => {
    expect(movePart(song, ids[1], 1)).toBe(song)
    expect(movePart(song, 'missing', 0)).toBe(song)
    expect(movePart(song, ids[1], NaN)).toBe(song)
  })
})

describe('renamePart and setRepeat', () => {
  const song = songWith([[]])
  const id = song.parts[0].id

  it('renames, keeping the old name when the new one is empty', () => {
    expect(renamePart(song, id, ' Chorus ').parts[0].name).toBe('Chorus')
    expect(renamePart(song, id, '  ').parts[0].name).toBe('Part 1')
    expect(renamePart(song, 'missing', 'x')).toBe(song)
  })

  it('clamps the repeat count', () => {
    expect(setRepeat(song, id, 0).parts[0].repeat).toBe(1)
    expect(setRepeat(song, id, -3).parts[0].repeat).toBe(1)
    expect(setRepeat(song, id, 2.6).parts[0].repeat).toBe(3)
    expect(setRepeat(song, id, 10_000).parts[0].repeat).toBe(MAX_REPEAT)
    expect(setRepeat(song, id, NaN).parts[0].repeat).toBe(1)
  })
})

describe('clamps', () => {
  it('bounds bpm', () => {
    expect(clampBpm(10)).toBe(MIN_BPM)
    expect(clampBpm(999)).toBe(MAX_BPM)
    expect(clampBpm(100.4)).toBe(100)
    expect(clampBpm(NaN)).toBe(90)
  })

  it('rounds repeat', () => {
    expect(clampRepeat(2.4)).toBe(2)
  })
})

describe('songDuration', () => {
  it('is 0 for an empty song', () => {
    expect(songDuration(newSong(counter()))).toBe(0)
  })

  it('sums chord lengths times repeat for every part', () => {
    let song = songWith([[], []])
    song = setRepeat(song, song.parts[0].id, 3)
    const second = song.scenes[song.parts[1].sceneId]
    song = {
      ...song,
      scenes: { ...song.scenes, [second.id]: { ...second, chords: { ...second.chords, changes: 'tresillo' } } },
    }
    expect(songDuration(song)).toBe(16 * 3 + 12)
  })

  it('counts a linked scene once per part', () => {
    const song = songWith([[]])
    expect(songDuration({ ...song, parts: [...song.parts, { ...song.parts[0], id: 'again', repeat: 2 }] })).toBe(48)
  })
})

describe('setPartBpm', () => {
  it('sets the tempo of one part within bounds', () => {
    const song = songWith([[], []])
    const [first, second] = song.parts.map((p) => p.id)
    expect(setPartBpm(song, first, 120).parts.map((p) => p.bpm)).toEqual([120, undefined])
    expect(setPartBpm(song, first, 5).parts[0].bpm).toBe(MIN_BPM)
    expect(setPartBpm(song, second, 1e6).parts[1].bpm).toBe(MAX_BPM)
    expect(setPartBpm(song, first, 97.6).parts[0].bpm).toBe(98)
  })

  it('drops the field on null so the part follows the song again', () => {
    const song = songWith([[]])
    const own = setPartBpm(song, song.parts[0].id, 120)
    expect('bpm' in setPartBpm(own, song.parts[0].id, null).parts[0]).toBe(false)
  })

  it('ignores an unknown part', () => {
    const song = songWith([[]])
    expect(setPartBpm(song, 'missing', 120)).toBe(song)
  })
})

describe('partBpm and songSeconds', () => {
  it('takes the tempo of the part, else the one of the song', () => {
    const song = songWith([[], []])
    const own = setPartBpm(song, song.parts[1].id, 150)
    expect(own.parts.map((p) => partBpm(p, own))).toEqual([song.bpm, 150])
  })

  it('counts each part at its own tempo', () => {
    const song = { ...songWith([[], []]), bpm: 120 }
    expect(songSeconds(song)).toBeCloseTo((songDuration(song) * 60) / 120)
    const slower = setPartBpm(song, song.parts[0].id, 60)
    expect(songSeconds(slower)).toBeCloseTo((16 * 60) / 60 + (16 * 60) / 120)
  })
})
