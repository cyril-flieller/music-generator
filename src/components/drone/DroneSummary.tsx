import { toneOfNote } from '../../display/tones'
import { usePrefs } from '../../hooks/usePrefs'
import { nameOfNote } from '../../theory/noteNames'
import { puckAt } from '../../theory/drone/path'
import type { SceneDrone } from '../../song/types'
import { OptionsLine } from '../compact/OptionsLine'
import { useScene } from '../sceneContext'
import { STILL, modAt, routeCount } from './motion'
import { modSpan } from './canvas'

const SAMPLES = 64

// The path at rest, small: the same curve as the pad, one unit square wide.
function MiniPath({ drone }: { drone: SceneDrone }) {
  const { path, puck } = drone
  const points =
    path.mode === 'still'
      ? []
      : Array.from({ length: SAMPLES + 1 }, (_, i) => puckAt(path, puck, (path.bars * i) / SAMPLES))
  return (
    <svg className="drone-mini" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
      {points.length > 1 && (
        <polyline className="drone-mini-path" points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
      )}
      <circle className="drone-mini-puck" cx={puck[0]} cy={puck[1]} r={0.07} />
    </svg>
  )
}

// The first modulator at rest, over two of its cycles: the curve of the Motion zone, small.
function MiniMod({ drone }: { drone: SceneDrone }) {
  const span = modSpan(drone, 0, STILL.bpm)
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const x = i / SAMPLES
    return `${x},${0.5 - modAt(drone, 0, STILL, x * span) * 0.42}`
  })
  return (
    <svg className="drone-mini" viewBox="0 0 1 1" preserveAspectRatio="none" role="img" aria-label="Wave 1 curve">
      <polyline className="drone-mini-mod" points={points.join(' ')} />
    </svg>
  )
}

interface Props {
  drone: SceneDrone
  voicings: number[][]
}

// Stopped or playing, the collapsed module is one line: the preset, the notes held under the current chord, the path.
export function DroneSummary({ drone, voicings }: Props) {
  const { chords, scale, active } = useScene()
  const { noteColors } = usePrefs()
  const at = Math.min(active ?? 0, voicings.length - 1)
  const chord = chords[at]
  const held = (voicings[at] ?? []).flatMap((midi, voice) =>
    drone.notes.voices[voice] && chord
      ? [{ voice, name: nameOfNote(midi, chord, scale), tone: toneOfNote({ midi, chord, scale, noteColors }).tone }]
      : [],
  )
  return (
    <OptionsLine
      items={[
        { label: 'Preset', value: drone.preset },
        { label: 'Routes', value: routeCount(drone.routes) },
      ]}
    >
      <span className="drone-held" aria-label={chord ? `Held under ${chord.symbol}` : 'Held notes'}>
        {held.map((n) => (
          <span key={n.voice} className="drone-held-note" data-tone={n.tone} title={`Voice ${n.voice + 1}`}>
            {n.name}
          </span>
        ))}
      </span>
      <MiniPath drone={drone} />
      <MiniMod drone={drone} />
    </OptionsLine>
  )
}
