// @vitest-environment jsdom
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { buildChord, type ChordType, type Quality } from '../theory/chords'
import { ChordCard } from './ChordCard'

const scale = scaleOf('C', 'major-0')
const minor = scaleOf('A', 'major-5')
const noop = () => {}

function card({
  locked = false,
  onSetDegree = noop,
  onSetType = noop,
  onSetQuality = noop,
  selected = false,
  onSelect = noop,
  onPlay = noop,
  outside = false,
}: {
  locked?: boolean
  onSetDegree?: (d: number) => void
  onSetType?: (t: ChordType) => void
  onSetQuality?: (q: Quality | null) => void
  selected?: boolean
  onSelect?: () => void
  onPlay?: () => void
  // D major in A minor, instead of G in C major.
  outside?: boolean
} = {}) {
  const onToggleLock = vi.fn()
  const view = renderUi(
    <ChordCard
      index={1}
      chord={outside ? buildChord(minor, 3, 'triad', 'major') : buildChord(scale, 4, 'triad')}
      slot={outside ? { degree: 3, type: 'triad', locked, quality: 'major' } : { degree: 4, type: 'triad', locked }}
      scale={outside ? minor : scale}
      view="both"
      pianoNotes={[60, 64, 67]}
      range={[48, 84]}
      shape={null}
      shapeCount={1}
      pianoLabel=""
      onPiano={noop}
      onShape={noop}
      active={selected}
      selected={selected}
      onSelect={onSelect}
      dragOver={false}
      rerollHint=""
      onPlay={onPlay}
      onToggleLock={onToggleLock}
      onReroll={noop}
      onSetType={onSetType}
      onSetQuality={onSetQuality}
      onSetDegree={onSetDegree}
      rhythm={null}
      onRhythm={noop}
      drag={{ onDragStart: noop, onDragOver: noop, onDragLeave: noop, onDrop: noop, onDragEnd: noop, onKeyDown: noop }}
    />,
  )
  return { ...view, onToggleLock, root: () => view.container.querySelector('.chord-card') as HTMLElement }
}

