import type { HeardNote } from '../../hooks/usePlayback'
import type { Signal } from '../../util/signal'
import type { Chord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import type { SpelledNote } from '../../theory/notes'
import { NoteStrip } from './NoteStrip'
import { OptionsLine, type SummaryItem } from './OptionsLine'
import { useHeardNotes } from './useHeardNotes'

interface Props {
  options: SummaryItem[]
  active: boolean
  sounding: Pick<Signal<HeardNote | null>, 'get' | 'subscribe'>
  chords: Chord[]
  lengths: number[]
  bar?: number
  audible?: ChordSpan[]
  scaleNotes: SpelledNote[]
}

// Stopped: the options on one slim line. Playing: the notes heard, drawn on the chords' columns.
export function HeardStrip({ options, active, sounding, chords, lengths, bar, audible, scaleNotes }: Props) {
  const notes = useHeardNotes(sounding, active)
  if (!active) return <OptionsLine items={options} />
  return (
    <NoteStrip notes={notes} chords={chords} lengths={lengths} bar={bar} audible={audible} scaleNotes={scaleNotes} />
  )
}
