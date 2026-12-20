import {
  DEFAULT_MIX,
  FX_SPEC,
  TRACK_CHANNEL,
  isTrackBus,
  type Bus,
  type Channel,
  type FxSlot,
  type Mix,
} from '../audio/fx'
import { deepEqual } from '../util/deepEqual'
import type { Action } from './actions'
import { MODULE_NAMES } from './names'
import type { EditorState } from './reducer'
import type { SceneDrone, SceneMelody } from './types'

// How an action is treated by the history. A reset starts over, a skip is applied without a step of its own,
// a record is one undo step. Actions with the same key inside the coalescing window share a step.
export type Treatment =
  { kind: 'reset' } | { kind: 'skip' } | { kind: 'record'; label: string; key?: string; notice?: string }

const MELODY_OPTIONS: Record<keyof SceneMelody, string> = {
  sound: 'sound',
  rate: 'rhythm',
  penta: 'scale type',
  follow: 'scale follows chords',
  neckMode: 'play mode',
  position: 'position',
  stringSets: 'string groups',
  triadView: 'triads on neck',
  arp: 'pattern',
  context: 'notes outside the position',
}

function describeMelody(patch: Partial<SceneMelody>) {
  const keys = Object.keys(patch) as (keyof SceneMelody)[]
  return keys.length === 1 ? `Change melody ${MELODY_OPTIONS[keys[0]]}` : 'Change melody options'
}

const DRONE_OPTIONS: Record<Exclude<keyof SceneDrone, 'offsets'>, string> = {
  preset: 'preset',
  corners: 'textures',
  puck: 'texture mix',
  path: 'path',
  partials: 'harmonics',
  layers: 'layers',
  locks: 'locks',
  notes: 'notes',
  filter: 'filter type',
  grain: 'grain source',
  mods: 'modulators',
  routes: 'modulation',
}

function describeDrone(patch: Partial<SceneDrone>) {
  const keys = (Object.keys(patch) as (keyof typeof DRONE_OPTIONS)[]).sort()
  return {
    label: keys.length === 1 ? `Change drone ${DRONE_OPTIONS[keys[0]]}` : 'Change drone',
    key: `drone:${keys.join(',')}`,
  }
}

// The engine drops the channel of a track that no scene uses and reports it back as a new mix. That is
// housekeeping after an edit, not an edit, and it must not bury the edit under a step of its own.
function onlyDropsTrackChannels(before: Mix, after: Mix) {
  if (before.master !== after.master || before.masterMuted !== after.masterMuted) return false
  const kept = Object.keys(after.channels)
  const dropped = Object.keys(before.channels).filter((bus) => !kept.includes(bus))
  if (dropped.length === 0 || !dropped.every(isTrackBus)) return false
  return kept.every((bus) => {
    const a = after.channels[bus as keyof Mix['channels']]
    const b = before.channels[bus as keyof Mix['channels']]
    return b !== undefined && a !== undefined && deepEqual(a, b)
  })
}

const channelAt = (mix: Mix, bus: Bus): Channel =>
  mix.channels[bus] ?? (isTrackBus(bus) ? TRACK_CHANNEL : DEFAULT_MIX.channels[bus])

function busName(bus: Bus, s: EditorState) {
  if (!isTrackBus(bus)) return MODULE_NAMES[bus]
  const id = Number(bus.slice('track-'.length))
  const tracks = [...s.editor.draft.tracks, ...Object.values(s.song.scenes).flatMap((scene) => scene.tracks)]
  return tracks.find((t) => t.id === id)?.name || 'Track'
}

const typeName = (slot: FxSlot) => FX_SPEC[slot.type].label.toLowerCase()

function paramLabel(slot: FxSlot, key: string) {
  const spec = (FX_SPEC[slot.type].params as Record<string, { label: string }>)[key]
  return (spec?.label ?? key).toLowerCase()
}

