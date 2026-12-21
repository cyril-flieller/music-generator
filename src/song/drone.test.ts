import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX } from '../audio/fx'
import { channelInventory } from '../components/mixer/channels'
import { describeAction } from './describe'
import { DRONE_PRESETS } from './dronePresets'
import { counter, pianoRoll, songWith } from './fixtures'
import { initEditor, reducer, type EditorState } from './reducer'
import { cloneScene, defaultDrone } from './scene'
import { parseSong, serializeSong } from './serialization'
import type { Song } from './types'
import { validateDraft } from './validate'

const parsed = (json: string) => {
  const result = parseSong(json)
  if (!result.ok) throw new Error(result.error)
  return result.song
}

const withDrone = (song: Song, patch: Partial<ReturnType<typeof defaultDrone>> = {}): Song => {
  const sceneId = song.parts[0].sceneId
  const scene = song.scenes[sceneId]
  return { ...song, scenes: { ...song.scenes, [sceneId]: { ...scene, drone: { ...defaultDrone(), ...patch } } } }
}

const droneOf = (song: Song) => song.scenes[song.parts[0].sceneId].drone

describe('drone persistence', () => {
  it('round trips a drone unchanged', () => {
    const song = withDrone(songWith([[1]]), { offsets: { cutoff: 12 }, grain: { source: 'track', track: 1 } })
    expect(parsed(serializeSong(song))).toEqual(song)
  })

  it('opens version 1 and 2 files without a drone and fills in the drone channel', () => {
    for (const version of [1, 2]) {
      const raw = JSON.parse(serializeSong(songWith([[1]])))
      raw.version = version
      for (const scene of Object.values<Record<string, unknown>>(raw.scenes)) delete scene.drone
      delete raw.mix.channels.drone
      const song = parsed(JSON.stringify(raw))
      expect(song.version).toBe(6)
      expect(droneOf(song)).toBeNull()
      expect(song.mix.channels.drone).toEqual(DEFAULT_MIX.channels.drone)
    }
  })

  it('bounds every value and falls back to the default on the wrong kind', () => {
    const raw = JSON.parse(serializeSong(withDrone(songWith([[]]))))
    const drone = raw.scenes[raw.parts[0].sceneId].drone
    drone.corners.cutoff = [500, -3, 'x', 50]
    drone.offsets = { cutoff: 400, res: 0, nope: 5 }
    drone.puck = [2, -1]
    drone.path = { mode: 'spiral', bars: 5, size: 300, drawn: Array.from({ length: 200 }, () => [0.5, 3]) }
    drone.partials = [200, 'x']
    drone.notes = { follow: 'shared', voices: [false, 'x'], octave: 9, glide: 3, fadeIn: 32, fadeOut: -1 }
    drone.filter = 'notch'
    drone.mods.waves[0] = { shape: 'saw', sync: 'yes', bars: 0.25, seconds: 999, skew: -4 }
    drone.mods.follow = { source: 'kick', rise: 0, fall: 1e9 }
    drone.routes = [{ cutoff: 140, level: -0.2 }, null]
    const got = droneOf(parsed(JSON.stringify(raw)))!
    const base = defaultDrone()
    expect(got.corners.cutoff).toEqual([100, 0, base.corners.cutoff[2], 50])
    expect(got.offsets).toEqual({ cutoff: 100 })
    expect(got.puck).toEqual([1, 0])
    expect(got.path).toMatchObject({ mode: base.path.mode, bars: base.path.bars, size: 100 })
    expect(got.path.drawn).toHaveLength(64)
    expect(got.partials.slice(0, 2)).toEqual([100, base.partials[1]])
    expect(got.partials).toHaveLength(16)
    expect(got.notes).toEqual({ ...base.notes, voices: [false, true, true, true], octave: 2, fadeIn: 32 })
    expect(got.filter).toBe('lowpass')
    expect(got.mods.waves[0]).toEqual({ shape: 'sine', sync: true, bars: 0.25, seconds: 120, skew: 0 })
    expect(got.mods.follow).toEqual({ source: 'kick', rise: 1, fall: 2500 })
    expect(got.routes).toEqual([{ cutoff: 100 }, {}, {}, {}])
  })

  it('drops a grain source that points at a track the scene does not have', () => {
    const song = withDrone(songWith([[1]]), { grain: { source: 'track', track: 7 } })
    expect(droneOf(parsed(serializeSong(song)))!.grain).toEqual({ source: 'harmonics', track: null })
  })

  it('validates the drone of a stored draft', () => {
    const song = withDrone(songWith([[]]))
    const draft = { scene: song.scenes[song.parts[0].sceneId], partId: null, mix: song.mix }
    const result = validateDraft(JSON.parse(JSON.stringify(draft)))
    expect(result.ok && result.scene.drone).toEqual(defaultDrone())
  })
})

