import { ARP_PATTERNS, type ArpPattern } from './arpeggio'
import type { Chord } from './chords'
import { STRING_SET_LABELS, resolveNeckMode, type Follow, type NeckMode } from './improvNeck'
import { noteName, type SpelledNote } from './notes'
import { getMode, modeId } from './scales'
import type { SceneMelody } from '../song/types'

// What the melody's options mean once they are put together: which choices are on offer, which of the stored ones
// apply, and what the scale settings do. The controls, the player, the generation and the collapsed summary all read this
// one answer, and the stored options are never rewritten to make it.

export type ScaleRole = 'playback' | 'background' | 'hidden'

export interface PatternGroup {
  group: string
  items: { value: string; label: string }[]
}

export interface MelodyState {
  neckMode: NeckMode
  modes: { value: NeckMode; label: string }[]
  arpId: string
  pattern: ArpPattern
  patternOptions: PatternGroup[]
  // The scale settings the notes and the neck are built from. Triads always sit on the whole key.
  penta: boolean
  follow: Follow
  // Playback: the scale decides the notes played. Background: it only changes the drawing. Hidden: it is not used.
  scaleRole: ScaleRole
  followAudible: boolean
  visible: {
    position: boolean
    scaleType: boolean
    follow: boolean
    outsideNotes: boolean
    stringGroups: boolean
    triadView: boolean
  }
  summary: { label: 'Scale' | 'Position' | 'Triads'; detail: string | null }
}

type Settings = Pick<SceneMelody, 'neckMode' | 'arp' | 'penta' | 'follow' | 'stringSets'>

const GUITAR_MODES: MelodyState['modes'] = [
  { value: 'scale', label: 'Whole neck' },
  { value: 'positions', label: 'Position' },
  { value: 'triads', label: 'Triads' },
]

const PIANO_MODES: MelodyState['modes'] = [
  { value: 'scale', label: 'Whole keyboard' },
  { value: 'triads', label: 'Triads' },
]

// A stored pattern belongs to one kind of play mode: the scale line to the scale, the inversions to the triads. The
// other mode shows its own counterpart and the stored choice comes back when the mode does.
const arpFor = (arp: string, triads: boolean) => {
  if (triads) return arp === 'line' ? 'inversions' : arp
  return arp === 'inversions' ? 'line' : arp
}

function patternOptions(triads: boolean): PatternGroup[] {
  const hidden = triads ? 'line' : 'inversions'
  const entries = Object.entries(ARP_PATTERNS).filter(([, a]) => a.kind !== hidden)
  return [...new Set(entries.map(([, a]) => a.group))].map((group) => ({
    group,
    items: entries.filter(([, a]) => a.group === group).map(([value, a]) => ({ value, label: a.name })),
  }))
}

export function resolveMelodyState(options: Settings, { piano }: { piano: boolean }): MelodyState {
  const neckMode = resolveNeckMode(options.neckMode, piano)
  const triads = neckMode === 'triads'
  const arpId = arpFor(options.arp, triads)
  const pattern = ARP_PATTERNS[arpId] ?? ARP_PATTERNS.line
  const scaleRole: ScaleRole = triads
    ? 'hidden'
    : neckMode === 'positions' || pattern.kind === 'line'
      ? 'playback'
      : 'background'
  const penta = triads ? false : options.penta
  const follow: Follow = triads ? 'key' : options.follow
  const guitarTriads = triads && !piano
  return {
    neckMode,
    modes: piano ? PIANO_MODES : GUITAR_MODES,
    arpId: ARP_PATTERNS[arpId] ? arpId : 'line',
    pattern,
    patternOptions: patternOptions(triads),
    penta,
    follow,
    scaleRole,
    followAudible: scaleRole === 'playback' && (penta || neckMode === 'positions'),
    visible: {
      position: neckMode === 'positions',
      scaleType: scaleRole !== 'hidden',
      follow: scaleRole !== 'hidden',
      outsideNotes: neckMode === 'positions' || guitarTriads,
      stringGroups: guitarTriads,
      triadView: guitarTriads,
    },
    summary: {
      label: triads ? 'Triads' : neckMode === 'positions' ? 'Position' : 'Scale',
      detail: guitarTriads ? options.stringSets.map((k) => STRING_SET_LABELS[k]).join(', ') : null,
    },
  }
}

// "Ionian (major)" reads better as "major" in a sentence.
const plain = (name: string) => name.match(/\((.+)\)/)?.[1] ?? name

// What the follow switch does, said with the chord being looked at.
export function followHint({
  mode,
  tonic,
  chord,
  audible,
}: {
  mode: string
  tonic: SpelledNote
  chord: Chord
  audible: boolean
}): string {
  const key = getMode(mode)
  const { family } = key
  const own = chord.quality
    ? `the key scale from ${noteName(chord.root)}, with the ${chord.symbol} third and fifth`
    : `${noteName(chord.root)} ${plain(getMode(modeId(family.id, (key.index + chord.degree) % family.modes.length)).name)}`
  const text = `On: ${own} over ${chord.symbol}. Off: ${noteName(tonic)} ${plain(key.name)} throughout.`
  return audible ? text : `${text} Same notes, changes pentatonic and positions.`
}
