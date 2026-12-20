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
        onPlay: noop,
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
          onPlay: () => {},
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
