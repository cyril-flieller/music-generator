// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEMOS } from '../demos'
import { useLibrary, type Library } from '../hooks/useLibrary'
import type { Persistence } from '../song/persistence'
import { renderUi } from '../test/dom'
import { SongLibrary } from './SongLibrary'

const libraryWith = (patch: Partial<Library> = {}): Library => ({
  entries: [
    { id: 'a', name: 'First', updatedAt: Date.UTC(2026, 11, 20, 10, 30) },
    { id: 'b', name: 'Second', updatedAt: Date.UTC(2026, 11, 19, 9, 0) },
  ],
  activeId: 'a',
  persistent: true,
  usage: { used: 3_200_000, quota: 2_000_000_000 },
  busy: false,
  message: null,
  dismissMessage: vi.fn(),
  open: vi.fn(),
  create: vi.fn(),
  openDemo: vi.fn(),
  duplicate: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  importFile: vi.fn(),
  exportAll: vi.fn(),
  ...patch,
})

const show = (patch: Partial<Library> = {}, activeName = 'First') => {
  const library = libraryWith(patch)
  const onExportSong = vi.fn()
  renderUi(<SongLibrary library={library} activeName={activeName} onExportSong={onExportSong} />)
  return { library, onExportSong, list: screen.getByRole('list', { name: 'Songs in this browser' }) }
}

describe('SongLibrary', () => {
  it('lists the songs and marks the open one', () => {
    const { list } = show()
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('First')).toBeDefined()
    expect(within(rows[0]).queryByRole('button', { name: 'Open First' })).toBeNull()
    expect(within(rows[0]).getByText('Open')).toBeDefined()
    expect(within(rows[1]).getByRole('button', { name: 'Open Second' })).toBeDefined()
  })

  it('shows the name the editor has for the open song', () => {
    const { list } = show({}, 'Typed just now')
    expect(within(list).getByText('Typed just now')).toBeDefined()
    expect(within(list).queryByText('First')).toBeNull()
  })

  it('says where the songs are stored and how much room they take', () => {
    show()
    expect(screen.getByText(/Stored in this browser.*3\.2 MB used of 2\.0 GB/)).toBeDefined()
  })

  it('warns that nothing survives the tab when the browser refuses storage', () => {
    show({ persistent: false, usage: null })
    expect(screen.getByText(/stay in memory.*Export them/)).toBeDefined()
  })

  it('opens a song', async () => {
    const { library } = show()
    await userEvent.click(screen.getByRole('button', { name: 'Open Second' }))
    expect(library.open).toHaveBeenCalledWith('b')
  })

  it('duplicates a song from its menu', async () => {
    const { library } = show()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Second' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate' }))
    expect(library.duplicate).toHaveBeenCalledWith('b')
  })

  it('asks before it deletes', async () => {
    const { library } = show()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Second' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    expect(library.remove).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(library.remove).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Actions for Second' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete song' }))
    expect(library.remove).toHaveBeenCalledWith('b')
  })

  it('renames a song', async () => {
    const { library } = show()
    await userEvent.click(screen.getByRole('button', { name: 'Rename Second' }))
    const field = screen.getByRole('textbox', { name: 'Song name' })
    await userEvent.clear(field)
    await userEvent.type(field, 'Renamed{Enter}')
    expect(library.rename).toHaveBeenCalledWith('b', 'Renamed')
  })

  it('creates a song, opens a demo, imports and exports', async () => {
    const { library, onExportSong } = show()
    await userEvent.click(screen.getByRole('button', { name: 'New song' }))
    expect(library.create).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByRole('button', { name: 'Load demo' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: DEMOS[0].name }))
    expect(library.openDemo).toHaveBeenCalledWith(DEMOS[0])

    const file = new File(['{}'], 'song.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText('Song file'), file)
    expect(library.importFile).toHaveBeenCalledWith(file)

    await userEvent.click(screen.getByRole('button', { name: 'Export song' }))
    expect(onExportSong).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Export all' }))
    expect(library.exportAll).toHaveBeenCalledOnce()
  })

  it('locks the actions while one is running', () => {
    show({ busy: true })
    expect(screen.getByRole('button', { name: 'New song' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Open Second' }).hasAttribute('disabled')).toBe(true)
  })

  it('shows an error and lets it go', async () => {
    const { library } = show({ message: { kind: 'error', text: 'The browser storage is full.' } })
    expect(screen.getByRole('alert').textContent).toContain('The browser storage is full.')
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(library.dismissMessage).toHaveBeenCalledOnce()
  })
})

// The list is read after a change, the editor name is not: for a moment they describe different songs.
describe('SongLibrary while the open song changes', () => {
  const Harness = ({ library, activeName }: { library: Persistence['library']; activeName: string }) => {
    const view = useLibrary({ library, revision: 0, ready: true, visible: true, stop: vi.fn() })
    return <SongLibrary library={view} activeName={activeName} onExportSong={() => {}} />
  }

  it('never shows the name of the new open song on the row of the song that was just removed', async () => {
    const library = {
      list: vi.fn().mockResolvedValue([
        { id: 'a', name: 'First', updatedAt: 2 },
        { id: 'b', name: 'Second', updatedAt: 1 },
      ]),
      activeId: vi.fn().mockReturnValue('b'),
      persistent: vi.fn().mockReturnValue(true),
    } as unknown as Persistence['library']
    const ui = (activeName: string) => (
      <MantineProvider env="test">
        <Harness library={library} activeName={activeName} />
      </MantineProvider>
    )
    const { rerender } = render(ui('Second'))
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))

    // The open song is removed: the library points at the other one and the editor shows it, the list is not read yet.
    vi.mocked(library.activeId).mockReturnValue('a')
    rerender(ui('First'))
    const names = screen.getAllByRole('listitem').map((row) => row.querySelector('.inline-name-text')?.textContent)
    expect(names).toEqual(['First', 'Second'])
  })
})
