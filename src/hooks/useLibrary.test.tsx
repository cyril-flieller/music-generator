// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMOS } from '../demos'
import type { Persistence } from '../song/persistence'
import { songWith } from '../song/fixtures'
import { exportSong } from '../util/exportSong'
import { useLibrary } from './useLibrary'

vi.mock('../util/exportSong', () => ({ exportSong: vi.fn() }))

const ok = { ok: true as const, value: undefined }

const fakeLibrary = () => ({
  list: vi.fn().mockResolvedValue([{ id: 'a', name: 'A', updatedAt: 1 }]),
  activeId: vi.fn().mockReturnValue('a'),
  persistent: vi.fn().mockReturnValue(true),
  open: vi.fn().mockResolvedValue(ok),
  create: vi.fn().mockResolvedValue(ok),
  addSong: vi.fn().mockResolvedValue(ok),
  addFile: vi.fn().mockResolvedValue({ ok: true, value: { added: 2, skipped: [] } }),
  duplicate: vi.fn().mockResolvedValue(ok),
  rename: vi.fn().mockResolvedValue(ok),
  remove: vi.fn().mockResolvedValue(ok),
  exportAll: vi.fn().mockResolvedValue({
    ok: true,
    value: { file: { blob: new Blob(['{}']), filename: 'all.json' }, skipped: 0 },
  }),
})

function setup(overrides: { visible?: boolean; ready?: boolean } = {}) {
  const library = fakeLibrary()
  const stop = vi.fn()
  const hook = renderHook(
    (props: { revision: number; visible: boolean }) =>
      useLibrary({
        library: library as unknown as Persistence['library'],
        revision: props.revision,
        ready: overrides.ready ?? true,
        visible: props.visible,
        stop,
      }),
    { initialProps: { revision: 0, visible: overrides.visible ?? true } },
  )
  return { library, stop, ...hook }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('navigator', { storage: { estimate: async () => ({ usage: 10, quota: 100 }) } })
})

describe('useLibrary', () => {
  it('reads the list and the space used while the library is on screen', async () => {
    const { result } = setup()
    await waitFor(() => expect(result.current.entries).toHaveLength(1))
    expect(result.current.activeId).toBe('a')
    expect(result.current.persistent).toBe(true)
    expect(result.current.usage).toEqual({ used: 10, quota: 100 })
  })

  it('does not read anything while hidden or before the load, and reads again when the library changes', async () => {
    const hidden = setup({ visible: false })
    const waiting = setup({ ready: false })
    await Promise.resolve()
    expect(hidden.library.list).not.toHaveBeenCalled()
    expect(waiting.library.list).not.toHaveBeenCalled()

    const shown = setup()
    await waitFor(() => expect(shown.library.list).toHaveBeenCalledTimes(1))
    shown.rerender({ revision: 1, visible: true })
    await waitFor(() => expect(shown.library.list).toHaveBeenCalledTimes(2))
  })

  it('has no space figure when the browser cannot estimate it', async () => {
    vi.stubGlobal('navigator', {})
    const { result } = setup()
    await waitFor(() => expect(result.current.entries).toHaveLength(1))
    expect(result.current.usage).toBeNull()
  })

  it('stops the playback before it changes the open song, and only then', async () => {
    const { result, library, stop } = setup()
    await act(() => result.current.open('b'))
    expect(library.open).toHaveBeenCalledWith('b')
    expect(stop).toHaveBeenCalledTimes(1)
    await act(() => result.current.duplicate('a'))
    await act(() => result.current.rename('a', 'X'))
    expect(stop).toHaveBeenCalledTimes(1)
    await act(() => result.current.remove('b'))
    expect(stop).toHaveBeenCalledTimes(1)
    await act(() => result.current.remove('a'))
    expect(stop).toHaveBeenCalledTimes(2)
  })

  it('shows what failed', async () => {
    const { result, library } = setup()
    library.open.mockResolvedValue({ ok: false, error: 'The browser storage is full.' })
    await act(() => result.current.open('b'))
    expect(result.current.message).toEqual({ kind: 'error', text: 'The browser storage is full.' })
    library.open.mockResolvedValue(ok)
    await act(() => result.current.open('b'))
    expect(result.current.message).toBeNull()
  })

  it('locks the actions while one runs', async () => {
    const { result, library } = setup()
    let finish!: () => void
    library.create.mockReturnValue(new Promise((resolve) => (finish = () => resolve(ok))))
    let pending!: Promise<unknown>
    act(() => {
      pending = result.current.create()
    })
    expect(result.current.busy).toBe(true)
    await act(async () => {
      finish()
      await pending
    })
    expect(result.current.busy).toBe(false)
  })

  it('opens a demo as a copy with its own name', async () => {
    const { result, library } = setup()
    await act(() => result.current.openDemo(DEMOS[0]))
    const [song] = library.addSong.mock.calls[0]
    expect(song.name).toBe(`${DEMOS[0].name} (copy)`)
    expect(song.parts.length).toBeGreaterThan(0)
  })

  it('says how many songs an import added and what it skipped', async () => {
    const { result, library } = setup()
    const file = new File([JSON.stringify(songWith([[]]))], 'a.json')
    await act(() => result.current.importFile(file))
    expect(result.current.message).toEqual({ kind: 'info', text: 'Added 2 songs to the library.' })
    library.addFile.mockResolvedValue({ ok: true, value: { added: 1, skipped: ['Song 2: bad.'] } })
    await act(() => result.current.importFile(file))
    expect(result.current.message).toEqual({
      kind: 'info',
      text: 'Added 1 song to the library. Skipped 1: Song 2: bad.',
    })
  })

  it('hands the file of an export to the browser', async () => {
    const { result } = setup()
    await act(() => result.current.exportAll())
    expect(exportSong).toHaveBeenCalledWith(expect.objectContaining({ filename: 'all.json' }))
  })

  it('warns when songs were left out of an export', async () => {
    const { result, library } = setup()
    library.exportAll.mockResolvedValue({
      ok: true,
      value: { file: { blob: new Blob(['{}']), filename: 'all.json' }, skipped: 2 },
    })
    await act(() => result.current.exportAll())
    expect(result.current.message).toEqual({
      kind: 'error',
      text: expect.stringContaining('2 songs could not be read'),
    })
  })

  it('reports a list that cannot be read', async () => {
    const library = fakeLibrary()
    library.list.mockRejectedValue(new Error('closed'))
    const { result } = renderHook(() =>
      useLibrary({
        library: library as unknown as Persistence['library'],
        revision: 0,
        ready: true,
        visible: true,
        stop: vi.fn(),
      }),
    )
    await waitFor(() => expect(result.current.message?.text).toContain('closed'))
  })
})
