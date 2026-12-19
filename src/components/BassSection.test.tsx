// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { createSignal } from '../util/signal'
import { timelineOf } from '../theory/timeline'
import type { BassNote } from '../theory/bass'
import type { HeardNote } from '../hooks/usePlayback'
import { BassSection } from './BassSection'
import { ModuleLayoutContext } from './moduleLayout'
import { SceneContext, type SceneContext as Scene } from './sceneContext'

const scale = scaleOf('C', 'major-0')
const chords = [0, 3, 4, 5].map((d) => diatonicChords('C', 'major-0')[d])
const noop = () => {}
const note = (midi: number, string: number, fret: number): BassNote =>
  ({ midi, beat: 0, beats: 1, role: 'R', string, fret, velocity: 1 }) as BassNote

function Section({ playing, changes = 'bar' }: { playing: number | null; changes?: string }) {
  const [selected, select] = useState<number | null>(null)
  const [sounding] = useState(() => createSignal<HeardNote | null>(null))
  const timeline = timelineOf(chords.length, changes)
  const scene = {
    chords,
    scale,
    chordLengths: timeline.lengths,
    chordSpans: timeline.spans,
    view: 'both',
    showTab: true,
    showRhythm: false,
    playing,
    mainPlaying: playing,
    position: () => null,
    selected,
    active: playing ?? selected,
    onSelect: select,
  } as unknown as Scene
  return (
    <ModuleLayoutContext
      value={{ focus: null, setFocus: noop, expanded: new Set(['bass']), toggle: noop, remove: noop }}
    >
      <SceneContext value={scene}>
        <BassSection
          line={chords.map((_, i) => [note(36 + i, 3, i)])}
          style="root-fifth"
          onStyle={noop}
          onRegenerate={noop}
          rhythm="quarters"
          tuning="standard"
          onTuning={noop}
          options={{} as never}
          onOptions={noop}
          onRhythm={noop}
          onRegenerateBar={vi.fn()}
          onToggleLock={vi.fn()}
          locks={chords.map(() => false)}
          sound="finger"
          onSound={noop}
          sounding={sounding}
        />
      </SceneContext>
    </ModuleLayoutContext>
  )
}

const active = () => [...document.querySelectorAll('.bass-card')].map((c) => c.classList.contains('active'))
const cards = () => [...document.querySelectorAll<HTMLElement>('.bass-card')]
const tabBars = () => [...document.querySelectorAll<SVGRectElement>('svg[aria-label="Bass tab"] rect[role="button"]')]
const tabMarked = () =>
  [
    ...document.querySelectorAll(
      'svg[aria-label="Bass tab"] rect.tab-playing, svg[aria-label="Bass tab"] rect.tab-idle',
    ),
  ].map((r) => r.classList.contains('tab-playing'))

describe('picking a chord in the bass module', () => {
  it('selects the chord of a card from its name, and clears it with a second click', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(document.querySelector<HTMLElement>('[aria-label="Select G"]')!)
    expect(active()).toEqual([false, false, true, false])
    expect(tabMarked()).toEqual([false, false, true, false])
    await userEvent.click(document.querySelector<HTMLElement>('[aria-label="Select G"]')!)
    expect(active()).toEqual([false, false, false, false])
  })

  it('selects the chord from the card itself, such as its diagram', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(cards()[1].querySelector('svg')!)
    expect(active()).toEqual([false, true, false, false])
  })

  it('has the card names on the keyboard', async () => {
    renderUi(<Section playing={null} />)
    document.querySelector<HTMLElement>('.bass-card [aria-label="Select Am"]')!.focus()
    await userEvent.keyboard('{Enter}')
    expect(active()).toEqual([false, false, false, true])
    expect(document.querySelector('.bass-card [aria-label="Select Am"]')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('selects the chord of a bar of the bass tab, and its card follows', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(tabBars()[3])
    expect(active()).toEqual([false, false, false, true])
    expect(tabMarked()).toEqual([false, false, false, true])
    await userEvent.click(tabBars()[3])
    expect(tabMarked()).toEqual([false, false, false, false])
  })

  it('selects the right chord when a chord is longer than a bar', async () => {
    renderUi(<Section playing={null} changes="longShort" />)
    await userEvent.click(tabBars()[2])
    expect(active()).toEqual([false, false, true, false])
  })

  it('still picks while a chord plays, and shows it once the playing stops', async () => {
    const view = renderUi(<Section playing={1} />)
    await userEvent.click(tabBars()[3])
    expect(active()).toEqual([false, true, false, false])
    view.rerender(
      <MantineProvider env="test">
        <Section playing={null} />
      </MantineProvider>,
    )
    expect(active()).toEqual([false, false, false, true])
  })

  it('gives every target the shared pick class, which sets the pointer and no frame', () => {
    renderUi(<Section playing={null} />)
    expect(cards().every((c) => c.classList.contains('pick'))).toBe(true)
    expect(tabBars().every((r) => r.classList.contains('pick'))).toBe(true)
    const css = Object.values(
      import.meta.glob<string>('../styles/tones.css', { query: '?raw', import: 'default', eager: true }),
    )[0]
    const rule = css.match(/\.pick\s*\{([^}]*)\}/)![1]
    expect(rule).toMatch(/cursor:\s*pointer/)
    expect(rule).not.toMatch(/outline|border|box-shadow|stroke/)
  })
})
