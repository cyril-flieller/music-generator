import type { NeckLine, NeckMark } from '../components/Fretboard'
import { describeTone, toneOfDegree, toneOfNote, type NoteColors } from '../display/tones'
import { buildChord, roleOfPc, toneOfPc, type Chord } from './chords'
import type { LineNote } from './improvLine'
import { markOf, pcMarks, type Mark, type ToneContext } from './marks'
import {
  NECK_FRETS,
  STRING_SETS,
  buildPositions,
  cellKey,
  nearestShape,
  pentaOf,
  pentaQuality,
  positionLabel,
  triadShapes,
  type PositionShape,
  type PositionSystem,
  type TriadShape,
} from './neck'
import { mod, noteName, type SpelledNote } from './notes'
import { getMode } from './scales'

export type NeckMode = 'scale' | 'positions' | 'triads'
export type Follow = 'key' | 'chord'
export type TriadView = 'current' | 'all'

export const KEYBOARD_RANGE: [number, number] = [48, 71]
export const NECK_TOP = 79
export const STRING_SET_LABELS = ['E A D', 'A D G', 'D G B', 'G B E']

export const resolveNeckMode = (chosen: NeckMode, piano: boolean): NeckMode =>
  piano && chosen === 'positions' ? 'scale' : chosen

export interface NeckCell {
  string: number
  fret: number
  midi: number
  cell: string
}

export const parseCell = (cell: string): [number, number] => {
  const [string, fret] = cell.split(':').map(Number)
  return [string, fret]
}

// Every fret of the given strings, string by string.
export function neckCells(tuning: number[], strings: number[] = tuning.map((_, s) => s)): NeckCell[] {
  return strings.flatMap((string) =>
    Array.from({ length: NECK_FRETS + 1 }, (_, fret) => ({
      string,
      fret,
      midi: tuning[string] + fret,
      cell: cellKey(string, fret),
    })),
  )
}

export const triadStrings = (stringSets: number[]) => [...new Set(stringSets.flatMap((set) => STRING_SETS[set]))]

export function chordCells(cells: NeckCell[], chord: Chord): NeckCell[] {
  const pcs = new Set(chord.tones.map((t) => t.pc))
  return cells.filter((c) => pcs.has(mod(c.midi, 12)))
}

export function nearestCell(tuning: number[], midi: number, near: number): NeckCell | null {
  let best: NeckCell | null = null
  let bestScore = Infinity
  for (const [string, open] of tuning.entries()) {
    const fret = midi - open
    if (fret < 0 || fret > NECK_FRETS) continue
    const score = Math.abs(fret - near)
    if (!best || score < bestScore) {
      best = { string, fret, midi, cell: cellKey(string, fret) }
      bestScore = score
    }
  }
  return best
}

// The chosen position, or the closest playable one when that box does not fit this neck.
function nearestAvailable(shapes: PositionShape[], wanted: number) {
  for (let d = 0; d < shapes.length; d++) {
    for (const i of [wanted - d, wanted + d]) if (shapes[i]?.available) return i
  }
  return wanted
}

function memo<T>(fn: (i: number) => T): (i: number) => T {
  const cache = new Map<number, T>()
  return (i) => {
    if (!cache.has(i)) cache.set(i, fn(i))
    return cache.get(i) as T
  }
}

export interface ImprovSettings {
  mode: string
  scale: SpelledNote[]
  chords: Chord[]
  tuning: number[]
  piano: boolean
  penta: boolean
  follow: Follow
  neckMode: NeckMode
  position: number
  stringSets: number[]
}

export interface ScaleChoice {
  tones: SpelledNote[]
  name: string
}

export interface TriadChoice {
  triad: Chord
  shapes: TriadShape[]
}

export interface TriadGroup extends TriadChoice {
  index: number
}

