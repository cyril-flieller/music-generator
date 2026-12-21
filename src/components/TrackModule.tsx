import { Button, Input, SegmentedControl, Stack, TextInput, Tooltip } from '@mantine/core'
import { IconInfoCircle, IconPencil } from '@tabler/icons-react'
import { memo, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { toneOfDegree } from '../display/tones'
import { usePrefs } from '../hooks/usePrefs'
import { useLiveHighlight } from '../hooks/useLiveHighlight'
import { useRovingGrid } from '../hooks/useRovingGrid'
import type { Cell } from '../hooks/rovingGrid'
import type { Position } from '../types'
import { MELODY_SOUNDS, playMelody, trackBus } from '../audio'
import { DEFAULT_ROLL_GRID, ROLL_GRIDS, type CompactView, type RollGrid } from '../audio/transport'
import type { MelodyTrack } from '../hooks/usePlayback'
import type { Chord } from '../theory/chords'
import { legatoNotes, noteGate, rollRange, STEPS_PER_BEAT, type MelodyNote } from '../theory/melody'
import { mod, type SpelledNote } from '../theory/notes'
import { startsOf } from '../theory/timeline'
import { pitchName, rollNotes, type RollNote } from './rollTones'
import { MoreMenu } from './MoreMenu'
import { ModuleShell } from './ModuleShell'
import { TrackSummary } from './compact/TrackSummary'
import { useTrackView } from './compact/trackView'
import { trackLabel } from '../song/names'
import { barsLabel } from './song/format'
import { trackKey } from './moduleLayout'
import { DraftNumberInput } from './DraftInputs'
import { OptionSelect } from './OptionSelect'
import { namedOptions } from './selectData'
import { useScene } from './sceneContext'
import { clsx } from '../util/clsx'

const BLACK = new Set([1, 3, 6, 8, 10])
const LIMIT = 24
const TOP = 127
const PAGE_ROWS = 12
const GRID_LABELS: Record<RollGrid, string> = { 1: '1/4', 0.5: '1/8', 0.25: '1/16', 0.125: '1/32' }

// Offered only where a step can hold them: a 1/32 needs a grid of 32nds.
const GRIDS = ROLL_GRIDS.filter((beats) => Number.isInteger(beats * STEPS_PER_BEAT))

const shift = (semitones: number) => {
  if (semitones === 0) return '0'
  const octaves = Math.trunc(semitones / 12)
  const rest = semitones % 12
  const sign = semitones > 0 ? '+' : '−'
  const parts = [octaves && `${Math.abs(octaves)} oct`, rest && `${Math.abs(rest)} st`].filter(Boolean)
  return `${sign}${parts.join(' ')}`
}

const VIEW_CHOICES = [
  { value: 'default', label: 'Default' },
  { value: 'roll', label: 'Roll' },
  { value: 'notes', label: 'Notes' },
]

// Default follows the display preference, so it is written as no field at all.
// The default grid is written as no field at all.
function withGrid(track: MelodyTrack, grid: RollGrid): MelodyTrack {
  const next = { ...track }
  if (grid === DEFAULT_ROLL_GRID) delete next.grid
  else next.grid = grid
  return next
}

function withView(track: MelodyTrack, view: CompactView | 'default'): MelodyTrack {
  const next = { ...track }
  if (view === 'default') delete next.compactView
  else next.compactView = view
  return next
}

interface Sounding {
  step: number
  length: number
  midi: number
}

// A note is picked by where it is written, so a transpose does not lose it.
interface Picked {
  step: number
  midi: number
}

const isPicked = (n: MelodyNote, picked: Picked | null) =>
  picked !== null && n.step === picked.step && n.midi === picked.midi

// Two taps on the same cell or note within this many milliseconds are a double tap, and a press that moves further than the
// slop, in pixels, is a pan or a drag and never a tap. Touch has no dblclick that can be relied on, so this is done by hand.
const DOUBLE_TAP_MS = 300
const TAP_SLOP = 8

type Tap = { kind: 'note'; index: number; key: string } | { kind: 'cell'; row: number; col: number; key: string }

function tapOf(el: EventTarget | null): Tap | null {
  if (!(el instanceof Element) || el.closest('.roll-note-handle')) return null
  const note = el.closest<HTMLElement>('.roll-note')
  if (note) return { kind: 'note', index: Number(note.dataset.index), key: `n${note.dataset.index}` }
  const cell = el.closest<HTMLElement>('[data-row][data-col]')
  if (!cell) return null
  const { row, col } = cell.dataset
  return { kind: 'cell', row: Number(row), col: Number(col), key: `c${row}:${col}` }
}

// A velocity of 1 is the default, so it is written as no field.
function withVelocity(note: MelodyNote, velocity: number): MelodyNote {
  const { velocity: _, ...rest } = note
  return velocity < 1 ? { ...rest, velocity } : rest
}

// The softest a note is drawn, so a quiet note stays readable.
const quietest = 0.45

// The grid itself never changes while a note plays, so it is memoised apart from the notes.
const RollCells = memo(function RollCells({
  hi,
  lo,
  steps,
  scale,
  notes,
  activeRow,
  activeCol,
}: {
  hi: number
  lo: number
  steps: number
  scale: SpelledNote[]
  notes: Sounding[]
  activeRow: number
  activeCol: number
}) {
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const pcs = new Set(scale.map((t) => t.pc))
  const tonic = scale[0]?.pc
  const covered = new Set<string>()
  for (const { step, length, midi } of notes) for (let k = step; k < step + length; k++) covered.add(`${midi}:${k}`)
  return (
    <>
      {rows.map((midi, r) => (
        <div key={midi} role="row" style={{ display: 'contents' }}>
          <div
            role="rowheader"
            className={clsx(
              'roll-key',
              BLACK.has(mod(midi, 12)) && 'black',
              mod(midi, 12) === 0 && 'c',
              mod(midi, 12) === tonic && 'tonic',
            )}
            style={{ gridRow: r + 2, gridColumn: 1 }}
          >
            {mod(midi, 12) === 0 || pcs.has(mod(midi, 12)) ? pitchName(midi, scale) : ''}
          </div>
          {Array.from({ length: steps }, (_, step) => (
            <div
              key={step}
              role="gridcell"
              aria-label={`${pitchName(midi, scale)}, step ${step + 1}`}
              aria-selected={covered.has(`${midi}:${step}`)}
              data-row={TOP - midi}
              data-col={step}
              tabIndex={TOP - midi === activeRow && step === activeCol ? 0 : -1}
              className={clsx('roll-cell', pcs.has(mod(midi, 12)) && 'in-scale', mod(midi, 12) === tonic && 'tonic')}
              style={{ gridRow: r + 2, gridColumn: step + 2 }}
            />
          ))}
        </div>
      ))}
    </>
  )
})

// Every line of the grid, in one layer under the cells' notes: a row line per pitch, a line per grid cell, a stronger one per
// beat and per bar, and a heavier one where a chord starts. The notes sit above it, so none of them covers a line.
const RollLines = memo(function RollLines({
  steps,
  rows,
  starts,
  bar,
  grid,
}: {
  steps: number
  rows: number
  starts: number[]
  bar: number
  grid: number
}) {
  return (
    <div
      className="roll-lines"
      aria-hidden
      style={
        {
          gridRow: `2 / span ${rows}`,
          gridColumn: `2 / span ${steps}`,
          '--roll-steps': steps,
          '--roll-grid': grid,
          '--roll-beat': STEPS_PER_BEAT,
          '--roll-bar': STEPS_PER_BEAT * bar,
        } as CSSProperties
      }
    >
      {starts.map((start) => (
        <i key={start} className="roll-chord-line" style={{ gridColumn: start + 1 }} />
      ))}
    </div>
  )
})

const percent = (velocity: number | undefined) => Math.round((velocity ?? 1) * 100)

// The line of a level runs this far in from the top and the bottom of the lane, so the loudest and the softest stay in view.
const LINE_INSET = 6

interface LaneProps {
  notes: MelodyNote[]
  written: MelodyNote[]
  heard: RollNote[]
  scale: SpelledNote[]
  picked: Picked | null
  onPick: (picked: Picked | null) => void
  onVelocity: (index: number, velocity: number) => void
  onResize: (index: number, by: number, fine: boolean) => void
}

// One horizontal line per note, under the note and as wide as it, at the height of its velocity. Drag a line up or down, or use
// the keys: Up and Down change the level, Shift with Left and Right changes the length of the note, Left and Right move to the
// previous and next note. Only the strip around a line takes the pointer, so notes that overlap stay reachable by their own
// level, and the picked note is on top where two lines meet.
function VelocityLane({ notes, written, heard, scale, picked, onPick, onVelocity, onResize }: LaneProps) {
  const [drag, setDrag] = useState<{ index: number; velocity: number } | null>(null)
  const dragging = useRef(drag)
  const hold = (next: { index: number; velocity: number } | null) => {
    dragging.current = next
    setDrag(next)
  }
  const stops = written.findIndex((n) => isPicked(n, picked))
  const order = useMemo(
    () => notes.map((_, k) => k).sort((a, b) => notes[a].step - notes[b].step || notes[a].midi - notes[b].midi),
    [notes],
  )
  const levelAt = (el: HTMLElement, y: number) => {
    const { top, height } = el.getBoundingClientRect()
    const share = 1 - (y - top - LINE_INSET) / (height - 2 * LINE_INSET)
    return Math.min(100, Math.max(1, Math.round(share * 100))) / 100
  }
  const key = (e: KeyboardEvent<HTMLElement>, k: number) => {
    const level = percent(written[k].velocity)
    const to = (v: number) => onVelocity(k, Math.min(100, Math.max(1, v)) / 100)
    const move = (by: number) => {
      const at = order.indexOf(k) + by
      const next = order[at]
      if (next === undefined) return
      onPick({ step: written[next].step, midi: written[next].midi })
      e.currentTarget.closest('.roll-velocity')?.querySelectorAll<HTMLElement>('[role="slider"]')[at]?.focus()
    }
    const actions: Record<string, () => void> = {
      ArrowUp: () => to(level + 5),
      ArrowDown: () => to(level - 5),
      PageUp: () => to(level + 10),
      PageDown: () => to(level - 10),
      Home: () => to(1),
      End: () => to(100),
      ArrowLeft: () => (e.shiftKey ? onResize(k, -1, e.altKey) : move(-1)),
      ArrowRight: () => (e.shiftKey ? onResize(k, 1, e.altKey) : move(1)),
      Escape: () => onPick(null),
    }
    const action = actions[e.key]
    if (!action) return
    e.preventDefault()
    action()
  }
  return (
    <div
      className="roll-velocity"
      onClick={(e) => !(e.target as HTMLElement).closest('[role="slider"]') && onPick(null)}
    >
      <div className="roll-velocity-label" aria-hidden="true">
        Vel
      </div>
      {order.map((k) => {
        const level = drag?.index === k ? drag.velocity : (written[k].velocity ?? 1)
        const here = isPicked(written[k], picked)
        return (
          <div
            key={k}
            className={clsx('roll-velocity-note', here && 'picked')}
            data-tone={heard[k]?.tone}
            style={{ gridColumn: `${notes[k].step + 2} / span ${notes[k].length}`, '--level': level } as CSSProperties}
          >
            <div
              role="slider"
              aria-label={`Velocity of ${pitchName(notes[k].midi, scale)}, step ${notes[k].step + 1}`}
              aria-orientation="vertical"
              aria-valuemin={1}
              aria-valuemax={100}
              aria-valuenow={Math.round(level * 100)}
              aria-valuetext={`${Math.round(level * 100)}%`}
              tabIndex={k === (stops === -1 ? order[0] : stops) ? 0 : -1}
              className="roll-velocity-line"
              onFocus={() => onPick({ step: written[k].step, midi: written[k].midi })}
              onKeyDown={(e) => key(e, k)}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                onPick({ step: written[k].step, midi: written[k].midi })
                hold({ index: k, velocity: levelAt(e.currentTarget.parentElement!, e.clientY) })
              }}
              onPointerMove={(e) =>
                dragging.current?.index === k &&
                hold({ index: k, velocity: levelAt(e.currentTarget.parentElement!, e.clientY) })
              }
              onPointerUp={() => {
                const held = dragging.current
                if (held?.index === k && held.velocity !== (written[k].velocity ?? 1)) onVelocity(k, held.velocity)
                hold(null)
              }}
              onPointerCancel={() => hold(null)}
            />
          </div>
        )
      })}
    </div>
  )
}

