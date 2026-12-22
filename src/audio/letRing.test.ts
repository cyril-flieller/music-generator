import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeContext, type FakeContext } from '../test/audioFake'

const shared = vi.hoisted(() => ({ fake: null as unknown as FakeContext, master: null as unknown }))

vi.mock('./graph', () => ({
  context: () => ({ ctx: shared.fake.ctx, master: shared.master }),
}))

import { MELODY_SOUNDS } from './instruments'
import { note, stopAll } from './voice'

beforeEach(() => {
  stopAll()
  shared.fake = fakeContext(48000)
  shared.master = shared.fake.ctx.createGain()
  shared.fake.nodes.length = 0
})

const envelope = () => shared.fake.nodes.find((n) => n.kind === 'gain')!

describe('a note of the banjo', () => {
  const banjo = MELODY_SOUNDS.banjo

  it('lets go of the string at the end of the note, over the time it rings out, not before', () => {
    note(62, 1, 0.3, 0.4, banjo, 'melody', 1)
    const targets = envelope().gain.calls.filter(([m]) => m === 'target')
    const release = targets[targets.length - 1]
    expect(release[1]).toBe(0)
    expect(release[2]).toBeCloseTo(1.3, 10)
    expect(release[3]).toBeCloseTo(banjo.string!.letRing! / 3, 10)
  })

  it('stops the source after the string has rung out', () => {
    note(62, 1, 0.3, 0.4, banjo, 'melody', 1)
    const source = shared.fake.of('bufferSource')[0]
    expect(source.stopped[0]).toBeGreaterThan(1.3 + banjo.string!.letRing!)
  })

  it('damps the same pitch when it is played again', () => {
    note(62, 0, 0.3, 0.4, banjo, 'melody', 1)
    const first = envelope()
    note(62, 0.5, 0.3, 0.4, banjo, 'melody', 1)
    const damped = first.gain.calls.filter(([m, v, t]) => m === 'target' && v === 0 && t === 0.5)
    expect(damped).toHaveLength(1)
  })

  it('keeps no more voices ringing than the budget', () => {
    const budget = banjo.string!.voices!
    const count = budget + 4
    const gains = Array.from({ length: count }, (_, i) => {
      shared.fake.nodes.length = 0
      note(50 + i, 100 + i * 0.1, 5, 0.4, banjo, 'melody', 1)
      return envelope()
    })
    const last = 100 + (count - 1) * 0.1
    const damped = gains.filter((g) =>
      g.gain.calls.some(([m, v, t]) => m === 'target' && v === 0 && Number(t) <= last + 1e-9),
    )
    expect(count - damped.length).toBe(budget)
  })
})
