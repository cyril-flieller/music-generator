import { Stack } from '@mantine/core'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MELODY_SOUNDS } from '../audio'
import { ARP_PATTERNS, randomPattern } from '../theory/arpeggio'
import { IMPROV_RHYTHMS } from '../theory/improvLine'
import { generateMelody, type MelodyNote } from '../theory/melody'
import type { ImprovLayer, ImprovNote } from '../hooks/usePlayback'
import { usePrefs } from '../hooks/usePrefs'
import type { Signal } from '../util/signal'
import { buildImprovView, createImprovModel } from '../theory/improvNeck'
import { followHint, resolveMelodyState } from '../theory/melodyState'
import { createImprovPlayer } from '../theory/improvPlayer'
import { useScene } from './sceneContext'
import { ImprovBoards } from './improv/ImprovBoards'
import { ChordInspect } from './improv/ChordInspect'
import { ImprovControls } from './improv/ImprovControls'
import { ImprovInfo } from './improv/ImprovInfo'
import type { SceneMelody } from '../song/types'
import { IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react'
import { ModuleShell } from './ModuleShell'
import { ToolButton } from './ToolButton'
import { HeardStrip } from './compact/HeardStrip'

interface Props {
  options: SceneMelody
  onOptions: (patch: Partial<SceneMelody>) => void
  onMelody: (notes: MelodyNote[], sound: string) => void
  mode: string
  tuning: number[]
  active: boolean
  sounding: Signal<ImprovNote | null>
  layerRef: RefObject<ImprovLayer | null>
  onToggle: (on: boolean) => void
}

export function ImprovSection({
  options,
  onOptions,
  onMelody,
  mode,
  tuning,
  active,
  sounding,
  layerRef,
  onToggle,
}: Props) {
  const { chords, scale, chordLengths: lengths, bar, view, playing, selected, onSelect } = useScene()
  const randomPick = useRef<string | null>(null)
  const [randomName, setRandomName] = useState<string | null>(null)

  const { sound, rate, position, stringSets, triadView, context } = options
  const piano = view === 'piano'
  const state = useMemo(() => resolveMelodyState(options, { piano }), [options, piano])
  const { neckMode, penta, follow, pattern: chosen } = state
  // The chord being looked at: the one sounding while it plays, the selected one otherwise, the first by default.
  const index = Math.min(playing ?? selected ?? 0, chords.length - 1)

  const model = useMemo(
    () => createImprovModel({ mode, scale, chords, tuning, piano, penta, follow, neckMode, position, stringSets }),
    [mode, scale, chords, tuning, piano, penta, follow, neckMode, position, stringSets],
  )
  const player = useMemo(() => createImprovPlayer(model), [model])
  const { noteColors } = usePrefs()
  const improv = useMemo(
    () => buildImprovView(model, index, triadView, context, noteColors),
    [model, index, triadView, context, noteColors],
  )

  const next = useMemo<ImprovLayer['next']>(
    () => (i, step, prev, dir, strong) => {
      let pattern = chosen
      if (chosen.kind === 'random') {
        if (step === 0 || !randomPick.current) {
          randomPick.current = randomPattern(randomPick.current)
          setRandomName(ARP_PATTERNS[randomPick.current].name)
        }
        pattern = ARP_PATTERNS[randomPick.current]
      }
      return player.next(i, pattern, step, prev, dir, strong)
    },
    [chosen, player],
  )

  const summaryValue =
    state.summary.label === 'Triads'
      ? (state.summary.detail ?? 'Whole keyboard')
      : state.summary.label === 'Position' && improv.positionName
        ? `${improv.scaleName} · ${improv.positionName}`
        : improv.scaleName
  const hint = followHint({ mode, tonic: scale[0], chord: chords[index], audible: state.followAudible })

  const rhythm = IMPROV_RHYTHMS[rate] ?? IMPROV_RHYTHMS.eighths
  const layer = useMemo<ImprovLayer>(() => ({ sound, next, rhythm }), [sound, next, rhythm])
  useEffect(() => {
    layerRef.current = layer
  }, [layerRef, layer])

  return (
    <ModuleShell
      id="melody"
      channel={{ bus: 'melody', label: 'Melody' }}
      afterMute={
        <ToolButton
          label={active ? 'Stop melody' : 'Play melody'}
          icon={active ? IconPlayerStopFilled : IconPlayerPlayFilled}
          tone="transport"
          active={active}
          onClick={() => onToggle(!active)}
        />
      }
      summary={
        <HeardStrip
          options={[
            { label: 'Sound', value: MELODY_SOUNDS[sound]?.name ?? sound },
            { label: 'Rhythm', value: rhythm.name },
            { label: 'Pattern', value: chosen.name },
            { label: state.summary.label, value: summaryValue },
          ]}
          active={active}
          sounding={sounding}
          chords={chords}
          lengths={lengths}
          bar={bar}
          scaleNotes={scale}
        />
      }
      aside={
        <ImprovControls
          options={options}
          state={state}
          hasPenta={model.hasPenta}
          keyPositions={model.keyPositions}
          positionSystem={model.positionSystem}
          positionIndex={model.positionIndex}
          followHint={hint}
          onChange={onOptions}
          onGenerate={() => onMelody(generateMelody(lengths, rhythm, next, bar), sound)}
        />
      }
    >
      <Stack gap="md">
        <div className="improv-top">
          <ImprovInfo
            improv={improv}
            neckMode={neckMode}
            follow={follow}
            piano={piano}
            stringSets={stringSets}
            pattern={chosen}
            randomName={randomName}
          />
          <ChordInspect chords={chords} index={index} sounding={playing !== null} onSelect={onSelect} />
        </div>
        <ImprovBoards improv={improv} view={view} active={active} sounding={sounding} />
      </Stack>
    </ModuleShell>
  )
}