interface RollProps {
  position?: Position
  grid: number
  track: MelodyTrack
  chords: Chord[]
  lengths: number[]
  // The length of a bar in beats.
  bar: number
  total: number
  scale: SpelledNote[]
  playing: number | null
  heard: RollNote[]
  picked: Picked | null
  draw: boolean
  onDraw: () => void
  onPick: (picked: Picked | null) => void
  onChange: (track: MelodyTrack) => void
}

function PianoRoll({
  position,
  grid,
  track,
  chords,
  lengths,
  bar,
  total,
  scale,
  playing,
  heard,
  picked,
  draw,
  onDraw,
  onPick,
  onChange,
}: RollProps) {
  const live = useRef<HTMLDivElement | null>(null)
  useLiveHighlight(live, position, 'playing')
  const steps = total * STEPS_PER_BEAT
  const sounding = useMemo(
    () => track.notes.map((n) => ({ ...n, midi: n.midi + track.transpose })),
    [track.notes, track.transpose],
  )
  const [lo, hi] = rollRange(sounding)
  const rows = Array.from({ length: hi - lo + 1 }, (_, k) => hi - k)
  const starts = useMemo(() => startsOf(lengths).map((beats) => beats * STEPS_PER_BEAT), [lengths])
  const covering = (step: number, written: number) =>
    track.notes.findIndex((n) => n.midi === written && step >= n.step && step < n.step + n.length)
  const addNote = (step: number, midi: number, onGrid: boolean) => {
    const written = midi - track.transpose
    const line = step - (step % grid)
    const at = onGrid && covering(line, written) < 0 ? line : step
    const note = { step: at, length: Math.max(1, Math.min(grid, steps - at)), midi: written }
    const notes = [...track.notes, note].sort((x, y) => x.step - y.step || x.midi - y.midi)
    playMelody(midi, 0.4, 0, track.sound, 1, trackBus(track.id))
    onChange({ ...track, notes })
    onPick({ step: at, midi: written })
  }
  const deleteNote = (k: number) => {
    onChange({ ...track, notes: track.notes.filter((_, i) => i !== k) })
    if (isPicked(track.notes[k], picked)) onPick(null)
  }
  const activate = (step: number, midi: number) => {
    const k = covering(step, midi - track.transpose)
    if (k >= 0) deleteNote(k)
    else addNote(step, midi, false)
  }
  const press = useRef<{ x: number; y: number; id: number; target: Tap } | null>(null)
  const lastTap = useRef<{ key: string; at: number } | null>(null)
  const tapped = (target: Tap, at: number) => {
    const double = lastTap.current?.key === target.key && at - lastTap.current.at <= DOUBLE_TAP_MS
    lastTap.current = double ? null : { key: target.key, at }
    if (target.kind === 'note') {
      const note = track.notes[target.index]
      if (draw || double) deleteNote(target.index)
      else onPick({ step: note.step, midi: note.midi })
    } else if (draw || double) addNote(target.col, TOP - target.row, true)
    else onPick(null)
  }
  const gesture = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const target = tapOf(e.target)
      if (!target || (e.pointerType === 'mouse' && e.button !== 0)) return
      press.current = { x: e.clientX, y: e.clientY, id: e.pointerId, target }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const down = press.current
      press.current = null
      if (!down || down.id !== e.pointerId) return
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP) return
      tapped(down.target, e.timeStamp)
    },
    onPointerCancel: () => {
      press.current = null
    },
  }
  const setVelocity = (k: number, velocity: number) =>
    onChange({ ...track, notes: track.notes.map((n, i) => (i === k ? withVelocity(n, velocity) : n)) })
  const setLength = (k: number, length: number) =>
    onChange({ ...track, notes: track.notes.map((n, i) => (i === k ? { ...n, length } : n)) })
  // The end of a note, in steps, kept on a grid line and at least one grid cell past its start, or on any step when fine.
  // A note that starts off the grid ends on the first grid line after its start.
  const endOn = (k: number, end: number, fine: boolean) => {
    const start = track.notes[k].step
    if (fine) return Math.min(steps, Math.max(start + 1, Math.round(end)))
    const first = (Math.floor(start / grid) + 1) * grid
    return Math.min(steps, Math.max(first, Math.round(end / grid) * grid))
  }
  const resizeBy = (k: number, by: number, fine: boolean) => {
    const { step, length } = track.notes[k]
    const end = step + length
    const next = fine ? end + by : by > 0 ? (Math.floor(end / grid) + 1) * grid : (Math.ceil(end / grid) - 1) * grid
    const to = endOn(k, next, fine) - step
    if (to === length) return
    setLength(k, to)
    onPick({ step, midi: track.notes[k].midi })
  }
  const grab = useRef(0)
  const [resize, setResize] = useState<{ index: number; length: number } | null>(null)
  const resizing = useRef(resize)
  const hold = (next: { index: number; length: number } | null) => {
    resizing.current = next
    setResize(next)
  }
  const shown = useMemo(
    () => (resize ? sounding.map((n, k) => (k === resize.index ? { ...n, length: resize.length } : n)) : sounding),
    [sounding, resize],
  )
  const lengthAt = (k: number, el: HTMLElement, x: number, grab: number, fine: boolean) => {
    const box = el.closest('.roll-note')!.getBoundingClientRect()
    const column = (box.width + 2) / shown[k].length
    return endOn(k, track.notes[k].step + (x - grab - (box.left - 2)) / column, fine) - track.notes[k].step
  }
  const remove = ({ row, col }: Cell) => {
    const midi = TOP - row - track.transpose
    const notes = track.notes.filter((n) => !(n.midi === midi && col >= n.step && col < n.step + n.length))
    if (notes.length !== track.notes.length) onChange({ ...track, notes })
    if (track.notes.some((n) => isPicked(n, picked) && !notes.includes(n))) onPick(null)
  }
  const roving = useRovingGrid({
    bounds: { rowMin: TOP - hi, rowMax: TOP - lo, colMin: 0, colMax: steps - 1 },
    initial: { row: TOP - 60, col: 0 },
    pageRows: PAGE_ROWS,
    onActivate: ({ row, col }) => activate(col, TOP - row),
    onRemove: remove,
  })
  const onGridKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') return onPick(null)
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const cell =
      e.shiftKey && !e.ctrlKey && !e.metaKey && by !== 0
        ? (e.target as HTMLElement).closest<HTMLElement>('[data-row][data-col]')
        : null
    if (cell) {
      const midi = TOP - Number(cell.dataset.row) - track.transpose
      const col = Number(cell.dataset.col)
      const k = track.notes.findIndex((n) => n.midi === midi && col >= n.step && col < n.step + n.length)
      if (k >= 0) {
        e.preventDefault()
        return resizeBy(k, by, e.altKey)
      }
    }
    roving.gridProps.onKeyDown(e)
  }
  const onScrollKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key.toLowerCase() !== 'b' || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement)
      return
    e.preventDefault()
    onDraw()
  }
  return (
    <div className="neck-scroll roll-scroll" onKeyDown={onScrollKey}>
      <div
        className="roll-stack"
        data-steps-per-beat={STEPS_PER_BEAT}
        data-grid={grid}
        style={
          {
            '--roll-spb': STEPS_PER_BEAT,
            gridTemplateColumns: `44px repeat(${steps}, minmax(var(--roll-col), 1fr))`,
          } as CSSProperties
        }
      >
        <div
          ref={live}
          className="roll"
          role="grid"
          aria-label={`${track.name || 'Melody'} piano roll`}
          style={{ gridTemplateRows: `20px repeat(${rows.length}, var(--roll-row))` }}
          {...roving.gridProps}
          {...gesture}
          data-draw={draw || undefined}
          onKeyDown={onGridKey}
        >
          <div role="row" style={{ display: 'contents' }}>
            {chords.map((c, i) => (
              <div
                key={`h${i}`}
                role="columnheader"
                data-tone={toneOfDegree(c.degree)}
                className={clsx('roll-chord', playing === i && 'playing')}
                style={{ gridRow: 1, gridColumn: `${starts[i] + 2} / span ${lengths[i] * STEPS_PER_BEAT}` }}
              >
                {c.symbol}
              </div>
            ))}
          </div>
          <RollLines steps={steps} rows={rows.length} starts={starts} bar={bar} grid={grid} />
          <RollCells
            hi={hi}
            lo={lo}
            steps={steps}
            scale={scale}
            notes={sounding}
            activeRow={roving.active.row}
            activeCol={roving.active.col}
          />
          {shown.map((n, k) => {
            if (n.midi < lo || n.midi > hi) return null
            const beats = n.length / STEPS_PER_BEAT
            const drawn = noteGate(track.notes, track.notes[k], beats, 1) / beats
            const velocity = n.velocity ?? 1
            return (
              <button
                key={k}
                type="button"
                className={clsx('roll-note', isPicked(track.notes[k], picked) && 'picked')}
                data-tone={heard[k]?.tone}
                data-velocity={n.velocity}
                data-start={n.step / STEPS_PER_BEAT}
                data-end={(n.step + n.length) / STEPS_PER_BEAT}
                title={heard[k]?.title ?? pitchName(n.midi, scale)}
                tabIndex={-1}
                aria-hidden="true"
                data-index={k}
                onMouseDown={(e) => e.preventDefault()}
                style={{ gridRow: hi - n.midi + 2, gridColumn: `${n.step + 2} / span ${n.length}` }}
              >
                <span
                  className="roll-note-bar"
                  style={{
                    width: `${Math.min(1, drawn) * 100}%`,
                    opacity: velocity === 1 ? undefined : quietest + (1 - quietest) * velocity,
                  }}
                />
                <span
                  className="roll-note-handle"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return
                    e.currentTarget.setPointerCapture(e.pointerId)
                    const box = e.currentTarget.closest('.roll-note')!.getBoundingClientRect()
                    grab.current = e.clientX - box.right
                    onPick({ step: n.step, midi: track.notes[k].midi })
                    hold({ index: k, length: n.length })
                  }}
                  onPointerMove={(e) => {
                    if (resizing.current?.index !== k) return
                    const length = lengthAt(k, e.currentTarget, e.clientX, grab.current, e.altKey || e.metaKey)
                    if (length !== resizing.current.length) hold({ index: k, length })
                  }}
                  onPointerUp={() => {
                    const held = resizing.current
                    if (held?.index === k && held.length !== track.notes[k].length) setLength(k, held.length)
                    hold(null)
                  }}
                  onPointerCancel={() => hold(null)}
                />
              </button>
            )
          })}
        </div>
        <VelocityLane
          notes={shown}
          written={track.notes}
          heard={heard}
          scale={scale}
          picked={picked}
          onPick={onPick}
          onVelocity={setVelocity}
          onResize={resizeBy}
        />
      </div>
    </div>
  )
}

