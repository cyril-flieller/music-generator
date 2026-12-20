import { useSignal } from '../../hooks/useSignal'
import type { Signal } from '../../util/signal'
import type { ImprovNote } from '../../hooks/usePlayback'
import { KEYBOARD_RANGE, keysWithSounding, neckWithSounding, type ImprovView } from '../../theory/improvNeck'
import { NECK_FRETS } from '../../theory/neck'
import type { View } from '../sceneContext'
import { Fretboard } from '../Fretboard'
import { Piano } from '../Piano'

interface Props {
  improv: ImprovView
  view: View
  active: boolean
  sounding: Signal<ImprovNote | null>
}

// Owns the per-note subscription so the rest of the section does not re-render on every improv note.
export function ImprovBoards({ improv, view, active, sounding }: Props) {
  const current = useSignal(sounding)
  const note = active ? current : null
  return (
    <>
      {view !== 'piano' && (
        <div className="neck-scroll" role="region" aria-label="Fretboard" tabIndex={0}>
          <Fretboard
            strings={6}
            frets={[0, NECK_FRETS]}
            marks={neckWithSounding(improv, note)}
            lines={improv.lines}
            label={`${improv.chord.symbol} on the neck`}
          />
        </div>
      )}
      {view !== 'guitar' && (
        <div className="improv-keyboard">
          <Piano
            marks={keysWithSounding(improv, note)}
            range={KEYBOARD_RANGE}
            label={`${improv.chord.symbol} on piano`}
          />
        </div>
      )}
    </>
  )
}
