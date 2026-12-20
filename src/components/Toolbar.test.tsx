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
      playback={{ playing: null, onPlay: noop, onStop: noop, loop: false, onToggleLoop: noop, bpm: 90, onBpm: noop }}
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
