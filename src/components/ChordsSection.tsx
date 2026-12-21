import { Box, Group, SimpleGrid, Tooltip, VisuallyHidden } from '@mantine/core'
import { IconPencil, IconWand } from '@tabler/icons-react'
import { useRef, type ReactNode } from 'react'
import { REFERENCE_LABEL, ROLE_NAMES, toneOfDegree, toneOfRole } from '../display/tones'
import { usePrefs } from '../hooks/usePrefs'
import { CHORD_RHYTHMS } from '../theory/comping'
import type { Alter, ChordType, Quality, Role, Seventh } from '../theory/chords'
import { noteName } from '../theory/notes'
import { RANDOM, type Progression } from '../theory/progression'
import type { GuitarShape } from '../voicing/guitar'
import { ChordCard } from './ChordCard'
import { useReorder } from '../hooks/useReorder'
import { useScene, useToggleSelect } from './sceneContext'
import { ChordTab } from './ChordTab'
import { ModuleShell } from './ModuleShell'
import { ToolButton } from './ToolButton'
import { ChordsSummary } from './compact/ChordsSummary'
import type { SummaryItem } from './compact/OptionsLine'
import { GRID_COLS, GRID_GAP } from './tabLayout'

const ROLE_ORDER: Role[] = ['R', '2', '3', '4', '5', '6', '7', '9']

interface GuitarProps {
  tuning: number[]
  shapes: (GuitarShape | null)[]
  shapeCounts: number[]
  onShape: (i: number, dir: 1 | -1) => void
}

interface PianoProps {
  voicings: number[][]
  labels: string[]
  ranges: [number, number][]
  onChange: (i: number, dir: 1 | -1) => void
}

interface ChordActions {
  onPlay: (i: number) => void
  onToggleLock: (i: number) => void
  onReroll: (i: number) => void
  onSetType: (i: number, type: ChordType) => void
  onSetQuality: (i: number, quality: Quality | null) => void
  onSetAlter: (i: number, alter: Alter | null) => void
  onSetSeventh: (i: number, seventh: Seventh) => void
  onSetDegree: (i: number, degree: number) => void
  onSwap: (from: number, to: number) => void
}

interface Props {
  // The chosen options, shown on one line when the module is collapsed and stopped.
  options: SummaryItem[]
  onVary: () => void
  progression: Progression
  chordRhythms: string[]
  rhythmOverrides: (string | null)[]
  onChordRhythm: (i: number, rhythm: string | null) => void
  onChordDynamic: (i: number, level: number | null) => void
  onChordTie: (i: number, tie: boolean) => void
  guitar: GuitarProps
  piano: PianoProps
  actions: ChordActions
  controls?: ReactNode
}

// Touches on the tools of a card, its shape arrows or a field keep their own meaning instead of lifting the card.
const CARD_TOUCH = '.card-tools, .shape-picker > button, input, [role="option"]'

