// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { barBeats, type Meter } from '../theory/time'
import { timelineOf } from '../theory/timeline'
import { DrumsSection } from './DrumsSection'
import { ModuleLayoutContext } from './moduleLayout'
import { SceneContext, type SceneContext as Scene } from './sceneContext'

const noop = () => {}

function Section({ pattern, meter = '4/4' }: { pattern: string; meter?: Meter }) {
  const timeline = timelineOf(2, 'bar', meter)
  const scene = {
    chordLengths: timeline.lengths,
    derived: { drumRows: patternRows(DRUM_PATTERNS[pattern], meter) },
    meter,
    bar: barBeats(meter),
    playing: null,
    position: () => null,
  } as unknown as Scene
  return (
    <ModuleLayoutContext
      value={{ focus: null, setFocus: noop, expanded: new Set(['drums']), toggle: noop, remove: noop }}
    >
      <SceneContext value={scene}>
        <DrumsSection
          pattern={pattern}
          onPattern={noop}
          kit="acoustic"
          onKit={noop}
          edited={false}
          onToggle={vi.fn()}
          onReset={noop}
          barStart={0}
          bpm={120}
        />
      </SceneContext>
    </ModuleLayoutContext>
  )
}

const grid = () => document.querySelector<HTMLElement>('.drum-grid')!
const beatGaps = () => (grid().style.gridTemplateColumns.match(/var\(--beat-gap\)/g) ?? []).length
const cells = () => [...document.querySelectorAll<HTMLElement>('.drum-row')[0].querySelectorAll('.drum-cell')]

describe('the drum grid', () => {
  it('has one column group per beat of a 4/4 bar', () => {
    renderUi(<Section pattern="rock" />)
    expect(beatGaps()).toBe(3)
    expect(cells()).toHaveLength(16)
    expect(grid().style.gridTemplateColumns).toContain('repeat(4,')
  })

  it('has 3 beats of 4 steps in a 3/4 bar', () => {
    renderUi(<Section pattern="waltz" meter="3/4" />)
    expect(beatGaps()).toBe(2)
    expect(cells()).toHaveLength(12)
    expect(grid().style.gridTemplateColumns).toContain('repeat(4,')
    expect(cells().map((c) => c.classList.contains('odd-beat'))).toEqual(
      [0, 1, 2].flatMap((beat) => [1, 2, 3, 4].map(() => beat % 2 === 1)),
    )
  })

  it('has 2 groups of 6 steps, 3 eighths each, in a 6/8 bar', () => {
    renderUi(<Section pattern="sixEight" meter="6/8" />)
    expect(beatGaps()).toBe(1)
    expect(cells()).toHaveLength(12)
    expect(grid().style.gridTemplateColumns).toContain('repeat(6,')
    expect(cells().map((c) => c.classList.contains('odd-beat'))).toEqual([
      ...Array(6).fill(false),
      ...Array(6).fill(true),
    ])
  })

  it('draws a pattern that does not split over the beats as one block', () => {
    renderUi(<Section pattern="rock" meter="3/4" />)
    expect(beatGaps()).toBe(0)
    expect(cells()).toHaveLength(16)
  })
})
