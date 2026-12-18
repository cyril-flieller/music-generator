import { Box, Container, Stack, Text, Title } from '@mantine/core'
import { useMemo, useState } from 'react'
import { BASS_SOUNDS, playChord } from './audio'
import { DRUM_PATTERNS, nextHit, patternRows, type DrumVoice, type Hit } from './theory/drums'
import {
  BASS_TUNINGS,
  RHYTHMS,
  bassLine,
  defaultStyleRhythm,
  seededRng,
  type BassOptions,
  type BassStyle,
} from './theory/bass'
import type { View } from './components/ChordCard'
import { BassSection } from './components/BassSection'
import { ChordsSection } from './components/ChordsSection'
import { DrumsSection } from './components/DrumsSection'
import { ImprovSection } from './components/ImprovSection'
import type { PickerItem } from './components/ProgressionPicker'
import { Toolbar } from './components/Toolbar'
import { usePlayback } from './hooks/usePlayback'
import { buildChord, type ChordType } from './theory/chords'
import { parseNote } from './theory/notes'
import {
  INITIAL_FEEL,
  INITIAL_PRESET,
  RANDOM,
  anotherPreset,
  applyPreset,
  categoryOf,
  padBars,
  randomProgression,
  reseed,
  rerolled,
  type BassBar,
  type Progression,
} from './theory/progression'
import { FEELS, PRESETS, feelOf, pickerPresets, presetChords, type Preset, type Slot } from './theory/presets'
import { getMode, scaleNotes } from './theory/scales'
import { TUNINGS, findShapes, shapeMidi, voiceGuitar } from './voicing/guitar'
import { keyboardRange, pianoVoicings as pianoVoicingOptions, voicePiano } from './voicing/piano'