export function ChordsSection(p: Props) {
  const { progression, guitar, piano, actions } = p
  const {
    chords,
    scale,
    chordLengths,
    chordSpans,
    meter,
    bar,
    pulse,
    view,
    showTab,
    showRhythm,
    playing,
    paused,
    position,
    selected,
    active,
  } = useScene()
  const toggleSelect = useToggleSelect()
  const isRandom = progression.source === RANDOM
  const modifiedLabel = isRandom ? 'Modified' : `Modified from preset ${progression.source}`
  const grid = useRef<HTMLDivElement>(null)
  const { noteColors } = usePrefs()
  const reorder = useReorder({ container: grid, onMove: actions.onSwap, ignoreTouch: CARD_TOUCH })

  return (
    <ModuleShell
      id="chords"
      channel={{ bus: 'chords', label: 'Chords' }}
      summary={
        <ChordsSummary
          chords={chords}
          lengths={chordLengths}
          bar={bar}
          locked={progression.slots.map((s) => s.locked)}
          playing={playing}
          paused={paused}
          position={position}
          audible={chordSpans}
          options={p.options}
          onToggleLock={actions.onToggleLock}
        />
      }
      collapsedAction={<ToolButton label="Vary unlocked chords" icon={IconWand} onClick={p.onVary} />}
      meta={
        progression.modified && (
          <Tooltip label={modifiedLabel} openDelay={200}>
            <span className="modified-mark" role="img" aria-label={modifiedLabel} tabIndex={0}>
              <IconPencil size={14} />
            </span>
          </Tooltip>
        )
      }
      aside={
        <Group gap="xs" wrap="wrap">
          {p.controls}
        </Group>
      }
    >
      <VisuallyHidden role="status" aria-live="polite">
        {playing !== null && chords[playing] ? `${paused ? 'Paused on' : 'Playing'} ${chords[playing].symbol}` : ''}
      </VisuallyHidden>

      <Group gap="md" className="legend" mb="md" aria-label={`Note colors, ${REFERENCE_LABEL[noteColors]}`}>
        <span className="legend-reference">Notes {REFERENCE_LABEL[noteColors]}</span>
        {noteColors === 'chord'
          ? ROLE_ORDER.filter((r) => chords.some((c) => c.roles.includes(r))).map((r) => (
              <span key={r} data-tone={toneOfRole(r)} className="legend-item">
                <span className="legend-dot">{r}</span>
                {ROLE_NAMES[r]}
              </span>
            ))
          : scale.map((n, d) => (
              <span key={d} data-tone={toneOfDegree(d)} className="legend-item">
                <span className="legend-dot">{d + 1}</span>
                {noteName(n)}
              </span>
            ))}
      </Group>

      {showTab && (
        <Box mb="md">
          <ChordTab
            tuning={guitar.tuning}
            scale={scale}
            chords={chords}
            shapes={guitar.shapes}
            comps={p.chordRhythms.map((id) => CHORD_RHYTHMS[id] ?? CHORD_RHYTHMS.sustain)}
            active={active}
            lengths={chordLengths}
            spans={chordSpans}
            bar={bar}
            pulse={pulse}
            rhythm={showRhythm}
            position={position}
            onSelect={toggleSelect}
            selected={selected}
          />
        </Box>
      )}

      <SimpleGrid cols={GRID_COLS} spacing={GRID_GAP} ref={grid}>
        {chords.map((chord, i) => (
          <ChordCard
            key={progression.slots[i].id}
            index={i}
            chord={chord}
            slot={progression.slots[i]}
            scale={scale}
            view={view}
            pianoNotes={piano.voicings[i]}
            pianoLabel={piano.labels[i]}
            onPiano={(dir) => piano.onChange(i, dir)}
            range={piano.ranges[i]}
            shape={guitar.shapes[i]}
            shapeCount={guitar.shapeCounts[i]}
            onShape={(dir) => guitar.onShape(i, dir)}
            active={active === i}
            selected={selected === i}
            onSelect={() => toggleSelect(i)}
            {...reorder.item(i)}
            rerollHint={isRandom ? 'Reroll with any chord of the scale' : 'Reroll with a chord of the same function'}
            onPlay={() => actions.onPlay(i)}
            onToggleLock={() => actions.onToggleLock(i)}
            onReroll={() => actions.onReroll(i)}
            onSetType={(t) => actions.onSetType(i, t)}
            onSetQuality={(q) => actions.onSetQuality(i, q)}
            onSetAlter={(a) => actions.onSetAlter(i, a)}
            onSetSeventh={(x) => actions.onSetSeventh(i, x)}
            onSetDegree={(d) => actions.onSetDegree(i, d)}
            rhythm={p.rhythmOverrides[i] ?? null}
            meter={meter}
            onRhythm={(r) => p.onChordRhythm(i, r)}
            onDynamic={(level) => p.onChordDynamic(i, level)}
            onTie={(tie) => p.onChordTie(i, tie)}
            last={i === chords.length - 1}
          />
        ))}
      </SimpleGrid>
    </ModuleShell>
  )
}