// Everything that depends on the chords and the options but not on the chord being looked at,
// worked out once per configuration. Per-chord answers are cached on first use.
export function createImprovModel(settings: ImprovSettings) {
  const { scale, chords, tuning, penta, follow, mode, stringSets } = settings
  const clamp = (i: number) => Math.min(i, chords.length - 1)
  // The chord's own scale: the key's, with the letters an out-of-key chord alters.
  const rotate = (c: Chord) => {
    const own = c.quality ? c.scale : scale
    return [...own.slice(c.degree), ...own.slice(0, c.degree)]
  }
  const pentaTones = pentaOf(scale)
  const usePenta = penta && pentaTones !== null
  const shapesOf = (tones: SpelledNote[], pentatonic: boolean) =>
    buildPositions(
      tones.map((t) => t.pc),
      tones[0].pc,
      tuning,
      pentatonic ? 'pentatonic' : '3nps',
    )
  const keyPositions = shapesOf(usePenta ? pentaTones : scale, usePenta)
  const positionIndex = nearestAvailable(keyPositions, Math.min(settings.position, keyPositions.length - 1))
  const keyShape = keyPositions[positionIndex]

  const scaleFor = memo((i: number): ScaleChoice => {
    if (follow === 'key') {
      return {
        tones: usePenta ? pentaTones : scale,
        name: `${noteName(scale[0])} ${usePenta ? `${pentaQuality(pentaTones)} pentatonic` : getMode(mode).name}`,
      }
    }
    const c = chords[i]
    const rotated = rotate(c)
    const own = penta ? pentaOf(rotated) : null
    const root = noteName(c.root)
    if (own) return { tones: own, name: `${root} ${pentaQuality(own)} pentatonic` }
    return { tones: rotated, name: penta ? `${root} mode*` : `${root} mode of the key` }
  })

  // Built from the scale and tonic of the chord itself, then matched to the key box by fret range.
  const positionFor = memo((i: number): PositionShape => {
    if (follow === 'key') return keyShape
    const { tones } = scaleFor(i)
    const all = shapesOf(tones, tones.length === 5)
    return nearestShape(all, keyShape) ?? all[0]
  })

  const triadOf = memo((i: number): TriadChoice => {
    const triad = buildChord(scale, chords[i].degree, 'triad', chords[i])
    const shapes = stringSets
      .flatMap((set) =>
        triadShapes(
          triad.tones.map((x) => x.pc),
          STRING_SETS[set],
          tuning,
        ),
      )
      .sort((a, b) => Math.min(...a.frets) - Math.min(...b.frets) || a.strings[0] - b.strings[0])
    return { triad, shapes }
  })

  const colorIndex = chords.map((c) =>
    chords.findIndex((d) => d.degree === c.degree && d.quality === c.quality && d.alter === c.alter),
  )
  let groups: TriadGroup[] | null = null
  const triadGroups = () =>
    (groups ??= [...new Set(colorIndex)].map((index) => ({
      index,
      ...triadOf(index),
    })))

  const lacksPenta = (c: Chord) => !pentaOf(rotate(c))

  return {
    settings,
    pentaTones,
    hasPenta: pentaTones !== null,
    positionSystem: (usePenta ? 'pentatonic' : '3nps') as PositionSystem,
    keyPositions,
    positionIndex,
    colorIndex,
    triadGroups,
    lacksPenta,
    scaleFor: (i: number) => scaleFor(clamp(i)),
    positionFor: (i: number) => positionFor(clamp(i)),
    triadOf: (i: number) => triadOf(clamp(i)),
  }
}

export type ImprovModel = ReturnType<typeof createImprovModel>

type Fret = Pick<NeckCell, 'string' | 'fret' | 'midi'>
type NoteMarker = (at: Fret, chord: Chord | null, within?: SpelledNote[]) => NeckMark | null

export interface ImprovView {
  tuning: number[]
  chord: Chord
  tones: SpelledNote[]
  scaleName: string
  triad: Chord
  triadGroups: TriadGroup[]
  showAll: boolean
  staticScale: boolean
  // The chord tones wear a target ring: the scale is the key's, or the colors are relative to the key.
  ringed: boolean
  noPentaOnChord: boolean
  marks: NeckMark[]
  lines: NeckLine[]
  position: PositionShape | null
  positionName: string | null
  pentaFallback: boolean
  keyMarks: Map<number, Mark>
  overlayChord: Chord
  marker: NoteMarker
  keyMarker: (midi: number) => Mark
}

