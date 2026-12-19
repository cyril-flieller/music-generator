import { describe, expect, it } from 'vitest'
import { songWith } from '../../song/fixtures'
import { channelInventory, playingBuses } from './channels'

const labels = (entries: { label: string }[]) => entries.map((e) => e.label)

describe('channelInventory', () => {
  it('lists the fixed channels of the open scene, then its tracks', () => {
    const inv = channelInventory({
      page: 'scene',
      modules: ['drums'],
      tracks: [
        { id: 3, name: 'Lead' },
        { id: 4, name: '' },
      ],
      song: songWith([]),
    })
    expect(inv.groups).toHaveLength(1)
    expect(labels(inv.all)).toEqual(['Chords', 'Drums', 'Lead', 'Piano roll'])
    expect(inv.all.map((e) => e.bus)).toEqual(['chords', 'drums', 'track-3', 'track-4'])
  })

  it('lists the fixed channels once on the song page, then the tracks grouped by part', () => {
    const song = songWith([[1, 2], [3], [4]])
    const inv = channelInventory({ page: 'song', modules: [], tracks: [], song })
    expect(inv.groups.map((g) => g.label)).toEqual([null, 'Part 1', 'Part 2', 'Part 3'])
    expect(labels(inv.groups[0].entries)).toEqual(['Chords', 'Bass', 'Drums', 'Melody'])
    expect(inv.groups[1].entries.map((e) => e.bus)).toEqual(['track-1', 'track-2'])
    expect(inv.groups[2].partId).toBe(song.parts[1].id)
    expect(inv.all.map((e) => e.bus)).toEqual([
      'chords',
      'bass',
      'drums',
      'melody',
      'track-1',
      'track-2',
      'track-3',
      'track-4',
    ])
  })

  it('lists a track that several parts share once, under the first part, and skips an empty group', () => {
    const song = songWith([[1], [], [1, 2]])
    const inv = channelInventory({ page: 'song', modules: [], tracks: [], song })
    expect(inv.groups.map((g) => g.label)).toEqual([null, 'Part 1', 'Part 3'])
    expect(inv.groups[1].entries.map((e) => e.bus)).toEqual(['track-1'])
    expect(inv.groups[2].entries.map((e) => e.bus)).toEqual(['track-2'])
  })

  it('does not use the open scene on the song page', () => {
    const inv = channelInventory({
      page: 'song',
      modules: ['bass'],
      tracks: [{ id: 9, name: 'Draft' }],
      song: songWith([]),
    })
    expect(inv.all.map((e) => e.bus)).toEqual(['chords', 'bass', 'drums', 'melody'])
  })
})

describe('playingBuses', () => {
  it('marks the tracks of the scene the song plays, even when another group lists them', () => {
    const song = songWith([[1], [1, 2]])
    expect([...playingBuses(song, song.parts[1].id)].sort()).toEqual(['track-1', 'track-2'])
    expect(playingBuses(song, null).size).toBe(0)
    expect(playingBuses(song, 'missing').size).toBe(0)
  })
})
