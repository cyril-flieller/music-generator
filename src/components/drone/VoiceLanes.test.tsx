// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { droneVoicing } from '../../theory/drone/voicing'
import { diatonicChords, scaleOf } from '../../test/helpers'
import { renderUi } from '../../test/dom'
import { VoiceLanes } from './VoiceLanes'

const scale = scaleOf('A', 'major-5')
// i, VI, III, v: the chords of the mockup, one bar each.
const chords = [0, 5, 2, 4].map((d) => diatonicChords('A', 'major-5', '7')[d])
const lengths = [4, 4, 4, 4]

function show(follow: 'key' | 'shared' | 'root', noteColors: 'chord' | 'key' = 'chord', playing: number | null = null) {
  const onToggle = vi.fn()
  const voicings = droneVoicing(follow, scale, chords)
  renderUi(
    <VoiceLanes
      voicings={voicings}
      chords={chords}
      scale={scale}
      lengths={lengths}
      noteColors={noteColors}
      voices={[true, true, false, true]}
      playing={playing}
      onToggle={onToggle}
    />,
  )
  return { onToggle, voicings }
}

const lane = (voice: number) => screen.getByRole('list', { name: `Voice ${voice} notes` })

describe('VoiceLanes', () => {
  it('shows one row per voice, numbered, with voice 1 on top', () => {
    show('key')
    const rows = screen.getAllByRole('list').filter((l) => /^Voice \d notes$/.test(l.getAttribute('aria-label') ?? ''))
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Voice 1 notes',
      'Voice 2 notes',
      'Voice 3 notes',
      'Voice 4 notes',
    ])
  })

  it('draws a note held under every chord as one block', () => {
    show('key')
    for (const voice of [1, 2, 3, 4]) expect(within(lane(voice)).getAllByRole('listitem')).toHaveLength(1)
  })

  it('splits a voice where its note changes', () => {
    const { voicings } = show('root')
    const changes = voicings.filter((v, i) => i > 0 && v[0] !== voicings[i - 1][0]).length
    expect(within(lane(1)).getAllByRole('listitem')).toHaveLength(1 + changes)
  })

  it('colors a held note by the chord under it without splitting it', () => {
    show('key', 'chord')
    const [hold] = within(lane(2)).getAllByRole('listitem')
    const tones = [...hold.querySelectorAll('[data-tone]')].map((s) => s.getAttribute('data-tone'))
    expect(tones.length).toBeGreaterThan(1)
    expect(within(lane(2)).getAllByRole('listitem')).toHaveLength(1)
  })

  it('keeps one color for a held note when notes are colored by key', () => {
    show('key', 'key')
    for (const voice of [1, 2, 3, 4]) {
      const [hold] = within(lane(voice)).getAllByRole('listitem')
      expect(hold.querySelectorAll('[data-tone]')).toHaveLength(1)
    }
  })

  it('names a held note with its octave and says it is held', () => {
    show('key')
    const hold = within(lane(1)).getByRole('listitem')
    expect(hold.getAttribute('aria-label')).toMatch(/^[A-G][♯♭]?\d, held$/)
  })

  it('has a switch per voice that reports the voice and dims an off one', () => {
    const { onToggle } = show('key')
    expect((screen.getByRole('switch', { name: 'Voice 3' }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('switch', { name: 'Voice 1' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('switch', { name: 'Voice 2' }))
    expect(onToggle).toHaveBeenCalledWith(1)
    expect(lane(3).hasAttribute('data-off')).toBe(true)
    expect(lane(1).hasAttribute('data-off')).toBe(false)
  })

  it('marks the chord that plays on the chip and on the strip', () => {
    const { container } = renderUi(
      <VoiceLanes
        voicings={droneVoicing('key', scale, chords)}
        chords={chords}
        scale={scale}
        lengths={lengths}
        noteColors="chord"
        voices={[true, true, true, true]}
        playing={2}
        onToggle={() => {}}
      />,
    )
    const chips = [...container.querySelectorAll('.drone-lane-chord')]
    expect(chips.map((c) => c.classList.contains('active'))).toEqual([false, false, true, false])
    // Every voice lights the tint under the playing chord, and only that one.
    const lit = [...container.querySelectorAll('.drone-tint[data-active]')]
    expect(lit).toHaveLength(4)
    for (const tint of lit) expect(tint.closest('.drone-hold')).not.toBeNull()
  })

  it('lights nothing while nothing plays', () => {
    const { container } = renderUi(
      <VoiceLanes
        voicings={droneVoicing('key', scale, chords)}
        chords={chords}
        scale={scale}
        lengths={lengths}
        noteColors="chord"
        voices={[true, true, true, true]}
        playing={null}
        onToggle={() => {}}
      />,
    )
    expect(container.querySelector('.drone-tint[data-active]')).toBeNull()
  })
})