// Follows decides which notes and which chord tones are shown. The colors come from `noteColors` alone.
export function buildImprovView(
  model: ImprovModel,
  index: number,
  triadView: TriadView,
  context = true,
  noteColors: NoteColors = 'chord',
): ImprovView {
  const { settings } = model
  const toneContext: ToneContext = { scale: settings.scale, noteColors }
  const { chords, tuning, neckMode, follow, penta, piano } = settings
  const chord = chords[index]
  const { tones, name: scaleName } = model.scaleFor(index)
  const { triad, shapes } = model.triadOf(index)

  const showAll = neckMode === 'triads' && triadView === 'all' && !piano
  const staticScale = follow === 'key' && neckMode !== 'triads'
  const ringed = staticScale || noteColors === 'key'
  const isTarget = (midi: number) => ringed && roleOfPc(chord, midi) !== undefined
  const footnote = penta && follow === 'chord' && neckMode !== 'triads' && chords.some(model.lacksPenta)

  // Notes of the key scale that the shown scale leaves out: what a pentatonic scale is cut from.
  const parentOnly = tones.length < settings.scale.length && neckMode !== 'triads'
  const parentTone = (midi: number) =>
    parentOnly && !tones.some((t) => t.pc === mod(midi, 12))
      ? settings.scale.find((t) => t.pc === mod(midi, 12))
      : undefined

  const marker: NoteMarker = ({ string, fret, midi }, c, within = tones) => {
    const spelled = (c && toneOfPc(c, midi)) ?? within.find((t) => t.pc === mod(midi, 12))
    if (!spelled) return null
    const info = toneOfNote({ midi, chord: c ?? undefined, ...toneContext })
    return {
      string,
      fret,
      tone: info.tone,
      label: noteName(spelled),
      role: describeTone(info, noteColors),
      target: ringed && info.chordTone,
    }
  }

  const cells = neckCells(tuning)
  // Every tone of the triad on the selected strings, including the ones outside a complete shape
  // (next to the nut or past the last fret), so whatever the arpeggio plays is drawn.
  const stringCells = neckCells(tuning, triadStrings(settings.stringSets))
  const triadCells = (t: Chord) => chordCells(stringCells, t)
  let marks: NeckMark[] = []
  let lines: NeckLine[] = []
  let position: PositionShape | null = null
  let positionName: string | null = null

  const pushedBack = (m: NeckMark, fade: NonNullable<NeckMark['fade']>): NeckMark => ({ ...m, fade, target: false })
  // A note of the key scale that the shown scale leaves out, drawn at the faintest level.
  const parentMark = (c: NeckCell): NeckMark[] => {
    const m = parentTone(c.midi) ? marker(c, chord, settings.scale) : null
    return m ? [pushedBack(m, 'parent')] : []
  }

  if (neckMode === 'scale') {
    marks = cells.flatMap((c) => {
      const m = marker(c, chord)
      return m ? [m] : parentMark(c)
    })
  } else if (neckMode === 'positions') {
    const pos = model.positionFor(index)
    position = pos
    positionName = positionLabel(pos, tones.length === 5 ? 'pentatonic' : '3nps')
    marks = cells.flatMap((c) => {
      const m = marker(c, chord)
      if (m && pos.cells.has(c.cell)) return [m]
      if (!context) return []
      return m ? [pushedBack(m, 'scale')] : parentMark(c)
    })
  } else {
    const byCell = new Map<string, NeckMark>()
    if (context) {
      for (const c of cells) {
        const m = marker(c, null)
        if (m) byCell.set(c.cell, pushedBack(m, 'scale'))
      }
    }
    if (showAll) {
      // One color per triad, the one of its chord. A note that several triads share keeps a ring of each.
      const owners = new Map<string, { triad: Chord; mark: NeckMark }[]>()
      const groups = model.triadGroups()
      for (const g of groups) {
        for (const c of triadCells(g.triad)) {
          const m = marker(c, g.triad)
          if (m) owners.set(c.cell, [...(owners.get(c.cell) ?? []), { triad: g.triad, mark: m }])
        }
        const tone = toneOfDegree(g.triad.degree)
        for (const shape of g.shapes) {
          lines.push({ points: shape.strings.map((s, k) => ({ string: s, fret: shape.frets[k] })), tone })
        }
      }
      for (const [cell, list] of owners) {
        const tones = list.map((o) => toneOfDegree(o.triad.degree))
        const symbols = list.map((o) => o.triad.symbol).join(', ')
        const base = { ...list[0].mark, target: false, flat: true }
        byCell.set(
          cell,
          list.length === 1
            ? { ...base, tone: tones[0], role: `${symbols} ${base.role}` }
            : { ...base, tone: 'scale', rings: tones, role: `in ${symbols}` },
        )
      }
    } else {
      for (const c of triadCells(triad)) {
        const m = marker(c, triad)
        if (m) byCell.set(c.cell, m)
      }
      lines = shapes.map((shape) => ({
        points: shape.strings.map((s, k) => ({ string: s, fret: shape.frets[k] })),
        strong: true,
      }))
    }
    marks = [...byCell.values()]
  }

  const overlayChord = neckMode === 'triads' ? triad : chord
  const keyMarks = pcMarks(KEYBOARD_RANGE, tones, toneContext, overlayChord)
  for (const [midi, m] of keyMarks) if (isTarget(midi)) keyMarks.set(midi, { ...m, target: true })
  if (parentOnly && (neckMode === 'scale' || context)) {
    for (let midi = KEYBOARD_RANGE[0]; midi <= KEYBOARD_RANGE[1]; midi++) {
      const spelled = !keyMarks.has(midi) && parentTone(midi)
      if (spelled) keyMarks.set(midi, { ...markOf(midi, toneContext, overlayChord, spelled), fade: 'parent' })
    }
  }

  return {
    tuning,
    chord,
    tones,
    scaleName,
    triad,
    triadGroups: showAll ? model.triadGroups() : [],
    showAll,
    staticScale,
    ringed,
    noPentaOnChord: footnote && model.lacksPenta(chord),
    marks,
    lines,
    position,
    positionName,
    pentaFallback: penta && follow === 'key' && !model.hasPenta,
    keyMarks,
    overlayChord,
    marker,
    keyMarker: (midi) =>
      markOf(
        midi,
        toneContext,
        overlayChord,
        toneOfPc(overlayChord, midi) ?? tones.find((t) => t.pc === mod(midi, 12)),
      ),
  }
}

