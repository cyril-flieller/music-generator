import { Text } from '@mantine/core'
import { roleOfPc, type Chord } from '../theory/chords'
import { arpeggioOrder, type ChordRhythm } from '../theory/comping'
import { stringName, type GuitarShape } from '../voicing/guitar'
import { Tab, type TabBar } from './Tab'

interface Props {
  tuning: number[]
  chords: Chord[]
  shapes: (GuitarShape | null)[]
  comp: ChordRhythm
  playing: number | null
}

export function ChordTab({ tuning, chords, shapes, comp, playing }: Props) {
  const guitarBars: TabBar[] = chords.map((chord, b) => {
    const shape = shapes[b]
    if (!shape) return { notes: [] }
    const strings = shape.frets.flatMap((f, s) => (f === null ? [] : [s]))
    const order = arpeggioOrder(strings.length, comp.hits.length, comp.arpeggio)
    return {
      notes: comp.hits.flatMap((h, k) =>
        (h.kind === 'arp' ? [strings[order[k]]] : strings).map((s) => {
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
      marks: comp.hits.flatMap((h) =>
        h.kind === 'down' || h.kind === 'up' ? [{ beat: h.beat, text: h.kind === 'down' ? '↓' : '↑' }] : [],
      ),
    }
  })

  return (
    <Tab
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
