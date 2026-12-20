import { describe, expect, it } from 'vitest'
import { createSongCompiler } from '../song/compile'
import { counter, songWith } from '../song/fixtures'
import { deriveScene } from '../song/derive'
import { buildChord } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { nowPlaying } from './nowPlaying'

const scale = scaleOf('C', 'major-0')
const chords = [0, 3, 4, 0].map((degree) => buildChord(scale, degree))
const timeline = { lengths: [4, 4, 4, 4], starts: [0, 4, 8, 12], spans: [], total: 16, bar: 4 }
const position = () => 0

const base = {
  playing: 1,
  songOn: false,
  mainOn: true,
  loop: true,
  segment: null,
  parts: [],
  segments: [],
  chords,
  timeline,
  position,
}

describe('nowPlaying', () => {
  it('shows nothing while stopped or when no layer plays the chords', () => {
    expect(nowPlaying({ ...base, playing: null })).toBeNull()
    expect(nowPlaying({ ...base, mainOn: false })).toBeNull()
  })

  it('names the chord, its place and the next three, wrapping when it loops', () => {
    const now = nowPlaying({ ...base, playing: 2 })!
    expect(now.current.symbol).toBe(chords[2].symbol)
    expect(now.upcoming.map((c) => c.symbol)).toEqual([chords[3].symbol, chords[0].symbol, chords[1].symbol])
    expect([now.start, now.length, now.bars]).toEqual([8, 4, 4])
    expect(now.part).toBeUndefined()
  })

  it('stops the upcoming chords at the end of the progression when it does not loop', () => {
    expect(nowPlaying({ ...base, playing: 2, loop: false })!.upcoming).toHaveLength(1)
    expect(nowPlaying({ ...base, playing: 3, loop: false })!.upcoming).toEqual([])
  })

  it('reads the part being played while the song plays', () => {
    const song = songWith([[], []], counter())
    const segments = createSongCompiler()(song)
    const [, second] = song.parts
    const now = nowPlaying({
      ...base,
      songOn: true,
      mainOn: false,
      playing: 0,
      segment: { partId: second.id, rep: 1 },
      parts: song.parts,
      segments,
    })!
    expect(now.part).toEqual({ name: second.name, rep: 2, repeat: second.repeat })
    expect(now.current.symbol).toBe(segments[1].inputs.chords[0].symbol)
    expect(now.bars).toBe(Math.ceil(deriveScene(song.scenes[second.sceneId]).timeline.total / 4))
  })

  it('shows nothing when the part under the playhead is unknown', () => {
    expect(nowPlaying({ ...base, songOn: true, mainOn: false, segment: { partId: 'gone', rep: 0 } })).toBeNull()
  })
})