const isSounding = (tuning: number[], sounding: LineNote, string: number, fret: number) =>
  sounding.cell ? sounding.cell === cellKey(string, fret) : sounding.midi === tuning[string] + fret

export function neckWithSounding(view: ImprovView, sounding: LineNote | null): NeckMark[] {
  if (!sounding) return view.marks
  const { tuning } = view
  const out = view.marks.map((m) =>
    isSounding(tuning, sounding, m.string, m.fret) ? { ...m, fade: undefined, sounding: true } : m,
  )
  if (!out.some((m) => m.sounding)) {
    const near = sounding.cell ? null : nearestCell(tuning, sounding.midi, 5)
    const at = sounding.cell ? parseCell(sounding.cell) : near && [near.string, near.fret]
    const m = at && view.marker({ string: at[0], fret: at[1], midi: tuning[at[0]] + at[1] }, view.overlayChord)
    if (m) out.push({ ...m, sounding: true })
  }
  return out
}

export function keysWithSounding(view: ImprovView, sounding: LineNote | null): Map<number, Mark> {
  if (!sounding) return view.keyMarks
  const out = new Map(view.keyMarks)
  let key = sounding.midi
  while (key < KEYBOARD_RANGE[0]) key += 12
  while (key > KEYBOARD_RANGE[1]) key -= 12
  const k = out.get(key)
  out.set(key, { ...(k ?? view.keyMarker(key)), sounding: true })
  return out
}
