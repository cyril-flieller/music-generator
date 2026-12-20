import type { HeardNote } from '../../hooks/usePlayback'
import type { Signal } from '../../util/signal'
import type { Chord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import type { SpelledNote } from '../../theory/notes'
import { noteName } from '../../theory/notes'
import { CompactFrame } from './CompactFrame'
import { toneOfDegree } from '../../display/tones'
import { NotesStack } from './NotesStack'
import type { NoteTag } from './noteTags'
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
  // The notes the module will play, one label a chord, to show while stopped.
  notes?: NoteTag[]
}

// Stopped: the options, then the notes the module is going to play when it has them (the bass line), or else the notes of
// the scale it draws from, as text. Playing: the notes heard, drawn on the chords' columns.
export function HeardStrip({ options, active, sounding, chords, lengths, bar, audible, scaleNotes, notes }: Props) {
  const heard = useHeardNotes(sounding, active)
  return (
    <CompactFrame
      playing={active}
      options={<OptionsLine items={options} />}
      line={
        <NotesStack
          label={notes ? 'Notes' : 'Scale'}
          tags={notes ?? scaleNotes.map((n, d) => ({ name: noteName(n), tone: toneOfDegree(d) }))}
        />
      }
    >
      <NoteStrip notes={heard} chords={chords} lengths={lengths} bar={bar} audible={audible} scaleNotes={scaleNotes} />
    </CompactFrame>
  )
}
