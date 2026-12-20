import { SegmentedControl, Text } from '@mantine/core'
import { IconMinus, IconPlus } from '@tabler/icons-react'
import { usePrefs } from '../../hooks/usePrefs'
import {
  DRONE_FOLLOWS,
  FADE_STEPS,
  GLIDE_STEPS,
  MAX_OCTAVE,
  MIN_OCTAVE,
  type DroneFollow,
  type DroneNotes,
} from '../../theory/droneTypes'
import { useScene } from '../sceneContext'
import { ToolButton } from '../ToolButton'
import { useDrone } from './context'
import { LockButton } from './LockButton'
import { ParamSlider } from './ParamSlider'
import { discreteScale, formatBars } from './scales'
import { ValueSlider } from './ValueSlider'
import { VoiceLanes } from './VoiceLanes'

const FOLLOW_LABELS: Record<DroneFollow, string> = { key: 'Key', shared: 'Shared notes', root: 'Chord root' }

const FOLLOW_HINTS: Record<DroneFollow, string> = {
  key: 'Holds the key. Nothing moves when the chords change.',
  shared: 'Keeps every note the next chord still has, glides the others.',
  root: 'Root, fifth and octave of each chord.',
}

const glideScale = discreteScale(GLIDE_STEPS)
const fadeScale = discreteScale(FADE_STEPS)

const formatOctave = (octave: number) => (octave > 0 ? `+${octave}` : String(octave))

export function NotesPanel({ title }: { title?: string }) {
  const { drone, send, voicings } = useDrone()
  const { chords, scale, chordLengths, bar, playing } = useScene()
  const { noteColors } = usePrefs()
  const { notes } = drone
  const setNotes = (patch: Partial<DroneNotes>) =>
    send({ type: 'drone/patch', patch: { notes: { ...notes, ...patch } } })
  const toggle = (voice: number) =>
    setNotes({ voices: notes.voices.map((on, i) => (i === voice ? !on : on)) as DroneNotes['voices'] })

  return (
    <div className="drone-zone" role="group" aria-label="Notes">
      <div className="drone-zone-head">
        {title && <h4 className="drone-zone-title">{title}</h4>}
        <SegmentedControl
          size="xs"
          aria-label="Follow"
          className="drone-segments"
          value={notes.follow}
          onChange={(follow) => setNotes({ follow: follow as DroneFollow })}
          data={DRONE_FOLLOWS.map((f) => ({ value: f, label: FOLLOW_LABELS[f] }))}
        />
        <LockButton lock="notes" />
      </div>
      <VoiceLanes
        voicings={voicings}
        chords={chords}
        scale={scale}
        lengths={chordLengths}
        bar={bar}
        noteColors={noteColors}
        voices={notes.voices}
        playing={playing}
        onToggle={toggle}
      />
      <div className="drone-notes-line">
        <Text fz="sm" c="dimmed" className="drone-hint">
          {FOLLOW_HINTS[notes.follow]}
        </Text>
        <div className="drone-octave" role="group" aria-label="Octave">
          <span className="drone-octave-name">Octave</span>
          <ToolButton
            label="Octave down"
            icon={IconMinus}
            size="lg"
            tone="neutral"
            className="drone-step"
            disabled={notes.octave <= MIN_OCTAVE}
            onClick={() => setNotes({ octave: notes.octave - 1 })}
          />
          <output className="drone-octave-value" aria-label="Octave value">
            {formatOctave(notes.octave)}
          </output>
          <ToolButton
            label="Octave up"
            icon={IconPlus}
            size="lg"
            tone="neutral"
            className="drone-step"
            disabled={notes.octave >= MAX_OCTAVE}
            onClick={() => setNotes({ octave: notes.octave + 1 })}
          />
        </div>
      </div>
      <div className="drone-sliders">
        <ValueSlider
          label="Glide"
          scale={glideScale}
          value={notes.glide}
          format={(v) => formatBars(v)}
          toPatch={(glide) => ({ ...drone, notes: { ...notes, glide } })}
          onCommit={(glide) => setNotes({ glide })}
        />
        <ParamSlider param="width" group="Drone" />
        <ValueSlider
          label="Fade in"
          scale={fadeScale}
          value={notes.fadeIn}
          format={(v) => formatBars(v)}
          toPatch={(fadeIn) => ({ ...drone, notes: { ...notes, fadeIn } })}
          onCommit={(fadeIn) => setNotes({ fadeIn })}
        />
        <ValueSlider
          label="Fade out"
          scale={fadeScale}
          value={notes.fadeOut}
          format={(v) => formatBars(v)}
          toPatch={(fadeOut) => ({ ...drone, notes: { ...notes, fadeOut } })}
          onCommit={(fadeOut) => setNotes({ fadeOut })}
        />
      </div>
    </div>
  )
}
