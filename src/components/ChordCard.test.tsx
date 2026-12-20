// @vitest-environment jsdom
import { within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { buildChord, type ChordType, type Alteration, type Alter, type Quality, type Seventh } from '../theory/chords'
import { ChordCard } from './ChordCard'

const scale = scaleOf('C', 'major-0')
const minor = scaleOf('A', 'major-5')
const noop = () => {}

function card({
  locked = false,
  onSetDegree = noop,
  onSetType = noop,
  onSetQuality = noop,
  onSetAlter = noop,
  onSetSeventh = noop,
  selected = false,
  onSelect = noop,
  onPlay = noop,
  outside = false,
  chord: given,
  dynamic,
  tie,
  last,
  onTie = noop,
}: {
  locked?: boolean
  onSetDegree?: (d: number) => void
  onSetType?: (t: ChordType) => void
  onSetQuality?: (q: Quality | null) => void
  onSetAlter?: (a: Alter | null) => void
  onSetSeventh?: (x: Seventh) => void
  selected?: boolean
  onSelect?: () => void
  onPlay?: () => void
  // D major in A minor, instead of G in C major.
  outside?: boolean
  // Any chord of C major, with the slot it was built from.
  chord?: { degree: number; type: ChordType } & Alteration
  dynamic?: number
  tie?: boolean
  last?: boolean
  onTie?: (tie: boolean) => void
} = {}) {
  const onToggleLock = vi.fn()
  const view = renderUi(
    <ChordCard
      index={1}
      chord={
        given
          ? buildChord(scale, given.degree, given.type, given)
          : outside
            ? buildChord(minor, 3, 'triad', { quality: 'major' })
            : buildChord(scale, 4, 'triad')
      }
      slot={{
        ...(given
          ? { ...given, locked }
          : outside
            ? { degree: 3, type: 'triad' as const, locked, quality: 'major' as const }
            : { degree: 4, type: 'triad' as const, locked }),
        ...(dynamic !== undefined ? { dynamic } : {}),
        ...(tie ? { tie } : {}),
      }}
      scale={outside && !given ? minor : scale}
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
      onSetAlter={onSetAlter}
      onSetSeventh={onSetSeventh}
      onSetDegree={onSetDegree}
      rhythm={null}
      onRhythm={noop}
      onDynamic={noop}
      onTie={onTie}
      last={last}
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
    const { getByRole } = card({ onSetDegree, onSetType })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const buttons = (name: string) => [...within(getByRole('group', { name })).getAllByRole('button')]
    const roots = buttons('Chord root')
    const types = buttons('Chord type')
    const active = [...roots, ...types].filter((b) => b.hasAttribute('data-active'))
    expect(active.map((b) => b.textContent)).toEqual(['G', 'maj'])
    expect(roots.map((b) => b.textContent)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(roots[4].getAttribute('aria-label')).toBe('G')
    expect(types.find((b) => b.textContent === 'sus4')!.getAttribute('aria-label')).toBe('Gsus4')
    await userEvent.click(roots[0])
    expect(onSetDegree).toHaveBeenCalledWith(0)
    await userEvent.click(types.find((b) => b.textContent === 'sus4')!)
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
    await userEvent.click(within(getByRole('group', { name: 'Chord root' })).getAllByRole('button')[0])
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

  it('offers the types built on the chosen triad', async () => {
    const { getByRole } = card({ outside: true })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const types = getByRole('group', { name: 'Chord type' })
    expect(
      within(types)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['D', 'Dsus2', 'Dsus4', 'D6', 'Dadd9', 'D7', 'D7sus4', 'D9'])
  })
})

describe('ChordCard quality', () => {
  const open = async (opts: Parameters<typeof card>[0] = {}) => {
    const view = card(opts)
    await userEvent.click(view.getByRole('button', { name: 'Chord options' }))
    return view
  }

  it('offers the key, major, minor, dim and aug, with the key one pressed for a diatonic chord', async () => {
    const { getByRole } = await open()
    const group = getByRole('group', { name: 'Chord quality' })
    expect([...group.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['From the key', 'true'],
      ['Major', 'false'],
      ['Minor', 'false'],
      ['Dim', 'false'],
      ['Aug', 'false'],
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

describe('ChordCard root shift and seventh', () => {
  const open = async (opts: Parameters<typeof card>[0] = {}) => {
    const view = card(opts)
    await userEvent.click(view.getByRole('button', { name: 'Chord options' }))
    return view
  }
  const flatSeventh = { degree: 6, type: '7', alter: -1 } as const

  it('offers a flat, a natural and a sharp root, the natural one pressed for a chord of the key', async () => {
    const { getByRole } = await open()
    const group = getByRole('group', { name: 'Chord root shift' })
    expect(
      [...group.querySelectorAll('button')].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Flat root', 'false'],
      ['Natural root', 'true'],
      ['Sharp root', 'false'],
    ])
  })

  it('reports the shift picked, and null for the natural root', async () => {
    const onSetAlter = vi.fn()
    const { getByRole } = await open({ chord: flatSeventh, onSetAlter })
    expect(getByRole('button', { name: 'Flat root' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(getByRole('button', { name: 'Sharp root' }))
    await userEvent.click(getByRole('button', { name: 'Natural root' }))
    expect(onSetAlter.mock.calls).toEqual([[1], [null]])
  })

  it('shows the chord with its root moved on the card', async () => {
    const { container } = await open({ chord: { degree: 6, type: 'triad', alter: -1 } })
    expect(container.querySelector('.chord-name .box-title')?.textContent).toBe('B♭')
    expect(container.querySelector('.chord-name .roman')?.textContent).toBe('♭VII')
  })

  it('lets a chord with a moved root be built on a quality, but not on the key', async () => {
    const { getByRole } = await open({ chord: { degree: 6, type: 'triad', alter: -1 } })
    expect((getByRole('button', { name: 'From the key' }) as HTMLButtonElement).disabled).toBe(true)
    expect(getByRole('button', { name: 'Major' }).getAttribute('aria-pressed')).toBe('true')
    expect((getByRole('button', { name: 'Dim' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('offers a seventh on a 7 chord outside the key and reports the one picked', async () => {
    const onSetSeventh = vi.fn()
    const { getByRole } = await open({ chord: flatSeventh, onSetSeventh })
    const group = getByRole('group', { name: 'Chord seventh' })
    expect([...group.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['♭7', 'true'],
      ['maj7', 'false'],
    ])
    await userEvent.click(getByRole('button', { name: 'Major seventh' }))
    expect(onSetSeventh).toHaveBeenCalledWith('major')
  })

  it('offers the diminished seventh on a diminished chord', async () => {
    const { getByRole } = await open({ chord: { degree: 6, type: '7', quality: 'dim' } })
    const group = getByRole('group', { name: 'Chord seventh' })
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['♭7', '°7'])
  })

  it('has no seventh row for a triad, a chord of the key or a suspended seventh', async () => {
    for (const chord of [
      { degree: 6, type: 'triad', alter: -1 },
      { degree: 4, type: '7' },
      { degree: 4, type: '7sus4', quality: 'major' },
    ] as const) {
      const { queryByRole, unmount } = await open({ chord })
      expect(queryByRole('group', { name: 'Chord seventh' }), JSON.stringify(chord)).toBeNull()
      unmount()
    }
  })
})

describe('ChordCard dynamic and tie', () => {
  it('draws no level bar and no tie on a chord without them, and names the chord alone', () => {
    const { root } = card()
    expect(root().querySelector('.card-level')).toBeNull()
    expect(root().querySelector('.card-tie')).toBeNull()
    expect(root().getAttribute('aria-label')).toBe('G')
  })

  it('draws a level bar as long as the dynamic and names its nearest marking', () => {
    const { root } = card({ dynamic: 0.45 })
    const bar = root().querySelector<HTMLElement>('.card-level')!
    expect(bar.style.getPropertyValue('--level')).toBe('0.45')
    expect(bar.getAttribute('title')).toBe('Dynamic p')
    expect(root().getAttribute('aria-label')).toBe('G, dynamic p')
  })

  it('names the nearest marking of a level between two of them', () => {
    expect(card({ dynamic: 0.64 }).root().getAttribute('aria-label')).toBe('G, dynamic mp')
    expect(card({ dynamic: 0.05 }).root().getAttribute('aria-label')).toBe('G, dynamic pp')
  })

  it('draws a tie on the edge of a tied chord and says it in its name', () => {
    const { root } = card({ tie: true, dynamic: 0.85 })
    expect(root().querySelector('.card-tie')).not.toBeNull()
    expect(root().getAttribute('aria-label')).toBe('G, dynamic f, tied to the next chord')
  })

  it('draws no tie on the last chord, even when it is marked as tied', () => {
    const { root } = card({ tie: true, last: true })
    expect(root().querySelector('.card-tie')).toBeNull()
    expect(root().getAttribute('aria-label')).toBe('G')
  })

  it('ties from the options with a switch', async () => {
    const onTie = vi.fn()
    const { getByRole } = card({ onTie })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    const tie = getByRole('switch', { name: 'Tie to next chord' }) as HTMLInputElement
    expect(tie.checked).toBe(false)
    await userEvent.click(tie)
    expect(onTie).toHaveBeenLastCalledWith(true)
  })

  it('disables the tie of the last chord', async () => {
    const { getByRole } = card({ last: true })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    expect((getByRole('switch', { name: 'Tie to next chord' }) as HTMLInputElement).disabled).toBe(true)
  })

  it('shows a tied chord with its switch on', async () => {
    const { getByRole } = card({ tie: true })
    await userEvent.click(getByRole('button', { name: 'Chord options' }))
    expect((getByRole('switch', { name: 'Tie to next chord' }) as HTMLInputElement).checked).toBe(true)
  })
})