describe('drone reducer', () => {
  const start = (): EditorState => reducer(initEditor(undefined, counter()), { type: 'module/add', module: 'drone' })

  it('adds and removes the module', () => {
    const s = start()
    expect(s.editor.draft.drone).toEqual(defaultDrone())
    expect(reducer(s, { type: 'module/remove', module: 'drone' }).editor.draft.drone).toBeNull()
  })

  it('patches and leaves the state alone when nothing changes', () => {
    const s = start()
    const next = reducer(s, { type: 'drone/patch', patch: { puck: [0.1, 0.9] } })
    expect(next.editor.draft.drone!.puck).toEqual([0.1, 0.9])
    expect(reducer(next, { type: 'drone/patch', patch: { puck: [0.1, 0.9] } })).toBe(next)
  })

  it('stores offsets rounded and bounded, and drops a zero offset', () => {
    let s = reducer(start(), { type: 'drone/offset', param: 'cutoff', offset: 140.6 })
    expect(s.editor.draft.drone!.offsets).toEqual({ cutoff: 100 })
    s = reducer(s, { type: 'drone/offset', param: 'cutoff', offset: 0.2 })
    expect(s.editor.draft.drone!.offsets).toEqual({})
  })

  it('falls back to the harmonics when the grain track is deleted', () => {
    let s = reducer(start(), { type: 'tracks/add', notes: [], sound: 'lead' })
    const id = s.editor.draft.tracks[0].id
    s = reducer(s, { type: 'drone/patch', patch: { grain: { source: 'track', track: id } } })
    s = reducer(s, { type: 'tracks/remove', id })
    expect(s.editor.draft.drone!.grain).toEqual({ source: 'harmonics', track: null })
  })

  it('groups a drag on one control into one history key', () => {
    const s = start()
    const a = describeAction({ type: 'drone/offset', param: 'cutoff', offset: 3 }, s)
    const b = describeAction({ type: 'drone/offset', param: 'res', offset: 3 }, s)
    const c = describeAction({ type: 'drone/patch', patch: { puck: [0, 0] } }, s)
    expect(a).toMatchObject({ kind: 'record', key: 'drone:offset:cutoff' })
    expect(b).toMatchObject({ key: 'drone:offset:res' })
    expect(c).toMatchObject({ label: 'Change drone texture mix', key: 'drone:puck' })
  })
})

describe('drone wiring', () => {
  it('remaps the grain track when a scene is cloned', () => {
    const song = withDrone(songWith([[1]]), { grain: { source: 'track', track: 1 } })
    const { scene } = cloneScene(song.scenes[song.parts[0].sceneId], song, counter('copy'))
    expect(scene.drone!.grain).toEqual({ source: 'track', track: scene.tracks[0].id })
    expect(scene.tracks[0].id).not.toBe(1)
  })

  it('lists the drone channel on the song page only once a part uses it', () => {
    const buses = (song: Song) =>
      channelInventory({ page: 'song', modules: [], tracks: [pianoRoll(9)], song }).groups[0].entries.map((e) => e.bus)
    expect(buses(songWith([[]]))).not.toContain('drone')
    expect(buses(withDrone(songWith([[]])))).toContain('drone')
  })
})

describe('drone presets', () => {
  it('loads a whole preset patch and keeps the locks', () => {
    let s = reducer(initEditor(undefined, counter()), { type: 'module/add', module: 'drone' })
    s = reducer(s, { type: 'drone/patch', patch: { locks: { ...defaultDrone().locks, filter: true } } })
    s = reducer(s, { type: 'drone/offset', param: 'cutoff', offset: 20 })
    s = reducer(s, { type: 'drone/preset', name: 'Engine room' })
    const d = s.editor.draft.drone!
    expect(d.preset).toBe('Engine room')
    expect(d.offsets).toEqual({})
    expect(d.notes.follow).toBe('root')
    expect(d.locks.filter).toBe(true)
  })

  it('gives every preset four named corners and values the validator keeps', () => {
    for (const p of DRONE_PRESETS) {
      expect(p.corners).toHaveLength(4)
      const song = withDrone(songWith([[]]), p.patch())
      expect(droneOf(parsed(serializeSong(song)))).toEqual(p.patch())
    }
    expect(DRONE_PRESETS[0].patch()).toEqual(defaultDrone())
  })

  it('names every preset and its corners once, and stores the name in the patch', () => {
    const names = DRONE_PRESETS.map((p) => p.name)
    expect(new Set(names).size).toBe(names.length)
    for (const p of DRONE_PRESETS) {
      expect(new Set(p.corners).size).toBe(4)
      expect(p.patch().preset).toBe(p.name)
    }
  })
})
