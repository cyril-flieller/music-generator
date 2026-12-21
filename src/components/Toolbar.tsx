import { Paper, Text } from '@mantine/core'
import {
  IconAdjustmentsAlt,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconArrowLeft,
  IconAdjustmentsHorizontal,
  IconDice5,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconRepeat,
  IconRestore,
  type Icon,
} from '@tabler/icons-react'
import { useRef } from 'react'
import { toneOfDegree } from '../display/tones'
import { MAX_BPM, MAX_NAME, MIN_BPM } from '../song/types'
import { DraftNumberInput } from './DraftInputs'
import { InlineName } from './InlineName'
import type { NowPlaying } from './nowPlaying'
import { NowPlayingLine } from './NowPlayingLine'
import { setPanelSlot, type Panel } from './panelSlot'
import { ResponsiveButton } from './ResponsiveButton'
import { ToolButton } from './ToolButton'

interface PlaybackProps {
  // The chord under the playhead while something plays or is paused, null when stopped.
  playing: number | null
  paused: boolean
  onPlay: () => void
  onPause: () => void
  onStop: () => void
  loop: boolean
  onToggleLoop: () => void
  bpm: number
  onBpm: (bpm: number) => void
  bpmLabel: string
  // Set while the tempo shown is the own tempo of a part: gives it back the tempo of the song.
  onResetBpm?: () => void
}

interface Overview {
  name: string
  tonality: string
  notes: string[]
}

interface SongBar {
  name: string
  onRename: (name: string) => void
}

interface BackLink {
  label: string
  onClick: () => void
}

interface HistoryControls {
  canUndo: boolean
  canRedo: boolean
  undoLabel: string | null
  redoLabel: string | null
  onUndo: () => void
  onRedo: () => void
}

interface Props {
  // The scene page has a way back to the song, the song page has the song name.
  page: 'scene' | 'song'
  song: SongBar
  back?: BackLink
  playback: PlaybackProps
  history: HistoryControls
  onRegenerate: () => void
  overview: Overview
  now: NowPlaying | null
  panel: Panel | null
  onPanel: (panel: Panel | null) => void
}

function BpmInput({
  bpm,
  onBpm,
  label,
  onReset,
}: {
  bpm: number
  onBpm: (bpm: number) => void
  label: string
  onReset?: () => void
}) {
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <DraftNumberInput
        ref={field}
        w={96}
        size="sm"
        aria-label={label}
        min={MIN_BPM}
        max={MAX_BPM}
        allowDecimal={false}
        allowNegative={false}
        inputMode="numeric"
        leftSection={
          <Text fz="xs" c="dimmed" fw={600}>
            BPM
          </Text>
        }
        leftSectionWidth={40}
        value={bpm}
        onCommit={onBpm}
      />
      {onReset && (
        <ToolButton
          label="Use song tempo"
          icon={IconRestore}
          onClick={() => {
            onReset()
            field.current?.focus()
          }}
        />
      )}
    </>
  )
}

function SongName({ name, onRename }: SongBar) {
  return (
    <InlineName
      label="Song name"
      renameLabel="Rename song"
      className="song-name"
      maxLength={MAX_NAME}
      value={name}
      onCommit={onRename}
    />
  )
}

function HistoryButton({
  verb,
  label,
  icon,
  enabled,
  onClick,
}: {
  verb: string
  label: string | null
  icon: Icon
  enabled: boolean
  onClick: () => void
}) {
  const text = enabled && label ? `${verb} ${label}` : verb
  return (
    <ToolButton
      label={text}
      tip={enabled ? text : `Nothing to ${verb.toLowerCase()}`}
      icon={icon}
      disabled={!enabled}
      onClick={onClick}
    />
  )
}

export function Toolbar({ page, song, back, playback, history, onRegenerate, overview, now, panel, onPanel }: Props) {
  const dice = 'Randomize everything: key, mode, chords and chord sound'
  const toggle = (next: Panel) => onPanel(panel === next ? null : next)
  return (
    <Paper withBorder radius="lg" shadow="sm" className="toolbar">
      <div className="transport">
        {page === 'scene' && back && (
          <ResponsiveButton
            label={`Back to song: ${back.label}`}
            text={<span className="back-label">{back.label}</span>}
            icon={IconArrowLeft}
            tone="layout"
            onClick={back.onClick}
          />
        )}
        <div className="transport-play">
          {playback.playing === null || playback.paused ? (
            <ToolButton
              label={page === 'song' ? 'Play song' : 'Play'}
              icon={IconPlayerPlayFilled}
              tone="transport"
              className="play-button"
              onClick={playback.onPlay}
            />
          ) : (
            <ToolButton
              label="Pause"
              icon={IconPlayerPauseFilled}
              tone="transport"
              className="play-button"
              onClick={playback.onPause}
            />
          )}
          <ToolButton
            label="Stop"
            icon={IconPlayerStopFilled}
            tone="transport"
            active
            className="stop-button"
            disabled={playback.playing === null}
            onClick={playback.onStop}
          />
        </div>
        <ToolButton
          label="Loop"
          tip={playback.loop ? 'Loop on' : 'Loop off'}
          icon={IconRepeat}
          pressed={playback.loop}
          onClick={playback.onToggleLoop}
        />
        {page === 'scene' && <ToolButton label={dice} icon={IconDice5} onClick={onRegenerate} />}
        <BpmInput bpm={playback.bpm} onBpm={playback.onBpm} label={playback.bpmLabel} onReset={playback.onResetBpm} />
        <div className="transport-now">
          {now ? (
            <NowPlayingLine now={now} />
          ) : page === 'song' ? (
            <SongName {...song} />
          ) : (
            <>
              <Text fz="sm" truncate className="transport-overview">
                <b>{overview.name}</b> in {overview.tonality}
              </Text>
              <div className="transport-scale">
                {overview.notes.map((n, i) => (
                  <span key={i} data-tone={toneOfDegree(i)} className="scale-note" title={`Degree ${i + 1}`}>
                    {n}
                    <sub>{i + 1}</sub>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="transport-tools">
          <HistoryButton
            verb="Undo"
            label={history.undoLabel}
            icon={IconArrowBackUp}
            enabled={history.canUndo}
            onClick={history.onUndo}
          />
          <HistoryButton
            verb="Redo"
            label={history.redoLabel}
            icon={IconArrowForwardUp}
            enabled={history.canRedo}
            onClick={history.onRedo}
          />
          <ResponsiveButton
            label="Mixer"
            icon={IconAdjustmentsAlt}
            active={panel === 'mixer'}
            expanded={panel === 'mixer'}
            onClick={() => toggle('mixer')}
          />
          <ResponsiveButton
            label="Settings"
            icon={IconAdjustmentsHorizontal}
            active={panel === 'settings'}
            expanded={panel === 'settings'}
            onClick={() => toggle('settings')}
          />
        </div>
      </div>
      <div className="toolbar-panel" ref={setPanelSlot} />
    </Paper>
  )
}
