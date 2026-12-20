import { CHORD_SOUNDS, playChord } from '../audio'
import type { MelodyTracks } from '../hooks/useMelodyTracks'
import type { ProgressionControls } from '../hooks/useProgression'
import type { ScenePlayback } from '../hooks/useScenePlayback'
import type { SongEditor } from '../hooks/useSongEditor'
import { useBassArrangement } from '../hooks/useBassArrangement'
import { useVoicings } from '../hooks/useVoicings'
import type { MelodyNote } from '../theory/melody'
import { CHORD_RHYTHMS } from '../theory/comping'
import { sourceLabel } from '../theory/progression'
import { BassSection } from './BassSection'
import { ChordControls } from './ChordControls'
import { ChordsSection } from './ChordsSection'
import { DroneSection } from './drone/DroneSection'
import { DrumsSection } from './DrumsSection'
import { ImprovSection } from './ImprovSection'
import { TrackModule } from './TrackModule'
import { useScene } from './sceneContext'

interface Props {
  editor: SongEditor
  prog: ProgressionControls
  melody: MelodyTracks
  playback: ScenePlayback
  chordRhythms: string[]
  // Whether a preset also sets the bass and the drums.
  linkGroove: { on: boolean; onToggle: () => void }
  onAddTrack: (notes: MelodyNote[], sound: string) => void
}

// The modules of the open scene, in page order.
export function SceneModules({ editor, prog, melody, playback, chordRhythms, linkGroove, onAddTrack }: Props) {
  const { draft, dispatch } = editor
  const { derived } = useScene()
  const bass = useBassArrangement(editor)
  const voicings = useVoicings(editor)
  const { sound: chordSound, rhythm: chordRhythm, changes, phrase, rhythmOverrides } = draft.chords
  const { progression } = prog

  const playOneChord = async (i: number) => {
    if (!(await playback.audio.ensure())) return
    playChord(derived.piano[i], 1.6, 0, chordSound)
  }

  return (
    <>
      <ChordsSection
        onVary={prog.vary}
        options={[
          { label: 'Sound', value: CHORD_SOUNDS[chordSound]?.name ?? chordSound },
          { label: 'Rhythm', value: CHORD_RHYTHMS[chordRhythm]?.name ?? chordRhythm },
          { label: 'Preset', value: sourceLabel(progression.source) },
        ]}
        progression={progression}
        chordRhythms={chordRhythms}
        rhythmOverrides={rhythmOverrides}
        onChordRhythm={(index, rhythm) => dispatch({ type: 'chords/rhythmAt', index, rhythm })}
        onChordDynamic={(index, dynamic) => dispatch({ type: 'chords/dynamicAt', index, dynamic })}
        onChordTie={(index, tie) => dispatch({ type: 'chords/tieAt', index, tie })}
        guitar={{
          tuning: voicings.tuning,
          shapes: voicings.shapes,
          shapeCounts: voicings.shapeCounts,
          onShape: voicings.cycleShape,
        }}
        piano={{
          voicings: voicings.piano,
          labels: voicings.pianoLabels,
          ranges: voicings.pianoRanges,
          onChange: voicings.cyclePiano,
        }}
        actions={{
          onPlay: playOneChord,
          onToggleLock: prog.toggleLock,
          onReroll: prog.reroll,
          onSetType: prog.setType,
          onSetQuality: prog.setQuality,
          onSetAlter: prog.setAlter,
          onSetSeventh: prog.setSeventh,
          onSetDegree: prog.setDegree,
          onSwap: prog.swap,
        }}
        controls={
          <ChordControls
            length={prog.length}
            onLength={prog.changeLength}
            progression={{
              source: progression.source,
              currentPreset: prog.currentPreset,
              pickerGroups: prog.pickerGroups,
              pickerHint: prog.pickerHint,
              onChoose: prog.choose,
              linkGroove: linkGroove.on,
              onToggleLinkGroove: linkGroove.onToggle,
              onVary: prog.vary,
            }}
            comping={{
              chordSound,
              onChordSound: (sound) => dispatch({ type: 'chords/sound', sound }),
              chordRhythm,
              onChordRhythm: (rhythm) => dispatch({ type: 'chords/rhythm', rhythm }),
              changes,
              onChanges: (next) => dispatch({ type: 'chords/changes', changes: next }),
              phrase,
              onPhrase: (next) => dispatch({ type: 'chords/phrase', phrase: next }),
            }}
            tuning={{ id: voicings.tuningId, onChange: voicings.setTuningId }}
          />
        }
      />

      {draft.drums && (
        <DrumsSection
          pattern={draft.drums.pattern}
          onPattern={(pattern) => dispatch({ type: 'drums/pattern', pattern })}
          kit={draft.drums.kit}
          onKit={(kit) => dispatch({ type: 'drums/kit', kit })}
          edited={draft.drums.edits !== null}
          onToggle={(voice, step) => dispatch({ type: 'drums/toggle', voice, step })}
          onReset={() => dispatch({ type: 'drums/reset' })}
          barStart={playback.transport.barStart}
          bpm={editor.tempo}
        />
      )}

      {draft.bass && (
        <BassSection
          line={bass.line}
          style={bass.style}
          onStyle={bass.changeStyle}
          sound={bass.sound}
          onSound={bass.setSound}
          locks={bass.locks}
          onRegenerate={bass.regenerate}
          rhythm={bass.rhythm}
          tuning={bass.tuningId}
          onTuning={bass.setTuningId}
          options={bass.options}
          onOptions={bass.setOptions}
          onRhythm={bass.setRhythm}
          onRegenerateBar={bass.regenerateBar}
          onToggleLock={bass.toggleLock}
          sounding={playback.bassNote}
        />
      )}

      {draft.melody && (
        <ImprovSection
          options={draft.melody}
          onOptions={(patch) => dispatch({ type: 'melody/options', patch })}
          onMelody={onAddTrack}
          mode={prog.mode}
          tuning={voicings.tuning}
          active={playback.improvOn}
          sounding={playback.improvNote}
          layerRef={playback.improvLayer}
          onToggle={playback.toggleImprov}
        />
      )}

      {draft.drone && (
        <DroneSection
          drone={draft.drone}
          send={dispatch}
          bars={playback.transport.droneBars}
          bpm={editor.tempo}
          tracks={melody.tracks}
        />
      )}

      {melody.tracks.map((track) => (
        <TrackModule key={track.id} track={track} onChange={melody.update} />
      ))}
    </>
  )
}
