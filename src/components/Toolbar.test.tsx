// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { Toolbar } from './Toolbar'

const setup = (name = 'Untitled song') => {
  const onRename = vi.fn()
  const noop = () => {}
  renderUi(
    <Toolbar
      page="song"
      song={{ name, onRename }}
      playback={{
        playing: null,
        paused: false,
        onPlay: noop,
        onPause: noop,
        onStop: noop,
        loop: false,
        onToggleLoop: noop,
        bpm: 90,
        onBpm: noop,
        bpmLabel: 'Default tempo in BPM',
      }}
      history={{ canUndo: false, canRedo: false, undoLabel: null, redoLabel: null, onUndo: noop, onRedo: noop }}
      onRegenerate={noop}
      overview={{ name: 'C', tonality: 'major', notes: [] }}
      now={null}
      panel={null}
      onPanel={noop}
    />,
  )
  return { onRename, pencil: () => screen.getByRole('button', { name: 'Rename song' }) }
}

describe('the song name in the top bar', () => {
  it('is plain text with a pencil, and no field or frame', () => {
    const { pencil } = setup()
    expect(screen.getByText('Untitled song').closest('.song-name')).toBeTruthy()
    expect(screen.queryByLabelText('Song name')).toBeNull()
    expect(pencil()).toBeTruthy()
  })

  it('edits through the pencil, commits on Enter and gives the focus back to the pencil', async () => {
    const { onRename, pencil } = setup()
    await userEvent.click(pencil())
    expect(document.activeElement).toBe(screen.getByLabelText('Song name'))
    await userEvent.keyboard('Demo{Enter}')
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Demo')
    await waitFor(() => expect(document.activeElement).toBe(pencil()))
  })

  it('drops the edit on Escape, and commits on blur', async () => {
    const { onRename, pencil } = setup()
    await userEvent.click(pencil())
    await userEvent.keyboard('Nope{Escape}')
    expect(onRename).not.toHaveBeenCalled()
    await userEvent.click(pencil())
    await userEvent.keyboard('Demo')
    await userEvent.tab()
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Demo')
  })
})

describe('the tempo in the top bar', () => {
  const tempo = (onResetBpm?: () => void) =>
    renderUi(
      <Toolbar
        page="scene"
        song={{ name: 'S', onRename: () => {} }}
        playback={{
          playing: null,
          paused: false,
          onPlay: () => {},
          onPause: () => {},
          onStop: () => {},
          loop: false,
          onToggleLoop: () => {},
          bpm: 115,
          onBpm: () => {},
          bpmLabel: 'Part tempo in BPM',
          onResetBpm,
        }}
        history={{
          canUndo: false,
          canRedo: false,
          undoLabel: null,
          redoLabel: null,
          onUndo: () => {},
          onRedo: () => {},
        }}
        onRegenerate={() => {}}
        overview={{ name: 'C', tonality: 'major', notes: [] }}
        now={null}
        panel={null}
        onPanel={() => {}}
      />,
    )

  it('shows the given tempo under the given label, without a reset when the tempo is not the own one of a part', () => {
    tempo()
    expect(screen.getByLabelText<HTMLInputElement>('Part tempo in BPM').value).toBe('115')
    expect(screen.queryByRole('button', { name: 'Use song tempo' })).toBeNull()
  })

  it('resets to the song tempo and keeps the focus in the field', async () => {
    const onReset = vi.fn()
    tempo(onReset)
    await userEvent.click(screen.getByRole('button', { name: 'Use song tempo' }))
    expect(onReset).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(screen.getByLabelText('Part tempo in BPM'))
  })
})

describe('the transport buttons', () => {
  const transport = (state: { playing: number | null; paused: boolean }, page: 'scene' | 'song' = 'scene') => {
    const handlers = { onPlay: vi.fn(), onPause: vi.fn(), onStop: vi.fn() }
    renderUi(
      <Toolbar
        page={page}
        song={{ name: 'S', onRename: () => {} }}
        playback={{
          ...state,
          ...handlers,
          loop: false,
          onToggleLoop: () => {},
          bpm: 90,
          onBpm: () => {},
          bpmLabel: 'Tempo in BPM',
        }}
        history={{
          canUndo: false,
          canRedo: false,
          undoLabel: null,
          redoLabel: null,
          onUndo: () => {},
          onRedo: () => {},
        }}
        onRegenerate={() => {}}
        overview={{ name: 'C', tonality: 'major', notes: [] }}
        now={null}
        panel={null}
        onPanel={() => {}}
      />,
    )
    const names = (label: string) => screen.queryAllByRole('button', { name: label })
    return { ...handlers, names, press: (label: string) => userEvent.click(names(label)[0]) }
  }

  it('offers Play with a disabled Stop while stopped', async () => {
    const { names, press, onPlay, onStop } = transport({ playing: null, paused: false })
    expect(names('Pause')).toHaveLength(0)
    expect(names('Stop').every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
    await press('Play')
    expect(onPlay).toHaveBeenCalledOnce()
    await press('Stop')
    expect(onStop).not.toHaveBeenCalled()
  })

  it('swaps Play for Pause and enables Stop while playing', async () => {
    const { names, press, onPause, onStop } = transport({ playing: 0, paused: false })
    expect(names('Play')).toHaveLength(0)
    expect(names('Stop').every((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
    await press('Pause')
    expect(onPause).toHaveBeenCalledOnce()
    await press('Stop')
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('shows Play again while paused, which resumes, and keeps Stop enabled', async () => {
    const { names, press, onPlay, onPause, onStop } = transport({ playing: 2, paused: true })
    expect(names('Pause')).toHaveLength(0)
    expect(names('Stop').every((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
    await press('Play')
    expect(onPlay).toHaveBeenCalledOnce()
    expect(onPause).not.toHaveBeenCalled()
    await press('Stop')
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('names the play button after the song on the song page', () => {
    const { names } = transport({ playing: null, paused: false }, 'song')
    expect(names('Play song').length).toBeGreaterThan(0)
  })
})