export default function App() {
  const [key, setKey] = useState('C')
  const [mode, setMode] = useState('major-0')
  const [length, setLength] = useState(4)
  const [view, setView] = useState<View>('both')
  const [bpm, setBpm] = useState(90)
  const [linkGroove, setLinkGroove] = useState(true)
  const [progression, setProgression] = useState<Progression>(() =>
    applyPreset(
      PRESETS.find((p) => p.name === INITIAL_PRESET)!,
      [],
    ),
  )
  const [bassStyle, setBassStyle] = useState<BassStyle>(INITIAL_FEEL.bassStyle as BassStyle)
  const [withBass, setWithBass] = useState(true)
  const [loop, setLoop] = useState(false)
  const [drumPattern, setDrumPattern] = useState(INITIAL_FEEL.drums)
  const [drumKit, setDrumKit] = useState('acoustic')
  const [drumEdits, setDrumEdits] = useState<Record<DrumVoice, Hit[]> | null>(null)
  const [withDrums, setWithDrums] = useState(true)
  const [bassRhythm, setBassRhythm] = useState(INITIAL_FEEL.bassRhythm)
  const [bassOptions, setBassOptions] = useState<BassOptions>({ jazz: false, fill: false })
  const [bassTuningId, setBassTuningId] = useState('standard')
  const bassTuning = BASS_TUNINGS[bassTuningId].notes
  const [bassBars, setBassBars] = useState<BassBar[]>([])
  const [chordSound, setChordSound] = useState('keys')
  const [chordRhythm, setChordRhythm] = useState(INITIAL_FEEL.comp)
  const [bassSound, setBassSound] = useState('finger')

  const scale = useMemo(() => scaleNotes(parseNote(key), getMode(mode)), [key, mode])
  const chords = useMemo(() => progression.slots.map((s) => buildChord(scale, s.degree, s.type)), [progression, scale])
  const [pianoChoice, setPianoChoice] = useState<Record<number, { symbol: string; index: number }>>({})
  const forcedPianoKey = chords
    .map((c, i) => (pianoChoice[i]?.symbol === c.symbol ? pianoChoice[i].index : ''))
    .join(',')
  const pianoVoicings = useMemo(
    () =>
      voicePiano(
        chords,
        forcedPianoKey.split(',').map((v) => (v === '' ? undefined : Number(v))),
      ),
    [chords, forcedPianoKey],
  )
  const pianoOptions = useMemo(() => chords.map(pianoVoicingOptions), [chords])
  const pianoLabels = chords.map(
    (_, i) => pianoOptions[i].find((o) => o.notes.join() === pianoVoicings[i]?.join())?.label ?? '',
  )
  const cyclePiano = (i: number, dir: 1 | -1) => {
    const options = pianoOptions[i]
    if (options.length < 2) return
    const at = Math.max(
      0,
      options.findIndex((o) => o.notes.join() === pianoVoicings[i]?.join()),
    )
    setPianoChoice((c) => ({
      ...c,
      [i]: { symbol: chords[i].symbol, index: (at + dir + options.length) % options.length },
    }))
  }
  const ranges = useMemo(() => pianoVoicings.map((v) => keyboardRange([v])), [pianoVoicings])
  const [tuningId, setTuningId] = useState('standard')
  const tuning = TUNINGS[tuningId].notes
  const [shapeChoice, setShapeChoice] = useState<Record<number, { symbol: string; index: number }>>({})
  const forcedShapes = chords.map((c, i) =>
    shapeChoice[i]?.symbol === `${tuningId}:${c.symbol}` ? shapeChoice[i].index : undefined,
  )
  const forcedKey = forcedShapes.join(',')
  const guitarShapes = useMemo(
    () =>
      voiceGuitar(
        chords,
        forcedKey.split(',').map((v) => (v === '' ? undefined : Number(v))),
        tuning,
      ),
    [chords, forcedKey, tuning],
  )
  const shapeCounts = useMemo(() => chords.map((c) => findShapes(c, tuning).length), [chords, tuning])
  const cycleShape = (i: number, dir: 1 | -1) => {
    const chord = chords[i]
    const all = findShapes(chord, tuning)
    if (all.length < 2) return
    const current = guitarShapes[i]
    const at = Math.max(
      0,
      all.findIndex((s) => current && s.frets.join() === current.frets.join()),
    )
    setShapeChoice((c) => ({
      ...c,
      [i]: { symbol: `${tuningId}:${chord.symbol}`, index: (at + dir + all.length) % all.length },
    }))
  }
  const drumRows = drumEdits ?? patternRows(DRUM_PATTERNS[drumPattern])
  const bass = useMemo(
    () =>
      bassLine(chords, bassStyle, scale, (i) => seededRng(bassBars[i]?.seed ?? i + 1), RHYTHMS[bassRhythm], {
        ...bassOptions,
        tuning: bassTuning,
      }),
    [chords, bassStyle, scale, bassBars, bassRhythm, bassOptions, bassTuning],
  )
  const bassBarOf = (seeds: number[], bar: number) =>
    JSON.stringify(
      bassLine(chords, bassStyle, scale, (i) => seededRng(seeds[i] ?? i + 1), RHYTHMS[bassRhythm], {
        ...bassOptions,
        tuning: bassTuning,
      })[bar],
    )
  const presets = useMemo(() => pickerPresets(length, mode, categoryOf(scale)), [length, mode, scale])
  const isRandom = progression.source === RANDOM
  const currentPreset = PRESETS.find((p) => p.name === progression.source)
  const orphan =
    currentPreset && !presets.suggested.includes(currentPreset) && !presets.other.includes(currentPreset)
      ? currentPreset
      : undefined
  const romans = (p: Preset) =>
    presetChords(p)
      .map((c) => buildChord(scale, c.degree, c.type).roman)
      .join(' ')

  const voicingFor = (i: number) => {
    const shape = guitarShapes[i]
    return view === 'guitar' && shape
      ? { midi: shapeMidi(shape), strum: true }
      : { midi: pianoVoicings[i], strum: false }
  }

  const { playing, barStart, play, stop } = usePlayback({
    chordRhythm,
    chords,
    bass,
    bpm,
    withBass,
    chordSound,
    bassSound,
    voicingFor,
    loop,
    drumRows,
    drumKit,
    withDrums,
  })

  const applyGroove = (presetName: string) => {
    const preset = PRESETS.find((x) => x.name === presetName)
    if (!linkGroove || !preset) return
    const feel = FEELS[feelOf(preset)]
    setBassStyle(feel.bassStyle as BassStyle)
    setBassOptions((o) => ({ ...o, styleRhythm: defaultStyleRhythm(feel.bassStyle as BassStyle) }))
    setBassRhythm(feel.bassRhythm)
    setDrumPattern(feel.drums)
    setChordRhythm(feel.comp)
    setDrumEdits(null)
  }

  const regenerate = (nextLength = length) => {
    stop()
    if (progression.source === RANDOM) {
      setProgression((p) => randomProgression(p.slots, nextLength, scale))
      return
    }
    const next = anotherPreset(mode, nextLength, scale, progression)
    setProgression(next)
    applyGroove(next.source)
  }

  const choose = (source: string) => {
    stop()
    setProgression((p) =>
      source === RANDOM
        ? randomProgression(p.slots, length, scale)
        : applyPreset(
            PRESETS.find((x) => x.name === source)!,
            p.slots,
          ),
    )
    if (source !== RANDOM) applyGroove(source)
  }

  const updateSlot = (i: number, change: (s: Slot) => Slot) =>
    setProgression((p) => ({ ...p, slots: p.slots.map((s, j) => (j === i ? change(s) : s)) }))

  const setType = (i: number, type: ChordType) =>
    setProgression((p) => ({
      ...p,
      modified: p.source !== RANDOM,
      slots: p.slots.map((s, j) => (j === i ? { ...s, type } : s)),
    }))

  const setDegree = (i: number, degree: number) =>
    setProgression((p) => ({
      ...p,
      modified: p.source !== RANDOM,
      slots: p.slots.map((s, j) => (j === i ? { ...s, degree } : s)),
    }))

  const swap = (from: number, to: number) => {
    if (from === to || to < 0 || to >= progression.slots.length) return
    setProgression((p) => {
      const slots = [...p.slots]
      ;[slots[from], slots[to]] = [slots[to], slots[from]]
      return { ...p, modified: p.source !== RANDOM, slots }
    })
  }

  const rerollSlot = (i: number) =>
    setProgression((p) => ({
      ...p,
      modified: p.source !== RANDOM,
      slots: p.slots.map((s, j) => (j === i ? rerolled(s, p.source === RANDOM, scale) : s)),
    }))

  const vary = () =>
    setProgression((p) => ({
      ...p,
      modified: p.source !== RANDOM,
      slots: p.slots.map((s) => rerolled(s, p.source === RANDOM, scale)),
    }))

  const presetItem = (p: Preset): PickerItem => ({ value: p.name, label: p.name, detail: romans(p) })
  const pickerGroups = [
    {
      items: [
        { value: RANDOM, label: 'Random', detail: 'Any chords from the scale' },
        ...(orphan ? [presetItem(orphan)] : []),
      ],
    },
    { label: `Presets for ${getMode(mode).name}`, items: presets.suggested.map(presetItem) },
    { label: 'Other presets', items: presets.other.map(presetItem) },
  ]

  return (
    <Container size="xl" py="xl">
      <Stack gap="lg">
        <Box>
          <Title order={1} className="app-title">
            Chord progression generator
          </Title>
          <Text c="dimmed">Pick a key and a mode, then build a progression for piano or guitar.</Text>
        </Box>

        <Toolbar
          root={key}
          onRoot={setKey}
          mode={mode}
          onMode={setMode}
          length={length}
          onLength={(n) => {
            setLength(n)
            regenerate(n)
          }}
          source={progression.source}
          isRandom={isRandom}
          currentPreset={currentPreset}
          pickerGroups={pickerGroups}
          onChoose={choose}
          linkGroove={linkGroove}
          onToggleLinkGroove={() => setLinkGroove((l) => !l)}
          view={view}
          onView={setView}
          onRegenerate={() => regenerate()}
          onVary={vary}
          playing={playing}
          onPlay={play}
          onStop={stop}
          loop={loop}
          onToggleLoop={() => setLoop((l) => !l)}
          bpm={bpm}
          onBpm={setBpm}
          chordSound={chordSound}
          onChordSound={setChordSound}
          chordRhythm={chordRhythm}
          onChordRhythm={setChordRhythm}
        />

        <ChordsSection
          root={key}
          mode={mode}
          scale={scale}
          progression={progression}
          chords={chords}
          view={view}
          playing={playing}
          chordRhythm={chordRhythm}
          tuningId={tuningId}
          onTuning={setTuningId}
          tuning={tuning}
          guitarShapes={guitarShapes}
          shapeCounts={shapeCounts}
          onShape={cycleShape}
          pianoVoicings={pianoVoicings}
          pianoLabels={pianoLabels}
          ranges={ranges}
          onPiano={cyclePiano}
          onPlayChord={(i) => {
            const { midi, strum } = voicingFor(i)
            playChord(midi, strum, 1.6, 0, chordSound)
          }}
          onToggleLock={(i) => updateSlot(i, (s) => ({ ...s, locked: !s.locked }))}
          onReroll={rerollSlot}
          onSetType={setType}
          onSetDegree={setDegree}
          onSwap={swap}
        />

        <DrumsSection
          pattern={drumPattern}
          onPattern={(id) => {
            setDrumPattern(id)
            setDrumEdits(null)
          }}
          kit={drumKit}
          onKit={setDrumKit}
          rows={drumRows}
          edited={drumEdits !== null}
          onToggle={(voice, step) =>
            setDrumEdits({
              ...drumRows,
              [voice]: drumRows[voice].map((h, k) => (k === step ? nextHit(h) : h)),
            })
          }
          onReset={() => setDrumEdits(null)}
          withDrums={withDrums}
          onWithDrums={setWithDrums}
          playing={playing}
          barStart={barStart}
          bpm={bpm}
        />

        <BassSection
          chords={chords}
          scale={scale}
          line={bass}
          style={bassStyle}
          onStyle={(st) => {
            setBassStyle(st)
            setBassOptions((o) => ({ ...o, styleRhythm: defaultStyleRhythm(st) }))
          }}
          withBass={withBass}
          sound={bassSound}
          onSound={setBassSound}
          sounds={Object.entries(BASS_SOUNDS).map(([value, i]) => ({ value, label: i.name }))}
          onWithBass={setWithBass}
          locks={chords.map((_, i) => bassBars[i]?.locked ?? false)}
          onRegenerate={() => setBassBars((bars) => reseed(bars, chords.length, (_, b) => !b.locked, bassBarOf))}
          rhythm={bassRhythm}
          tuning={bassTuningId}
          onTuning={setBassTuningId}
          options={bassOptions}
          onOptions={setBassOptions}
          onRhythm={setBassRhythm}
          onRegenerateBar={(bar) => setBassBars((bars) => reseed(bars, chords.length, (i) => i === bar, bassBarOf))}
          onToggleLock={(bar) =>
            setBassBars((bars) =>
              padBars(bars, chords.length).map((b, i) => (i === bar ? { ...b, locked: !b.locked } : b)),
            )
          }
          view={view}
          playing={playing}
        />

        <ImprovSection
          chords={chords}
          scale={scale}
          view={view}
          playing={playing}
          bpm={bpm}
          tuning={tuning}
          onStart={stop}
        />
      </Stack>
    </Container>
  )
}
