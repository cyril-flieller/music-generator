import { Alert, Box, Button, Container, Stack, Text, Title } from '@mantine/core'
import { useCallback, useMemo, useState } from 'react'
import type { Bus } from './audio'
import { pulseBeats } from './theory/time'
import { MixerPanel } from './components/mixer/MixerPanel'
import { AddModule, ModuleSwitcher } from './components/ModuleNav'
import { ModuleLayoutContext, listModules, trackIdOf, trackKey, type ModuleKey } from './components/moduleLayout'
import { nowPlaying } from './components/nowPlaying'
import { PageGuard } from './components/PageGuard'
import type { Panel } from './components/panelSlot'
import { SceneContext, type View } from './components/sceneContext'
import { SceneModules } from './components/SceneModules'
import { SettingsPanel } from './components/SettingsPanel'
import { SceneBar } from './components/song/SceneBar'
import { SongView } from './components/song/SongView'
import { Toolbar } from './components/Toolbar'
import { useFocusLayout } from './hooks/useFocusLayout'
import { useHistoryShortcuts } from './hooks/useHistoryShortcuts'
import { useLibrary } from './hooks/useLibrary'
import { useMelodyTracks } from './hooks/useMelodyTracks'
import { usePersistence } from './hooks/usePersistence'
import { usePhone } from './hooks/usePhone'
import { useProgression } from './hooks/useProgression'
import { useChordSelection } from './hooks/useChordSelection'
import { useScenePlayback } from './hooks/useScenePlayback'
import { useSongEditor } from './hooks/useSongEditor'
import { useSongPages, type Page } from './hooks/useSongPages'
import { useUndoNotice } from './hooks/useUndoNotice'
import type { MelodyNote } from './theory/melody'
import { displayKey, noteName } from './theory/notes'
import { sourceLabel } from './theory/progression'
import { getMode } from './theory/scales'
import type { Action } from './song/actions'
import { resolveScene } from './song/resolve'
import { defaultMelody } from './song/scene'
import type { ModuleId } from './song/types'
import { exportSong } from './util/exportSong'