interface Props {
  track: MelodyTrack
  onChange: (track: MelodyTrack) => void
}

// One melody track is one module: it is added, collapsed, opened and removed like the others.
export function TrackModule({ track, onChange }: Props) {
  const { chords, scale, chordLengths: lengths, derived, bar, mainPlaying: playing, position } = useScene()
  const total = derived.timeline.total
  const grid = (track.grid ?? DEFAULT_ROLL_GRID) * STEPS_PER_BEAT
  const [picked, setPicked] = useState<Picked | null>(null)
  const [draw, setDraw] = useState(false)
  const note = track.notes.find((n) => isPicked(n, picked))
  const setVelocity = (velocity: number) => {
    if (!note) return
    onChange({ ...track, notes: track.notes.map((n) => (n === note ? withVelocity(n, velocity) : n)) })
  }
  const legato = () => onChange({ ...track, notes: legatoNotes(track.notes, total * STEPS_PER_BEAT, note) })
  const { noteColors } = usePrefs()
  const heard = useMemo(
    () =>
      rollNotes(
        track.notes.map((n) => ({ step: n.step, midi: n.midi + track.transpose })),
        chords,
        lengths,
        scale,
        noteColors,
      ),
    [track.notes, track.transpose, chords, lengths, scale, noteColors],
  )
  const view = useTrackView(track)
  const title = trackLabel(track.name)
  return (
    <ModuleShell
      id={trackKey(track.id)}
      title={title}
      channel={{ bus: trackBus(track.id), label: title }}
      summary={
        <TrackSummary
          track={track}
          heard={heard}
          chords={chords}
          scale={scale}
          lengths={lengths}
          bar={bar}
          position={position}
          live={playing !== null}
          options={[
            { label: 'Sound', value: MELODY_SOUNDS[track.sound]?.name ?? track.sound },
            { label: 'Notes', value: track.notes.length },
            { label: 'Length', value: barsLabel(Math.ceil(total / bar)) },
            { label: 'View', value: view === 'notes' ? 'Notes' : 'Roll' },
          ]}
        />
      }
      aside={
        <div className="track-toolbar">
          <div className="track-control">
            <Button
              size="xs"
              px={0}
              className="track-square"
              variant={draw ? 'filled' : 'default'}
              aria-label="Draw mode"
              aria-pressed={draw}
              title="Draw mode (B): a single click adds or deletes a note"
              onClick={() => setDraw((on) => !on)}
            >
              <IconPencil size={14} />
            </Button>
            <Tooltip
              multiline
              w={240}
              withArrow
              label="Double-click an empty cell to add a note one grid cell long (Grid is in More), a note to delete it. Click a note to pick it for its velocity and Legato, click empty space to clear the pick so Legato stretches every note. Drag the right edge of a note to resize it on the grid, hold Alt to move by single steps. In Draw mode (B) a single click adds or deletes. With the keyboard: arrows move, Enter adds or deletes, Shift with Left or Right resizes by a grid cell, Alt too for a step, Escape clears the pick."
            >
              <span className="info-icon">
                <IconInfoCircle size={14} />
              </span>
            </Tooltip>
          </div>
          <div className="track-control">
            <span className="track-control-label">Picked note</span>
            <DraftNumberInput
              w={84}
              size="xs"
              aria-label="Note velocity"
              suffix="%"
              min={1}
              max={100}
              step={5}
              allowDecimal={false}
              allowNegative={false}
              disabled={!note}
              value={note ? Math.round((note.velocity ?? 1) * 100) : ''}
              onCommit={(v) => setVelocity(v / 100)}
            />
            <Button
              size="xs"
              variant="default"
              title={note ? 'Stretch the picked note to the next note' : 'Stretch every note to the next note'}
              onClick={legato}
            >
              Legato
            </Button>
          </div>
          <MoreMenu width={260}>
            <TextInput
              label="Track name"
              size="xs"
              value={track.name}
              onChange={(e) => onChange({ ...track, name: e.currentTarget.value })}
            />
            <OptionSelect
              label="Track sound"
              size="xs"
              inMenu
              data={namedOptions(MELODY_SOUNDS)}
              value={track.sound}
              onChange={(v) => onChange({ ...track, sound: v })}
            />
            <OptionSelect
              label="Grid"
              size="xs"
              inMenu
              data={GRIDS.map((beats) => ({ value: String(beats), label: GRID_LABELS[beats] }))}
              value={String(track.grid ?? DEFAULT_ROLL_GRID)}
              onChange={(v) => onChange(withGrid(track, Number(v) as RollGrid))}
            />
            <Input.Wrapper label="Transpose" size="xs">
              <Button.Group w="100%">
                {[
                  [-12, '−oct', '−oct: down an octave'],
                  [-1, '−', 'Down a semitone'],
                ].map(([d, label, hint]) => (
                  <Button
                    key={label}
                    size="compact-xs"
                    variant="default"
                    aria-label={hint as string}
                    title={hint as string}
                    disabled={track.transpose + (d as number) < -LIMIT}
                    onClick={() => onChange({ ...track, transpose: track.transpose + (d as number) })}
                  >
                    {label}
                  </Button>
                ))}
                <Button
                  size="compact-xs"
                  variant="default"
                  className="track-transpose-value"
                  c="var(--text-body)"
                  title="Back to the original pitch"
                  onClick={() => onChange({ ...track, transpose: 0 })}
                >
                  {shift(track.transpose)}
                </Button>
                {[
                  [1, '+', 'Up a semitone'],
                  [12, '+oct', '+oct: up an octave'],
                ].map(([d, label, hint]) => (
                  <Button
                    key={label}
                    size="compact-xs"
                    variant="default"
                    aria-label={hint as string}
                    title={hint as string}
                    disabled={track.transpose + (d as number) > LIMIT}
                    onClick={() => onChange({ ...track, transpose: track.transpose + (d as number) })}
                  >
                    {label}
                  </Button>
                ))}
              </Button.Group>
            </Input.Wrapper>
            <Input.Wrapper label="Compact view" size="xs">
              <SegmentedControl
                fullWidth
                size="xs"
                radius="md"
                aria-label="Compact view"
                value={track.compactView ?? 'default'}
                onChange={(v) => onChange(withView(track, v as CompactView | 'default'))}
                data={VIEW_CHOICES}
              />
            </Input.Wrapper>
          </MoreMenu>
        </div>
      }
    >
      <Stack gap="sm">
        <PianoRoll
          position={position}
          grid={grid}
          track={track}
          chords={chords}
          lengths={lengths}
          bar={bar}
          total={total}
          scale={scale}
          playing={playing}
          heard={heard}
          picked={picked}
          draw={draw}
          onDraw={() => setDraw((on) => !on)}
          onPick={setPicked}
          onChange={onChange}
        />
      </Stack>
    </ModuleShell>
  )
}
