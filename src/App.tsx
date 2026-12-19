import { Box, Container, Stack, Text, Title } from '@mantine/core'
import { CHANGE_PATTERNS, RHYTHM_PHRASES, chordLengths as chordLengthsFor } from './theory/comping'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { playChord, setTempo, stopAll } from './audio'
import { BassSection } from './components/BassSection'
import type { View } from './components/ChordCard'
import { ChordsSection } from './components/ChordsSection'
import { DrumsSection } from './components/DrumsSection'
import { ImprovSection } from './components/ImprovSection'
import type { PickerItem } from './components/ProgressionPicker'
import { Toolbar } from './components/Toolbar'
import { createSignal } from './hooks/useSignal'
import { usePlayback, type ImprovLayer, type ImprovNote, type MelodyTrack } from './hooks/usePlayback'
import type { MelodyNote } from './theory/melody'
import { MelodySection } from './components/MelodySection'
import { useVoicings } from './hooks/useVoicings'
import { BASS_TUNINGS, RHYTHMS, bassLine, defaultStyleRhythm, type BassOptions, type BassStyle } from './theory/bass'
import { buildChord, type ChordType } from './theory/chords'
import { DRUM_PATTERNS, nextHit, patternRows, type DrumVoice, type Hit } from './theory/drums'
import { parseNote } from './theory/notes'
import {
  FEELS,
  PRESETS,
  feelOf,
  pickerPresets,
  presetByName,
  presetChords,
  type Preset,
  type Slot,
} from './theory/presets'
import {
  RANDOM,
  anotherPreset,
  applyPreset,
  categoryOf,
  padBars,
  randomKeyAndMode,
  randomProgression,
  randomStart,
  reseed,
  rerolled,
  type BassBar,
  type Progression,
} from './theory/progression'
import { seededRng } from './theory/random'
import { getMode, scaleNotes } from './theory/scales'
import { TUNINGS, shapeMidi } from './voicing/guitar'

