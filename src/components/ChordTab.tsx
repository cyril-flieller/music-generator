import { Text } from '@mantine/core'
import { roleOfPc, type Chord } from '../theory/chords'
import { arpeggioOrder, compHits, type ChordRhythm } from '../theory/comping'
import { stringName, type GuitarShape } from '../voicing/guitar'
import type { Position } from '../hooks/usePlayhead'
import { Tab, type TabBar } from './Tab'

interface Props {
  tuning: number[]
  chords: Chord[]
  shapes: (GuitarShape | null)[]
  comps: ChordRhythm[]
  playing: number | null
  lengths: number[]
  rhythm?: boolean
  position?: Position
}

export function ChordTab({ tuning, chords, shapes, comps, playing, lengths, rhythm, position }: Props) {
  const guitarBars: TabBar[] = chords.map((chord, b) => {
    const shape = shapes[b]
    const beats = lengths[b] ?? 4
    if (!shape) return { notes: [], beats }
    const strings = shape.frets.flatMap((f, s) => (f === null ? [] : [s]))
    const comp = comps[b]
    const offset = lengths.slice(0, b).reduce((a, x) => a + x, 0)
    const hits = compHits(comp, offset, beats)
    const order = arpeggioOrder(strings.length, hits.length, comp.arpeggio)
    return {
      beats,
      notes: hits.flatMap((h, k) =>
        (h.kind === 'arp' ? [strings[order[k]]] : h.kind === 'low' ? [strings[0]] : strings).map((s) => {
          const fret = shape.frets[s] as number
          return {
            beat: h.beat,
            beats: h.beats,
            string: s,
            text: String(fret),
            role: roleOfPc(chord, shape.tuning[s] + fret) ?? 'R',
            opacity: 0.45 + h.velocity * 0.55,
          }
        }),
      ),
      marks: hits.flatMap((h) =>
        h.kind === 'down' || h.kind === 'up' ? [{ beat: h.beat, text: h.kind === 'down' ? '↓' : '↑' }] : [],
      ),
    }
  })

  return (
    <Tab
      rhythm={rhythm}
      position={position}
      strings={tuning.map(stringName)}
      bars={guitarBars}
      playing={playing}
      label="Guitar tab"
      header={(b) => (
        <Text fw={700} fz="sm" truncate>
          {chords[b].symbol}
        </Text>
      )}
    />
  )
}