describe('ChordCard options', () => {
  it('puts the whole card on the options surface while they are open', async () => {
    const { root, getByRole } = card()
    expect(root().classList.contains('options')).toBe(false)
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    expect(root().classList.contains('options')).toBe(true)
    expect(root().querySelector('.card-options')).not.toBeNull()
    expect(root().querySelector('.card-body')).toBeNull()
  })

  it('shows the lock and the reroll as icon buttons named for what they do', async () => {
    const { getByRole, onToggleLock } = card({ locked: true })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const lock = getByRole('button', { name: 'Unlock chord' })
    expect(lock.textContent).toBe('')
    await userEvent.click(lock)
    expect(onToggleLock).toHaveBeenCalledOnce()
    expect(getByRole('button', { name: 'Reroll chord' }).hasAttribute('disabled')).toBe(true)
    expect(getByRole('button', { name: 'Reroll chord' }).textContent).toBe('')
  })

  it('has no move buttons, no voicing steppers and no shape steppers in the options', async () => {
    const { root, getByRole } = card()
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const names = [...root().querySelectorAll('.card-options button')].map((b) => b.textContent)
    expect(names.join(' ')).not.toMatch(/Move/)
    expect(
      root().querySelector('.card-options [aria-label*="voicing"], .card-options [aria-label*="shape"]'),
    ).toBeNull()
  })

  it('sets the root and the type with one button each', async () => {
    const onSetDegree = vi.fn()
    const onSetType = vi.fn()
    const { root, getByRole } = card({ onSetDegree, onSetType })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const picks = [...root().querySelectorAll<HTMLButtonElement>('.opt-pick')]
    const active = picks.filter((b) => b.hasAttribute('data-active'))
    expect(active.map((b) => b.textContent)).toEqual(['G', 'maj'])
    expect(picks.slice(0, 7).map((b) => b.textContent)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(picks[4].getAttribute('aria-label')).toBe('G')
    expect(picks.find((b) => b.textContent === 'sus4')!.getAttribute('aria-label')).toBe('Gsus4')
    await userEvent.click(picks[0])
    expect(onSetDegree).toHaveBeenCalledWith(0)
    await userEvent.click(picks.find((b) => b.textContent === 'sus4')!)
    expect(onSetType).toHaveBeenCalledWith('sus4')
  })

  it('closes on Escape and gives the focus back to the settings button', async () => {
    const { root, getByRole } = card()
    const trigger = getByRole('button', { name: 'Chord options' })
    await userEvent.click(trigger)
    expect(document.activeElement).toBe(root().querySelector('.card-options button'))
    await userEvent.keyboard('{Escape}')
    expect(root().classList.contains('options')).toBe(false)
    expect(document.activeElement).toBe(getByRole('button', { name: 'Chord options' }))
  })
})

describe('ChordCard selection', () => {
  it('selects the chord and plays it on a click of its name', async () => {
    const onSelect = vi.fn()
    const onPlay = vi.fn()
    const { getByRole } = card({ onSelect, onPlay })
    await userEvent.click(getByRole('button', { pressed: false }))
    expect(onPlay).toHaveBeenCalledOnce()
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('selects the chord on a click of the card itself, such as its diagram', async () => {
    const onSelect = vi.fn()
    const { root } = card({ onSelect })
    await userEvent.click(root().querySelector('svg.piano')!)
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('does not select it from its own buttons or from the options', async () => {
    const onSelect = vi.fn()
    const { getByRole, root } = card({ onSelect, locked: true })
    await userEvent.click(getByRole('button', { name: 'Unlock' }))
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    await userEvent.click(root().querySelector('.card-options')!)
    await userEvent.click(root().querySelector<HTMLButtonElement>('.opt-pick')!)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('wears the active state of the shared tone box, as a chord that plays does, and says so on the name', () => {
    const { root, getByRole } = card({ selected: true })
    expect(root().classList.contains('active')).toBe(true)
    expect(getByRole('button', { pressed: true })).toBeTruthy()
  })
})

describe('ChordCard outside the mode', () => {
  it('shows the major chord and its numeral', () => {
    const { container } = card({ outside: true })
    expect(container.querySelector('.chord-card')?.textContent).toContain('D')
    expect(container.querySelector('.roman')?.textContent).toBe('IV')
  })

  it('offers no other type than the triad', async () => {
    const { getByRole, container } = card({ outside: true })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const [, types] = container.querySelectorAll('.opt-picks')
    expect([...types.children].map((b) => b.getAttribute('aria-label'))).toEqual(['D'])
  })
})

describe('ChordCard quality', () => {
  const open = async (opts: Parameters<typeof card>[0] = {}) => {
    const view = card(opts)
    await userEvent.click(view.getByRole('button', { name: 'Chord options' }))
    return view
  }

  it('offers the key, major and minor, with the key one pressed for a diatonic chord', async () => {
    const { getByRole } = await open()
    const group = getByRole('group', { name: 'Chord quality' })
    expect([...group.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['From the key', 'true'],
      ['Major', 'false'],
      ['Minor', 'false'],
    ])
  })

  it('presses the quality of a chord outside the mode', async () => {
    const { getByRole } = await open({ outside: true })
    expect(getByRole('button', { name: 'Major' }).getAttribute('aria-pressed')).toBe('true')
    expect(getByRole('button', { name: 'From the key' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('reports the quality picked, and null for the key', async () => {
    const onSetQuality = vi.fn()
    const { getByRole } = await open({ outside: true, onSetQuality })
    await userEvent.click(getByRole('button', { name: 'Minor' }))
    await userEvent.click(getByRole('button', { name: 'From the key' }))
    expect(onSetQuality.mock.calls).toEqual([['minor'], [null]])
  })
})
