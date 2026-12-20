import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { describeTone, toneOfNote } from '../../display/tones'
import type { HeardNote } from '../../hooks/usePlayback'
import { useToneContext } from '../../hooks/usePrefs'
import type { Chord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import type { SpelledNote } from '../../theory/notes'
import { nameOfNote } from '../../theory/noteNames'
import { ChordRows } from './ChordRows'
import { LEVELS } from './noteLanes'
import { ROW_HEIGHT, STRIP_HEIGHT, WIDE, rowTop } from './stripGeometry'
import { extendLayout, laneNotes, spanOf, spansOf, type Column, type StripLayout } from './stripLayout'
import { clsx } from '../../util/clsx'
import { deepEqual } from '../../util/deepEqual'

const widths = new Map<string, number>()
let canvas: CanvasRenderingContext2D | null | undefined

// Width of a label in the page font, bold.
function measure(text: string, font: number): number {
  const key = `${font}:${text}`
  let width = widths.get(key)
  if (width === undefined) {
    canvas ??= document.createElement('canvas').getContext('2d')
    if (canvas) canvas.font = `700 ${font}px ${getComputedStyle(document.body).fontFamily}`
    width = canvas ? canvas.measureText(text).width : text.length * font * 0.7
    widths.set(key, width)
  }
  return width
}
function Name({ text }: { text: string }) {
  return text.length > 1 ? (
    <>
      {text[0]}
      <span className="acc">{text.slice(1)}</span>
    </>
  ) : (
    text
  )
}

interface Props {
  notes: HeardNote[]
  chords: Chord[]
  lengths: number[]
  // The length of a bar in beats.
  bar?: number
  scaleNotes: SpelledNote[]
  // Where each chord is heard, when that differs from its column: a pushed change sounds before its bar.
  audible?: ChordSpan[]
}

// The notes of the current pass over the progression, each where the scheduler put it on the chords' columns, as long as
// its slot, named in the key and toned by its role over the chord sounding when it starts. The newest one is the last drawn,
// which says it is the one playing.
export function NoteStrip({ notes, chords, lengths, bar, scaleNotes, audible }: Props) {
  const [columns, setColumns] = useState<Column[]>([])
  const strip = useRef<HTMLDivElement>(null)
  const [kept, setKept] = useState<StripLayout | null>(null)
  const spans = useMemo(() => spansOf(lengths, bar), [lengths, bar])
  const tones = useToneContext(scaleNotes)

  useLayoutEffect(() => {
    const list = strip.current
    if (!list) return
    // The rows are laid end to end, so the notes keep one order along the whole progression.
    const measureColumns = () => {
      const next = [...list.children].flatMap((row, r) =>
        [...row.children].map((c) => ({
          left:
            r * list.clientWidth + (c as HTMLElement).offsetLeft - (row.firstElementChild as HTMLElement).offsetLeft,
          width: (c as HTMLElement).clientWidth,
        })),
      )
      setColumns((old) => (deepEqual(old, next) ? old : next))
    }
    measureColumns()
    const observer = new ResizeObserver(measureColumns)
    observer.observe(list)
    return () => observer.disconnect()
  }, [lengths, bar])

  const shown = useMemo(
    () =>
      notes.map((note) => {
        const chord = chords[spanOf(audible ?? spans, note.beat)]
        const info = toneOfNote({ midi: note.midi, chord, ...tones })
        return {
          name: chord ? nameOfNote(note.midi, chord, scaleNotes) : '',
          ...info,
          role: describeTone(info, tones.noteColors),
          target: tones.noteColors === 'key' && info.chordTone,
        }
      }),
    [notes, scaleNotes, chords, spans, audible, tones],
  )
  const lane = useMemo(
    () =>
      laneNotes(
        notes,
        spans,
        columns,
        shown.map((n) => n.name),
      ),
    [notes, spans, columns, shown],
  )
  const layout = extendLayout(kept, lane, measure)
  if (layout !== kept) setKept(layout)
  const { placed } = layout

  return (
    <ChordRows ref={strip} lengths={lengths} count={lengths.length} bar={bar} aria-hidden>
      {(row) =>
        spans.slice(row.from, row.to).map((span, k) => {
          const i = row.from + k
          return (
            <li key={i} className="cs-note-column" style={{ height: STRIP_HEIGHT }}>
              {notes.map((note, n) => {
                const spot = placed[n]
                if (!spot || spanOf(spans, note.beat) !== i) return null
                const { name, tone, role, target } = shown[n]
                const left = `${((note.beat - span.start) / span.length) * 100}%`
                const spec = LEVELS[spot.level]
                const label = !spec ? '' : spec.letterOnly ? name.slice(0, 1) : name
                const dot = !spec
                const full = {
                  left,
                  width: spot.width,
                  top: WIDE.top,
                  height: WIDE.height,
                  lineHeight: `${WIDE.height}px`,
                }
                const style: CSSProperties =
                  spot.kind === 'wide'
                    ? full
                    : spot.kind === 'tall'
                      ? { ...full, fontSize: spec?.font, padding: spec ? `0 ${spec.pad}px` : 0 }
                      : {
                          left,
                          width: spot.width,
                          top: rowTop(spot.lane) + (dot ? (ROW_HEIGHT - spot.width) / 2 : 0),
                          height: dot ? spot.width : ROW_HEIGHT,
                          lineHeight: `${ROW_HEIGHT}px`,
                          fontSize: spec?.font,
                          padding: spec ? `0 ${spec.pad}px` : 0,
                        }
                return (
                  <span
                    key={`${note.loop}:${n}`}
                    title={[name, role, note.articulation].filter(Boolean).join(', ')}
                    data-tone={tone}
                    data-target={target || undefined}
                    data-level={spot.kind === 'wide' ? 'wide' : spot.level}
                    className={clsx('cs-note-chip', spot.kind, note.articulation && `art-${note.articulation}`)}
                    style={style}
                  >
                    {spot.kind === 'wide' ? name : <Name text={label} />}
                  </span>
                )
              })}
            </li>
          )
        })
      }
    </ChordRows>
  )
}
