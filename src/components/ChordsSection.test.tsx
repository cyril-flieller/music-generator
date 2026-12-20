// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { timelineOf } from '../theory/timeline'
import { ChordsSection } from './ChordsSection'
import { ModuleLayoutContext } from './moduleLayout'
import { SceneContext, type SceneContext as Scene } from './sceneContext'

const scale = scaleOf('C', 'major-0')
const chords = [0, 3, 4, 5].map((d) => diatonicChords('C', 'major-0')[d])
const noop = () => {}

function Section({ playing, changes = 'bar' }: { playing: number | null; changes?: string }) {
  const timeline = timelineOf(chords.length, changes)
  const [selected, select] = useState<number | null>(null)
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
      value={{ focus: null, setFocus: noop, expanded: new Set(['chords']), toggle: noop, remove: noop }}
    >
      <SceneContext value={scene}>
        <ChordsSection
          options={[]}
          onVary={noop}
          progression={{
            source: 'I-IV-V-vi',
            modified: false,
            slots: chords.map((c, i) => ({ id: i, degree: c.degree, type: 'triad', locked: false })),
          }}
          chordRhythms={chords.map(() => 'sustain')}
          rhythmOverrides={chords.map(() => null)}
          onChordRhythm={noop}
          onChordDynamic={noop}
          onChordTie={noop}
          guitar={{
            tuning: [40, 45, 50, 55, 59, 64],
            shapes: chords.map(() => null),
            shapeCounts: chords.map(() => 1),
            onShape: noop,
          }}
          piano={{
            voicings: chords.map(() => [60, 64, 67]),
            labels: chords.map(() => ''),
            ranges: chords.map(() => [48, 84]),
            onChange: noop,
          }}
          actions={{
            onPlay: vi.fn(),
            onToggleLock: noop,
            onReroll: noop,
            onSetType: noop,
            onSetQuality: noop,
            onSetAlter: noop,
            onSetSeventh: noop,
            onSetDegree: noop,
            onSwap: noop,
          }}
        />
      </SceneContext>
    </ModuleLayoutContext>
  )
}

const active = () => [...document.querySelectorAll('.chord-card')].map((c) => c.classList.contains('active'))
const tabBars = () =>
  [...document.querySelectorAll('svg[aria-label="Guitar tab"] rect')].filter((r) => r.classList.contains('tab-playing'))
const tabBarsAll = () => [
  ...document.querySelectorAll<SVGRectElement>('svg[aria-label="Guitar tab"] rect[role="button"]'),
]
const names = () => [...document.querySelectorAll<HTMLElement>('.chord-card .chord-name')]

describe('the chord selected in the Chords module', () => {
  it('wears the state of a playing chord, and nothing else does', async () => {
    renderUi(<Section playing={null} />)
    expect(active()).toEqual([false, false, false, false])
    await userEvent.click(names()[2])
    expect(active()).toEqual([false, false, true, false])
  })

  it('marks its bar in the tab with the state of the playing bar, and only while nothing plays', async () => {
    const view = renderUi(<Section playing={null} />)
    expect(tabBars()).toHaveLength(0)
    await userEvent.click(names()[2])
    expect(tabBars()).toHaveLength(1)
    view.rerender(
      <MantineProvider env="test">
        <Section playing={1} />
      </MantineProvider>,
    )
    expect(tabBars()).toHaveLength(1)
    const bars = [
      ...document.querySelectorAll(
        'svg[aria-label="Guitar tab"] rect.tab-playing, svg[aria-label="Guitar tab"] rect.tab-idle',
      ),
    ]
    expect(bars.map((r) => r.classList.contains('tab-playing'))).toEqual([false, true, false, false])
    await userEvent.click(names()[2])
    expect(tabBars()).toHaveLength(1)
  })

  it('is cleared by a second click', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(names()[2])
    await userEvent.click(names()[2])
    expect(active()).toEqual([false, false, false, false])
    expect(names().map((n) => n.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'false'])
  })

  it('moves to the chord clicked next', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(names()[2])
    await userEvent.click(names()[0])
    expect(active()).toEqual([true, false, false, false])
  })

  it('leaves the state to the sounding chord while playing and keeps the selection', async () => {
    const view = renderUi(<Section playing={null} />)
    await userEvent.click(names()[2])
    view.rerender(
      <MantineProvider env="test">
        <Section playing={1} />
      </MantineProvider>,
    )
    expect(active()).toEqual([false, true, false, false])
    expect(names().map((n) => n.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
    view.rerender(
      <MantineProvider env="test">
        <Section playing={null} />
      </MantineProvider>,
    )
    expect(active()).toEqual([false, false, true, false])
  })
})

describe('picking a chord from the guitar tab', () => {
  it('selects the chord of a bar with a click, and clears it with a second one', async () => {
    renderUi(<Section playing={null} />)
    expect(tabBarsAll().map((r) => r.getAttribute('aria-label'))).toEqual([
      'Select C',
      'Select F',
      'Select G',
      'Select Am',
    ])
    await userEvent.click(tabBarsAll()[2])
    expect(active()).toEqual([false, false, true, false])
    await userEvent.click(tabBarsAll()[2])
    expect(active()).toEqual([false, false, false, false])
  })

  it('takes the keyboard on the bar, with Enter and with Space', async () => {
    renderUi(<Section playing={null} />)
    tabBarsAll()[3].focus()
    await userEvent.keyboard('{Enter}')
    expect(active()).toEqual([false, false, false, true])
    tabBarsAll()[1].focus()
    await userEvent.keyboard(' ')
    expect(active()).toEqual([false, true, false, false])
    expect(tabBarsAll().map((r) => r.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false'])
  })

  it('selects the chord from its notes and its header too', async () => {
    renderUi(<Section playing={null} />)
    await userEvent.click(document.querySelectorAll('.tab-bar-head')[1])
    expect(active()).toEqual([false, true, false, false])
    await userEvent.click(document.querySelectorAll('svg[aria-label="Guitar tab"] g.tab-pick')[3])
    expect(active()).toEqual([false, false, false, true])
  })

  it('selects the right chord when a chord is longer than a bar', async () => {
    renderUi(<Section playing={null} changes="longShort" />)
    expect(tabBarsAll()).toHaveLength(4)
    await userEvent.click(tabBarsAll()[2])
    expect(active()).toEqual([false, false, true, false])
    await userEvent.click(tabBarsAll()[1])
    expect(active()).toEqual([false, true, false, false])
  })

  it('still picks while a chord plays, and shows it once the playing stops', async () => {
    const view = renderUi(<Section playing={0} />)
    await userEvent.click(tabBarsAll()[3])
    expect(active()).toEqual([true, false, false, false])
    view.rerender(
      <MantineProvider env="test">
        <Section playing={null} />
      </MantineProvider>,
    )
    expect(active()).toEqual([false, false, false, true])
  })

  it('gives the bars, their notes and the cards the shared pick class', () => {
    renderUi(<Section playing={null} />)
    expect(tabBarsAll().every((r) => r.classList.contains('pick'))).toBe(true)
    expect(document.querySelectorAll('svg[aria-label="Guitar tab"] g.tab-pick.pick')).toHaveLength(4)
    expect([...document.querySelectorAll('.chord-card')].every((c) => c.classList.contains('pick'))).toBe(true)
  })
})