export default function App() {
  const [start] = useState(() => randomStart())
  const [key, setKey] = useState(start.key)
  const [mode, setMode] = useState(start.mode)
  const [length, setLength] = useState(4)
  const [view, setView] = useState<View>('both')
  const [showTabs, setShowTabs] = useState(true)
  const [showRhythm, setShowRhythm] = useState(true)
  const [bpm, setBpm] = useState(90)
  useEffect(() => setTempo(bpm), [bpm])
  const [loop, setLoop] = useState(true)
  const [linkGroove, setLinkGroove] = useState(true)
  const [progression, setProgression] = useState<Progression>(start.progression)

  const [chordSound, setChordSound] = useState('keys')
  const [chordRhythm, setChordRhythm] = useState(start.feel.comp)
  const [changes, setChanges] = useState('bar')
  const [phrase, setPhrase] = useState('same')
  const [rhythmOverrides, setRhythmOverrides] = useState<(string | null)[]>([])

  const [drumPattern, setDrumPattern] = useState(start.feel.drums)
  const [drumKit, setDrumKit] = useState('acoustic')
  const [drumEdits, setDrumEdits] = useState<Record<DrumVoice, Hit[]> | null>(null)
  const [withDrums, setWithDrums] = useState(true)

  const [bassStyle, setBassStyle] = useState<BassStyle>(start.feel.bassStyle)
  const [bassRhythm, setBassRhythm] = useState(start.feel.bassRhythm)
  const [bassOptions, setBassOptions] = useState<BassOptions>({
    jazz: false,
    fill: false,
    styleRhythm: defaultStyleRhythm(start.feel.bassStyle),
  })
  const [bassTuningId, setBassTuningId] = useState('standard')
  const [bassBars, setBassBars] = useState<BassBar[]>([])
  const [bassSound, setBassSound] = useState('finger')
  const [withBass, setWithBass] = useState(true)

  const scale = useMemo(() => scaleNotes(parseNote(key), getMode(mode)), [key, mode])
  const chords = useMemo(() => progression.slots.map((s) => buildChord(scale, s.degree, s.type)), [progression, scale])
  const [tuningId, setTuningId] = useState('standard')
  const tuning = TUNINGS[tuningId].notes
  const voicings = useVoicings(chords, tuningId)

  const drumRows = drumEdits ?? patternRows(DRUM_PATTERNS[drumPattern])

  const bassTuning = BASS_TUNINGS[bassTuningId].notes
  const bassWith = useCallback(
    (seedOf: (bar: number) => number) =>
      bassLine(chords, bassStyle, scale, (i) => seededRng(seedOf(i)), RHYTHMS[bassRhythm], {
        ...bassOptions,
        tuning: bassTuning,
      }),
    [chords, bassStyle, scale, bassRhythm, bassOptions, bassTuning],
  )
  const bass = useMemo(() => bassWith((i) => bassBars[i]?.seed ?? i + 1), [bassWith, bassBars])
  const bassBarOf = (seeds: number[], bar: number) => JSON.stringify(bassWith((i) => seeds[i] ?? i + 1)[bar])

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
    const shape = voicings.shapes[i]
    return view === 'guitar' && shape
      ? { midi: shapeMidi(shape), strum: true }
      : { midi: voicings.piano[i], strum: false }
  }

  const [mainOn, setMainOn] = useState(false)
  const [melodies, setMelodies] = useState<MelodyTrack[]>([])
  const nextMelodyId = useRef(1)
  const addMelody = (notes: MelodyNote[], sound: string) => {
    const id = nextMelodyId.current++
    setMelodies((m) => [
      ...m,
      { kind: 'pianoRoll', id, name: `Piano roll ${id}`, notes, sound, on: true, transpose: 0 },
    ])
  }
  const updateMelody = (track: MelodyTrack) => setMelodies((m) => m.map((t) => (t.id === track.id ? track : t)))
  const [improvOn, setImprovOn] = useState(false)
  const [improvNote] = useState(() => createSignal<ImprovNote | null>(null))
  const improvLayer = useRef<ImprovLayer | null>(null)

  const changePattern = CHANGE_PATTERNS[changes] ?? CHANGE_PATTERNS.bar
  const chordLengths = chordLengthsFor(chords.length, changePattern)
  const chordRhythms = chords.map(
    (_, i) =>
      rhythmOverrides[i] ?? (RHYTHM_PHRASES[phrase] ?? RHYTHM_PHRASES.same).rhythm(i, chords.length, chordRhythm),
  )
  const setChordRhythmAt = (i: number, rhythm: string | null) =>
    setRhythmOverrides((o) => {
      const next = [...o]
      next[i] = rhythm
      return next
    })

  const transport = usePlayback({
    chordRhythm,
    chordRhythms,
    changes,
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
    mainOn,
    improvOn,
    improvLayer,
    onImprovNote: improvNote.set,
    melodies,
    onMainEnd: () => setMainOn(false),
    onEnd: () => {
      setMainOn(false)
      setImprovOn(false)
    },
  })
  const { playing, barStart } = transport

  const play = () => {
    setMainOn(true)
    transport.resumeMain()
    if (!transport.running()) transport.play({ mainOn: true, improvOn })
  }

  const stop = () => {
    setMainOn(false)
    setImprovOn(false)
    transport.stop()
  }

  const stopMain = () => {
    if (!improvOn) return stop()
    setMainOn(false)
    stopAll(['chords', 'bass', 'drums'])
  }

  const toggleImprov = (on: boolean) => {
    setImprovOn(on)
    if (on && !transport.running()) transport.play({ mainOn: false, improvOn: true })
    if (!on) {
      if (!mainOn) return stop()
      stopAll(['melody'])
      improvNote.set(null)
    }
  }

  const changeBassStyle = (style: BassStyle) => {
    setBassStyle(style)
    setBassOptions((o) => ({ ...o, styleRhythm: defaultStyleRhythm(style) }))
  }

  const applyGroove = (presetName: string) => {
    if (!linkGroove) return
    const feel = FEELS[feelOf(presetByName(presetName))]
    changeBassStyle(feel.bassStyle)
    setBassRhythm(feel.bassRhythm)
    setDrumPattern(feel.drums)
    setChordRhythm(feel.comp)
    setDrumEdits(null)
  }

  const regenerate = (nextLength = length, rekey = true) => {
    if (isRandom) {
      setProgression((p) => randomProgression(p.slots, nextLength, scale))
      return
    }
    const target = rekey ? randomKeyAndMode() : { key, mode }
    const targetScale = rekey ? scaleNotes(parseNote(target.key), getMode(target.mode)) : scale
    const next = anotherPreset(target.mode, nextLength, targetScale, progression)
    setKey(target.key)
    setMode(target.mode)
    setProgression(next)
    applyGroove(next.source)
  }

  const choose = (source: string) => {
    if (source === RANDOM) {
      setProgression((p) => randomProgression(p.slots, length, scale))
      return
    }
    setProgression((p) => applyPreset(presetByName(source), p.slots))
    applyGroove(source)
  }

  const toggleLock = (i: number) =>
    setProgression((p) => ({ ...p, slots: p.slots.map((s, j) => (j === i ? { ...s, locked: !s.locked } : s)) }))

  const editSlots = (change: (slots: Slot[], random: boolean) => Slot[]) =>
    setProgression((p) => ({ ...p, modified: p.source !== RANDOM, slots: change(p.slots, p.source === RANDOM) }))

  const editSlot = (i: number, change: (slot: Slot, random: boolean) => Slot) =>
    editSlots((slots, random) => slots.map((s, j) => (j === i ? change(s, random) : s)))

  const setType = (i: number, type: ChordType) => editSlot(i, (s) => ({ ...s, type }))

  const setDegree = (i: number, degree: number) => editSlot(i, (s) => ({ ...s, degree }))

  const rerollSlot = (i: number) => editSlot(i, (s, random) => rerolled(s, random, scale))

  const vary = () => editSlots((slots, random) => slots.map((s) => rerolled(s, random, scale)))

  const swap = (from: number, to: number) => {
    if (from === to || to < 0 || to >= progression.slots.length) return
    editSlots((slots) => {
      const next = [...slots]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
    setRhythmOverrides((o) => {
      const next = [...o]
      ;[next[from], next[to]] = [next[to] ?? null, next[from] ?? null]
      return next
    })
  }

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
    <Container size="xl" py="xl" className="app">
      <Stack gap="lg">
        <Box>
          <Title order={1} className="app-title">
            Chord progression generator
          </Title>
          <Text c="dimmed" className="app-subtitle">
            Pick a key and a mode, then build a progression for piano or guitar.
          </Text>
        </Box>

        <Toolbar
          root={key}
          onRoot={setKey}
          mode={mode}
          onMode={setMode}
          length={length}
          onLength={(n) => {
            setLength(n)
            regenerate(n, false)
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
          showTabs={showTabs}
          onShowTabs={setShowTabs}
          showRhythm={showRhythm}
          onShowRhythm={setShowRhythm}
          onRegenerate={() => regenerate()}
          onVary={vary}
          playing={mainOn ? (playing ?? 0) : null}
          onPlay={play}
          onStop={stopMain}
          loop={loop}
          onToggleLoop={() => setLoop((l) => !l)}
          bpm={bpm}
          onBpm={setBpm}
          chordSound={chordSound}
          onChordSound={setChordSound}
          chordRhythm={chordRhythm}
          onChordRhythm={setChordRhythm}
          changes={changes}
          onChanges={setChanges}
          phrase={phrase}
          tracks={melodies}
          onPhrase={setPhrase}
        />

        <ChordsSection
          showTab={showTabs}
          position={transport.position}
          showRhythm={showRhythm}
          chordLengths={chordLengths}
          root={key}
          mode={mode}
          scale={scale}
          progression={progression}
          chords={chords}
          view={view}
          playing={playing}
          chordRhythm={chordRhythm}
          chordRhythms={chordRhythms}
          rhythmOverrides={rhythmOverrides}
          onChordRhythm={setChordRhythmAt}
          tuningId={tuningId}
          onTuning={setTuningId}
          tuning={tuning}
          guitarShapes={voicings.shapes}
          shapeCounts={voicings.shapeCounts}
          onShape={voicings.cycleShape}
          pianoVoicings={voicings.piano}
          pianoLabels={voicings.pianoLabels}
          ranges={voicings.pianoRanges}
          onPiano={voicings.cyclePiano}
          onPlayChord={(i) => {
            const { midi, strum } = voicingFor(i)
            playChord(midi, strum, 1.6, 0, chordSound)
          }}
          onToggleLock={toggleLock}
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
          showTab={showTabs}
          position={transport.position}
          showRhythm={showRhythm}
          chordLengths={chordLengths}
          chords={chords}
          scale={scale}
          line={bass}
          style={bassStyle}
          onStyle={changeBassStyle}
          withBass={withBass}
          sound={bassSound}
          onSound={setBassSound}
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
          lengths={chordLengths}
          onMelody={addMelody}
          mode={mode}
          chords={chords}
          scale={scale}
          view={view}
          playing={playing}
          tuning={tuning}
          active={improvOn}
          sounding={improvNote}
          layerRef={improvLayer}
          onToggle={toggleImprov}
        />

        <MelodySection
          position={transport.position}
          tracks={melodies}
          chords={chords}
          lengths={chordLengths}
          scale={scale}
          playing={mainOn ? playing : null}
          onChange={updateMelody}
          onRemove={(id) => setMelodies((m) => m.filter((t) => t.id !== id))}
        />
      </Stack>
    </Container>
  )
}
