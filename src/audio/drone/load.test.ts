// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadDrone } from './load'

const node = { disconnect: vi.fn(), port: { postMessage: vi.fn() } }

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.drone
})

const fakeContext = (addModule: () => Promise<void>) =>
  ({ audioWorklet: { addModule: vi.fn(addModule) } }) as unknown as BaseAudioContext & {
    audioWorklet: { addModule: ReturnType<typeof vi.fn> }
  }

describe('loadDrone', () => {
  it('registers the processor once per context and reports ready', async () => {
    vi.stubGlobal(
      'AudioWorkletNode',
      vi.fn(function () {
        return node
      }),
    )
    const ctx = fakeContext(() => Promise.resolve())
    expect(await loadDrone(ctx)).toBe(true)
    expect(await loadDrone(ctx)).toBe(true)
    expect(ctx.audioWorklet.addModule).toHaveBeenCalledTimes(1)
    expect(ctx.audioWorklet.addModule.mock.calls[0][0]).toMatch(/processor\.ts/)
    expect(document.documentElement.dataset.drone).toBe('ready')
  })

  it('reports failed and retries on the next call when the module is rejected', async () => {
    const ctx = fakeContext(() => Promise.reject(new Error('blocked')))
    expect(await loadDrone(ctx)).toBe(false)
    expect(document.documentElement.dataset.drone).toBe('failed')
    await loadDrone(ctx)
    expect(ctx.audioWorklet.addModule).toHaveBeenCalledTimes(2)
  })

  it('fails when the processor did not register', async () => {
    vi.stubGlobal(
      'AudioWorkletNode',
      vi.fn(function () {
        throw new DOMException('no drone', 'InvalidStateError')
      }),
    )
    expect(await loadDrone(fakeContext(() => Promise.resolve()))).toBe(false)
  })

  it('fails without throwing when the context has no audioWorklet', async () => {
    expect(await loadDrone({} as BaseAudioContext)).toBe(false)
  })
})