export default function App() {
  const editor = useSongEditor()
  const { song, draft, derived, dispatch } = editor
  const { bpm } = song
  const { tempo } = editor
  const [linkGroove, setLinkGroove] = useState(true)
  const prog = useProgression(editor, linkGroove)
  const { root, mode, scale, chords, progression } = prog
  const melody = useMelodyTracks(editor)
  const [selected, select] = useChordSelection(chords.length)
  const [view, setView] = useState<View>('both')
  const [showTabs, setShowTabs] = useState(true)
  const [showRhythm, setShowRhythm] = useState(true)
  const compact = usePhone()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [mixerPick, setMixerPick] = useState<{ bus: Bus | null; slot: number | null; inspect: boolean }>({
    bus: null,
    slot: null,
    inspect: false,
  })
  const closeMixer = useCallback(() => {
    setPanel((p) => (p === 'mixer' ? null : p))
    setMixerPick((m) => ({ ...m, inspect: false }))
  }, [])

  const [page, setPage] = useState<Page>('scene')
  // A song that comes in with parts, from the store or from a file, opens on the song page.
  const loadDispatch = useCallback(
    (action: Action) => {
      dispatch(action)
      if (action.type === 'workspace/load' && action.song.parts.length > 0) setPage('song')
    },
    [dispatch],
  )
  const persistence = usePersistence(editor.state, loadDispatch)
  useHistoryShortcuts(editor.undo, editor.redo)
  useUndoNotice(editor)

  const resolved = useMemo(() => resolveScene(draft, tempo, derived), [draft, tempo, derived])
  const startAt = selected === null ? 0 : (derived.timeline.starts[selected] ?? 0)
  const playback = useScenePlayback({ resolved, song, tempo, page, startAt })
  const { audio, transport, loop, mainOn, songOn } = playback
  const { playing, paused, segment, position } = transport
  const playingPart = songOn ? (segment?.partId ?? null) : null
  const { lengths: chordLengths, spans: chordSpans, bar } = derived.timeline
  const { meter } = draft
  const pulse = pulseBeats(meter)

  const now = useMemo(
    () =>
      nowPlaying({
        playing,
        songOn,
        mainOn,
        loop,
        segment,
        parts: song.parts,
        segments: playback.liveSegments,
        chords,
        timeline: derived.timeline,
        position,
      }),
    [playing, songOn, mainOn, loop, segment, song.parts, playback.liveSegments, chords, derived.timeline, position],
  )

  const { present, titles } = listModules(draft, melody.tracks)
  const removeFromScene = (key: ModuleKey) => {
    const track = trackIdOf(key)
    if (track !== null) return melody.remove(track)
    if (key === 'melody') playback.releaseImprov()
    editor.removeModule(key as ModuleId)
  }
  const { focus, setFocus, open, layout, layoutRef } = useFocusLayout(present, removeFromScene)
  // A new track opens right away, so the notes that were just made are in sight.
  const addTrack = (notes: MelodyNote[], sound: string) => {
    open(trackKey(song.nextTrackId))
    melody.add(notes, sound)
  }

  const pages = useSongPages({
    editor,
    setPage,
    stop: playback.stop,
    leaveFocus: () => setFocus(null),
  })
  const library = useLibrary({
    library: persistence.library,
    revision: persistence.revision,
    ready: persistence.ready,
    visible: panel === 'settings',
    stop: playback.stop,
  })
  const linkedName = song.parts.find((p) => p.id === editor.partId)?.name ?? null

  const scene = useMemo(
    () => ({
      chords,
      scale,
      chordLengths,
      chordSpans,
      meter,
      bar,
      pulse,
      derived,
      view,
      showTab: showTabs,
      showRhythm,
      playing,
      mainPlaying: mainOn ? playing : null,
      paused,
      position,
      selected,
      active: playing ?? selected,
      onSelect: select,
    }),
    [
      chords,
      scale,
      chordLengths,
      chordSpans,
      meter,
      bar,
      pulse,
      derived,
      view,
      showTabs,
      showRhythm,
      playing,
      mainOn,
      paused,
      position,
      selected,
      select,
    ],
  )

  return (
    <Container
      size="xl"
      py="xl"
      className="app"
      aria-busy={!persistence.ready}
      style={persistence.ready ? undefined : { visibility: 'hidden' }}
    >
      <Stack gap="lg">
        <Box>
          <Title order={1} className="app-title">
            Chord progression generator
          </Title>
          <Text c="dimmed" className="app-subtitle">
            Pick a key and a mode, then build a progression for piano or guitar.
          </Text>
        </Box>

        {audio.blocked && (
          <Alert variant="light" color="yellow" title="Audio is blocked by the browser">
            <Button size="compact-sm" onClick={() => void audio.ensure()}>
              Tap to enable audio
            </Button>
          </Alert>
        )}

        {persistence.error && (
          <Alert
            variant="light"
            color="red"
            title="Song data problem"
            withCloseButton
            closeButtonLabel="Dismiss"
            onClose={persistence.dismissError}
          >
            {persistence.error}
          </Alert>
        )}

        <Toolbar
          page={page}
          song={{ name: song.name, onRename: editor.renameSong }}
          back={{ label: song.name, onClick: pages.back }}
          playback={{
            playing: songOn || mainOn ? (playing ?? 0) : null,
            paused,
            onPlay: playback.play,
            onPause: playback.pause,
            onStop: playback.stop,
            loop,
            onToggleLoop: playback.toggleLoop,
            bpm: page === 'song' ? bpm : tempo,
            onBpm: page === 'song' ? (next) => dispatch({ type: 'song/bpm', bpm: next }) : editor.setTempo,
            bpmLabel: page === 'song' ? 'Default tempo in BPM' : editor.partId ? 'Part tempo in BPM' : 'Tempo in BPM',
            onResetBpm: page === 'scene' && editor.ownTempo !== null ? editor.resetTempo : undefined,
          }}
          history={{
            canUndo: editor.canUndo,
            canRedo: editor.canRedo,
            undoLabel: editor.lastLabel,
            redoLabel: editor.redoLabel,
            onUndo: editor.undo,
            onRedo: editor.redo,
          }}
          onRegenerate={prog.regenerate}
          overview={{
            name: prog.isRandom ? `${sourceLabel(progression.source)} progression` : progression.source,
            tonality: `${displayKey(root)} ${getMode(mode).name}`,
            notes: scale.map(noteName),
          }}
          now={now}
          panel={panel}
          onPanel={setPanel}
        />

        <SettingsPanel
          page={page}
          compact={compact}
          panel={panel}
          tonality={{
            meter,
            onMeter: (next) => dispatch({ type: 'scene/meter', meter: next }),
            root,
            onRoot: prog.setRoot,
            mode,
            onMode: prog.setMode,
            onNewKey: prog.newKey,
          }}
          display={{
            view,
            onView: setView,
            showTabs,
            onShowTabs: setShowTabs,
            showRhythm,
            onShowRhythm: setShowRhythm,
          }}
          songs={{
            library,
            activeName: song.name,
            onExportSong: () => exportSong(persistence.exportSong()),
          }}
        />

        <MixerPanel
          open={panel === 'mixer'}
          compact={compact}
          page={page}
          modules={editor.modules}
          tracks={melody.tracks}
          song={song}
          playingPartId={playingPart}
          selected={mixerPick.bus}
          inspecting={mixerPick.inspect}
          slot={mixerPick.slot}
          onSelect={(bus, slot) => setMixerPick((m) => ({ ...m, bus, slot }))}
          onInspect={(inspect) => setMixerPick((m) => ({ ...m, inspect }))}
          onClose={closeMixer}
          transport={{ playing: songOn || mainOn, onPlay: playback.play, onStop: playback.stop }}
        />

        {page === 'song' ? (
          <SongView
            parts={editor.parts}
            bpm={bpm}
            songOn={songOn}
            paused={paused}
            loop={loop}
            playingId={playingPart}
            playingRep={segment?.rep ?? 0}
            songPosition={transport.songPosition}
            scratch={editor.partId === null}
            onOpenScene={() => pages.go('scene')}
            onStop={playback.stop}
            onPlayPart={(id) => void playback.playSong(id, true)}
            onPlayFrom={(id) => void playback.playSong(id)}
            onEdit={pages.editPart}
            onDuplicate={editor.duplicatePart}
            onDelete={editor.removePart}
            onNew={pages.newPart}
            onRename={editor.renamePart}
            onRepeat={editor.setRepeat}
            onBpm={editor.setPartBpm}
            onMove={editor.movePart}
          />
        ) : (
          <>
            <SceneBar
              partName={linkedName}
              dirty={editor.dirty}
              partCount={editor.parts.length}
              onSaveAsPart={editor.saveAsPart}
              onSaveAsNew={editor.saveAsNewPart}
              onUpdate={editor.updatePart}
              onRevert={editor.revertPart}
              extra={
                !focus && (
                  <AddModule
                    present={present}
                    onAdd={(module) => {
                      editor.addModule(module)
                      open(module)
                    }}
                    onAddTrack={() => addTrack([], defaultMelody().sound)}
                  />
                )
              }
            />
            {focus && compact && <ModuleSwitcher keys={present} titles={titles} focus={focus} onFocus={setFocus} />}

            <ModuleLayoutContext.Provider value={layout}>
              <SceneContext.Provider value={scene}>
                <div ref={layoutRef} className="module-layout">
                  <SceneModules
                    editor={editor}
                    prog={prog}
                    melody={melody}
                    playback={playback}
                    chordRhythms={resolved.chordRhythms}
                    linkGroove={{ on: linkGroove, onToggle: () => setLinkGroove((l) => !l) }}
                    onAddTrack={addTrack}
                  />
                </div>
              </SceneContext.Provider>
            </ModuleLayoutContext.Provider>
          </>
        )}

        <PageGuard editor={editor} pages={pages} partName={linkedName} />
      </Stack>
    </Container>
  )
}
