import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditorState } from '../song/reducer'
import { usePersistence } from './usePersistence'

const fake = vi.hoisted(() => ({
  deps: null as null | { report: (source: string, message: string | null) => void },
  created: 0,
  start: vi.fn(),
  stopStart: vi.fn(),
  load: vi.fn(),
  schedule: vi.fn(),
  syncMix: vi.fn(),
  exportSong: vi.fn(),
  importSong: vi.fn(),
}))

vi.mock('../song/persistence', () => ({
  createPersistence: (deps: { report: (source: string, message: string | null) => void }) => {
    fake.deps = deps
    fake.created++
    return {
      start: () => {
        fake.start()
        return fake.stopStart
      },
      load: fake.load,
      schedule: fake.schedule,
      syncMix: fake.syncMix,
      exportSong: fake.exportSong,
      importSong: fake.importSong,
    }
  },
}))

// Minimal hooks runtime so the real hook can run without a DOM or a renderer.
const rt = vi.hoisted(() => ({
  slots: [] as Record<string, unknown>[],
  cursor: 0,
  effects: [] as (() => void)[],
  rerender: () => {},
}))

vi.mock('react', () => {
  const slot = () => (rt.slots[rt.cursor++] ??= {})
  return {
    useRef: <T>(initial: T) => {
      const s = slot()
      return (s.ref ??= { current: initial }) as { current: T }
    },
    useState: <T>(initial: T) => {
      const s = slot()
      if (!('value' in s)) s.value = initial
      return [
        s.value as T,
        (next: T | ((prev: T) => T)) => {
          s.value = typeof next === 'function' ? (next as (prev: T) => T)(s.value as T) : next
        },
      ] as const
    },
    useMemo: <T>(fn: () => T, deps: unknown[]) => {
      const s = slot()
      const prev = s.deps as unknown[] | undefined
      if (prev && deps.every((d, i) => Object.is(d, prev[i]))) return s.value as T
      s.deps = deps
      return (s.value = fn()) as T
    },
    useCallback: <T>(fn: T) => fn,
    useEffect: (fn: () => void | (() => void), deps?: unknown[]) => {
      const s = slot()
      const prev = s.deps as unknown[] | undefined
      if (s.ran && deps && prev && deps.every((d, i) => Object.is(d, prev[i]))) return
      s.ran = true
      s.deps = deps
      rt.effects.push(() => {
        if (typeof s.cleanup === 'function') s.cleanup()
        s.cleanup = fn()
      })
    },
  }
})

const dispatch = vi.fn()
const mix = { master: 1 }
const stateOf = (n: number, m: unknown = mix) => ({ n, song: { mix: m } }) as unknown as EditorState

const session = (() => {
  let value!: ReturnType<typeof usePersistence>
  const Probe = (state: EditorState) => {
    value = usePersistence(state, dispatch)
  }
  return {
    render: (state: EditorState) => {
      rt.cursor = 0
      rt.effects = []
      Probe(state)
      rt.effects.forEach((run) => run())
    },
    get latest() {
      return value
    },
  }
})()

const { render } = session

beforeEach(() => {
  rt.slots = []
  fake.created = 0
  Object.values(fake).forEach((v) => typeof v === 'function' && 'mockClear' in v && v.mockClear())
})

describe('usePersistence', () => {
  it('starts, loads once and schedules a save on mount', () => {
    render(stateOf(1))
    expect(fake.start).toHaveBeenCalledTimes(1)
    expect(fake.load).toHaveBeenCalledTimes(1)
    expect(fake.schedule).toHaveBeenCalledTimes(1)
  })

  it('never loads twice, even when the effects run again', () => {
    render(stateOf(1))
    rt.slots.forEach((s) => delete s.ran)
    render(stateOf(1))
    expect(fake.load).toHaveBeenCalledTimes(1)
  })

  it('schedules a save on every state change and not on a re-render with the same state', () => {
    const state = stateOf(1)
    render(state)
    render(state)
    expect(fake.schedule).toHaveBeenCalledTimes(1)
    render(stateOf(2))
    expect(fake.schedule).toHaveBeenCalledTimes(2)
  })

  it('pushes a changed song mix to the controller, not an unchanged one', () => {
    render(stateOf(1))
    render(stateOf(2))
    expect(fake.syncMix).toHaveBeenCalledTimes(1)
    const next = { master: 0.5 }
    render(stateOf(3, next))
    expect(fake.syncMix).toHaveBeenCalledTimes(2)
    expect(fake.syncMix).toHaveBeenLastCalledWith(next)
  })

  it('keeps one controller across renders', () => {
    render(stateOf(1))
    render(stateOf(2))
    expect(fake.created).toBe(1)
  })

  it('exposes the error reported by the controller and clears it on dismiss', () => {
    render(stateOf(1))
    expect(session.latest.error).toBeNull()
    fake.deps!.report('load', 'The saved song is corrupted and was ignored.')
    render(stateOf(1))
    expect(session.latest.error).toBe('The saved song is corrupted and was ignored.')
    session.latest.dismissError()
    render(stateOf(1))
    expect(session.latest.error).toBeNull()
  })

  it('clears an error only when the same source reports success', () => {
    render(stateOf(1))
    fake.deps!.report('save', 'quota')
    render(stateOf(1))
    fake.deps!.report('load', null)
    render(stateOf(1))
    expect(session.latest.error).toBe('quota')
    fake.deps!.report('save', null)
    render(stateOf(1))
    expect(session.latest.error).toBeNull()
  })

  it('hands export and import through', () => {
    render(stateOf(1))
    expect(session.latest.exportSong).toBe(fake.exportSong)
    expect(session.latest.importSong).toBe(fake.importSong)
  })
})