// One scalar of one slot changing is a drag of a knob and coalesces. Everything else about the effect list is
// a step of its own.
function describeFx(before: FxSlot[], after: FxSlot[], name: string, bus: Bus): Treatment {
  const generic = record(`Change ${name} effects`)
  const ids = (list: FxSlot[]) => list.map((slot) => slot.id)
  if (after.length !== before.length) {
    const grown = after.length > before.length
    const [longer, shorter] = grown ? [after, before] : [before, after]
    const extra = longer.find((slot) => !shorter.some((o) => o.id === slot.id))
    if (!extra || Math.abs(after.length - before.length) !== 1) return generic
    return record(`${grown ? 'Add' : 'Remove'} ${name} ${typeName(extra)}`)
  }
  if (!deepEqual(ids(before), ids(after))) {
    return deepEqual([...ids(before)].sort(), [...ids(after)].sort()) ? record(`Reorder ${name} effects`) : generic
  }
  const changes = before.flatMap((old, i) => {
    const now = after[i]
    if (deepEqual(old, now)) return []
    return [{ old, now }]
  })
  if (changes.length !== 1) return generic
  const { old, now } = changes[0]
  if (old.type !== now.type) return record(`Change ${name} ${typeName(old)} to ${typeName(now)}`)
  if (old.on !== now.on) {
    return deepEqual(old.params, now.params)
      ? record(`${now.on ? 'Enable' : 'Bypass'} ${name} ${typeName(now)}`)
      : generic
  }
  const params = old.params as Record<string, unknown>
  const next = now.params as Record<string, unknown>
  const keys = Object.keys(next).filter((k) => !deepEqual(params[k], next[k]))
  if (keys.length === 1) {
    return record(`Change ${name} ${typeName(now)} ${paramLabel(now, keys[0])}`, {
      key: `mix:${bus}:fx${now.id}:${keys[0]}`,
    })
  }
  return record(`Apply ${name} ${typeName(now)} preset`)
}

// Diffs the mix the engine reports against the one in the state. One scalar changing is a coalescing step keyed by
// what moved, so dragging two different knobs makes two steps. Mute and every structural change of the effect
// list are one step each. Anything else, such as a reset, is one generic step.
function describeMix(before: Mix, after: Mix, s: EditorState): Treatment {
  if (onlyDropsTrackChannels(before, after)) return { kind: 'skip' }
  const generic = record('Change mix')
  const buses = [...new Set([...Object.keys(before.channels), ...Object.keys(after.channels)])] as Bus[]
  const moved = buses.filter((bus) => !deepEqual(channelAt(before, bus), channelAt(after, bus)))
  const masterMoved = before.master !== after.master
  const masterMuteMoved = before.masterMuted !== after.masterMuted
  if (moved.length + Number(masterMoved) + Number(masterMuteMoved) !== 1) return generic
  if (masterMoved) return record('Change master volume', { key: 'mix:master:volume' })
  if (masterMuteMoved) return record(after.masterMuted ? 'Mute master' : 'Unmute master')

  const bus = moved[0]
  const a = channelAt(before, bus)
  const b = channelAt(after, bus)
  const name = busName(bus, s)
  const scalars = (['volume', 'pan', 'muted'] as const).filter((k) => a[k] !== b[k])
  const fxMoved = !deepEqual(a.fx, b.fx)
  if (scalars.length + Number(fxMoved) !== 1) return generic
  if (fxMoved) return describeFx(a.fx, b.fx, name, bus)
  if (scalars[0] === 'muted') return record(`${b.muted ? 'Mute' : 'Unmute'} ${name}`)
  return record(`Change ${name} ${scalars[0]}`, { key: `mix:${bus}:${scalars[0]}` })
}

const record = (label: string, extra: { key?: string; notice?: string } = {}): Treatment => ({
  kind: 'record',
  label,
  ...extra,
})

