import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CROSSFADE, RING, createSpace, type Measured } from './fxNodes'

const log: string[] = []

const param = (name: string) => ({
  value: 0,
  cancelScheduledValues: vi.fn(),
  setValueAtTime: vi.fn((v: number, t: number) => log.push(`${name} set ${v} at ${t}`)),
  linearRampToValueAtTime: vi.fn((v: number, t: number) => log.push(`${name} ramp ${v} at ${t}`)),
})

interface FakeNode {
  kind: string
  id: number
  gain: ReturnType<typeof param>
  edges: FakeNode[]
  connect: (to: FakeNode) => FakeNode
  disconnect: ReturnType<typeof vi.fn>
  buffer: unknown
}

let nodes: FakeNode[]

const node = (kind: string): FakeNode => {
  const id = nodes.length
  let buffer: unknown = null
  const self: FakeNode = {
    kind,
    id,
    gain: param(`${kind}${id}`),
    edges: [],
    connect: (to) => {
      self.edges.push(to)
      log.push(`${kind}${id} connect ${to.kind}${to.id}`)
      return to
    },
    disconnect: vi.fn(),
    get buffer() {
      return buffer
    },
    set buffer(value: unknown) {
      buffer = value
      log.push(`${kind}${id} buffer`)
    },
  }
  nodes.push(self)
  return self
}

const ctx = {
  currentTime: 5,
  sampleRate: 8000,
  createGain: () => node('gain'),
  createConvolver: () => node('convolver'),
  createBuffer: (_: number, length: number) => ({ length, getChannelData: () => new Float32Array(length) }),
} as unknown as AudioContext

const out = () => node('out') as unknown as AudioNode
const measured = (trim = 0.8): Measured => ({ buffer: { id: 'measured' } as unknown as AudioBuffer, trim })
const convolvers = () => nodes.filter((n) => n.kind === 'convolver')

beforeEach(() => {
  nodes = []
  log.length = 0
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('a space with a measured impulse', () => {
  it('starts on the procedural impulse', () => {
    const space = createSpace(ctx, 'hall', out())
    expect(space.source()).toBe('procedural')
    expect(convolvers()).toHaveLength(1)
    expect(convolvers()[0].buffer).not.toBeNull()
  })

  it('starts on the measured impulse, at its trim, when it is already there', () => {
    const there = measured(0.6)
    const space = createSpace(ctx, 'hall', out(), there)
    expect(space.source()).toBe('measured')
    expect(convolvers()).toHaveLength(1)
    expect(convolvers()[0].buffer).toBe(there.buffer)
    const gain = nodes.find((n) => n.kind === 'gain' && n.edges.includes(convolvers()[0]))
    expect(gain?.gain.value).toBe(0.6)
  })

  it('takes the measured impulse on a second convolver that hears nothing until it is full', () => {
    const space = createSpace(ctx, 'hall', out())
    const first = convolvers()[0]
    const firstGain = nodes.find((n) => n.edges.includes(first)) as FakeNode
    log.length = 0
    const next = measured(0.8)
    space.use(next)
    const second = convolvers()[1]
    const secondGain = nodes.find((n) => n.edges.includes(second)) as FakeNode
    expect(second.buffer).toBe(next.buffer)
    expect(secondGain.gain.value).toBe(0)
    expect(log.indexOf(`convolver${second.id} buffer`)).toBeLessThan(
      log.findIndex((l) => l.endsWith(`connect convolver${second.id}`)),
    )
    expect(secondGain.gain.setValueAtTime).toHaveBeenCalledWith(0, 5)
    expect(secondGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.8, 5 + CROSSFADE)
    expect(firstGain.gain.cancelScheduledValues).toHaveBeenCalledWith(5)
    expect(firstGain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 5 + CROSSFADE)
    expect(space.source()).toBe('measured')
  })

  it('feeds both convolvers from the input while they trade places, and keeps the old one wired for its tail', () => {
    const target = out()
    const space = createSpace(ctx, 'hall', target)
    space.use(measured())
    const [first, second] = convolvers()
    expect(first.edges).toEqual([target])
    expect(second.edges).toEqual([target])
    expect(first.disconnect).not.toHaveBeenCalled()
    vi.advanceTimersByTime(CROSSFADE * 1000 + 10)
    expect(first.disconnect).not.toHaveBeenCalled()
    vi.advanceTimersByTime(RING * 1000)
    expect(first.disconnect).toHaveBeenCalled()
    expect(second.disconnect).not.toHaveBeenCalled()
  })

  it('does not bring a second measured impulse in', () => {
    const space = createSpace(ctx, 'hall', out())
    space.use(measured())
    const count = nodes.length
    space.use(measured(0.5))
    expect(nodes).toHaveLength(count)
  })

  it('does not swap when it started on the measured impulse', () => {
    const space = createSpace(ctx, 'hall', out(), measured())
    const count = nodes.length
    space.use(measured(0.5))
    expect(nodes).toHaveLength(count)
  })
})

describe('a space with no measured impulse', () => {
  it('stays procedural and wires its convolver straight to the output', () => {
    const target = out()
    const space = createSpace(ctx, 'room', target)
    space.use(measured())
    expect(space.source()).toBe('procedural')
    expect(convolvers()).toHaveLength(1)
    expect(convolvers()[0].edges).toEqual([target])
  })

  it('ignores a measured impulse handed to a plate', () => {
    const space = createSpace(ctx, 'plate', out(), measured())
    expect(space.source()).toBe('procedural')
    expect(convolvers()[0].buffer).not.toEqual(measured().buffer)
  })
})