export function describeAction(a: Action, s: EditorState): Treatment {
  switch (a.type) {
    case 'workspace/load':
      return { kind: 'reset' }
    case 'song/mix':
      return describeMix(s.song.mix, a.mix, s)
    case 'song/bpm':
      return record('Change tempo', { key: 'bpm' })
    case 'song/name':
      return record('Rename song', { key: 'song-name' })

    case 'progression/key':
      return record('Change key')
    case 'progression/mode':
      return record('Change mode')
    case 'progression/regenerate':
      return record('Regenerate', { notice: 'Regenerated the progression' })
    case 'progression/newKey':
      return record('New key')
    case 'progression/length':
      return record('Change length')
    case 'progression/choose':
      return record('Change progression', { notice: 'Changed the progression' })
    case 'progression/reroll':
      return record('Reroll chord')
    case 'progression/vary':
      return record('Vary chords')
    case 'progression/toggleLock':
      return record('Lock chord')
    case 'progression/swap':
      return record('Move chord')
    case 'progression/setType':
      return record('Change chord type')
    case 'progression/setDegree':
      return record('Change chord degree')
    case 'progression/setQuality':
      return record('Change chord quality')
    case 'progression/setAlter':
      return record('Change chord root')
    case 'progression/setSeventh':
      return record('Change chord seventh')
    case 'scene/meter':
      return record('Change time signature')

    case 'chords/sound':
      return record('Change chord sound')
    case 'chords/rhythm':
    case 'chords/rhythmAt':
      return record('Change chord rhythm')
    case 'chords/dynamicAt':
      return record('Change chord dynamic', { key: `chord-dynamic:${a.index}` })
    case 'chords/tieAt':
      return record(a.tie ? 'Tie chord to the next' : 'Untie chord')
    case 'chords/changes':
      return record('Change chord changes')
    case 'chords/phrase':
      return record('Change phrase')
    case 'chords/tuning':
      return record('Change tuning')
    case 'chords/cyclePiano':
    case 'chords/cycleShape':
      return record('Change voicing')

    case 'bass/style':
      return record('Change bass style')
    case 'bass/rhythm':
      return record('Change bass rhythm')
    case 'bass/options':
      return record('Change bass options')
    case 'bass/tuning':
      return record('Change bass tuning')
    case 'bass/sound':
      return record('Change bass sound')
    case 'bass/regenerate':
      return record('Regenerate bass')
    case 'bass/regenerateBar':
      return record('Regenerate bar')
    case 'bass/toggleLock':
      return record('Lock bar')

    case 'drums/pattern':
      return record('Change drum pattern')
    case 'drums/kit':
      return record('Change drum kit')
    case 'drums/toggle':
      return record('Edit drums')
    case 'drums/reset':
      return record('Reset drums')

    case 'melody/options':
      return record(describeMelody(a.patch))

    case 'drone/patch': {
      const { label, key } = describeDrone(a.patch)
      return record(label, { key })
    }
    case 'drone/vary':
      return record('Vary drone')
    case 'drone/preset':
      return record(`Load drone preset ${a.name}`)
    case 'drone/offset':
      return record('Change drone sound', { key: `drone:offset:${a.param}` })

    case 'module/add':
      return record(`Add ${MODULE_NAMES[a.module]}`)
    case 'module/remove': {
      const name = MODULE_NAMES[a.module]
      return record(`Remove ${name}`, { notice: `Removed ${name}` })
    }

    case 'tracks/add':
      return record('Add track')
    case 'tracks/update':
      return record('Edit track', { key: `track:${a.track.id}` })
    case 'tracks/remove': {
      const name = s.editor.draft.tracks.find((t) => t.id === a.id)?.name
      return record('Delete track', { notice: name ? `Deleted ${name}` : 'Deleted the track' })
    }

    case 'scene/load':
      return record('Load scene')
    case 'part/saveAsPart':
      return record('Save part')
    case 'part/saveAsNew':
      return record('Save as new part')
    case 'part/new':
      return record('New part')
    case 'part/update':
      return record('Update part')
    case 'part/revert':
      return record('Revert changes')
    case 'part/load':
      return record('Open part')
    case 'part/duplicate':
      return record('Duplicate part')
    case 'part/remove': {
      const name = s.song.parts.find((p) => p.id === a.partId)?.name
      return record('Delete part', { notice: name ? `Deleted ${name}` : 'Deleted the part' })
    }
    case 'part/move':
      return record('Move part')
    case 'part/rename':
      return record('Rename part', { key: `rename:${a.partId}` })
    case 'part/repeat':
      return record('Change repeats', { key: `repeat:${a.partId}` })
    case 'part/bpm':
      return a.bpm === null
        ? record('Use song tempo', { key: `part-bpm-reset:${a.partId}` })
        : record('Change part tempo', { key: `part-bpm:${a.partId}` })
  }
}
