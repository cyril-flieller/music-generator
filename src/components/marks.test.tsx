// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { toneOfDegree } from '../display/tones'
import { renderUi } from '../test/dom'
import { scaleOf } from '../test/helpers'
import { buildChord } from '../theory/chords'
import { chordMarks, pcMarks } from '../theory/marks'
import { voiceGuitar } from '../voicing/guitar'
import { Fretboard } from './Fretboard'
import { GuitarDiagram } from './GuitarDiagram'
import { Piano } from './Piano'

const C = scaleOf('C', 'major-0')
const key = { scale: C, noteColors: 'key' as const }
const byChord = { scale: C, noteColors: 'chord' as const }

const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

describe('the seven slots of By key keep the name of every note and say the degree in the tooltip', () => {
  it('names the piano keys and tones them by degree', () => {
    const marks = pcMarks([60, 71], C, key)
    const { container } = renderUi(<Piano marks={marks} range={[60, 71]} label="C major" />)
    const keys = [...container.querySelectorAll('g[data-tone]')]
    expect(keys.map((g) => g.querySelector('text')?.textContent)).toEqual(NAMES)
    expect(keys.map((g) => g.getAttribute('data-tone'))).toEqual([0, 1, 2, 3, 4, 5, 6].map(toneOfDegree))
    expect(keys.map((g) => g.querySelector('title')?.textContent)).toEqual([
      'C, degree 1',
      'D, degree 2',
      'E, degree 3',
      'F, degree 4',
      'G, degree 5',
      'A, degree 6',
      'B, degree 7',
    ])
  })

  it('names the dots of the neck', () => {
    const cells = [0, 2, 4, 5, 7, 9, 11].map((pc, k) => ({ pc, fret: k }))
    const marks = cells.map(({ pc, fret }) => ({
      string: 0,
      fret,
      ...pcMarks([48 + pc, 48 + pc], C, key).get(48 + pc)!,
    }))
    const { container } = renderUi(<Fretboard strings={6} frets={[0, 12]} marks={marks} label="scale" />)
    expect([...container.querySelectorAll('.neck-label')].map((t) => t.textContent)).toEqual(NAMES)
    expect(container.querySelector('g[data-tone="s1"] title')?.textContent).toContain('degree 1')
  })
})

describe('the chord diagrams name every dot and say its role in the tooltip', () => {
  const chord = buildChord(C, 4, '7')
  const [shape] = voiceGuitar([chord])
  const dots = (container: HTMLElement) => [...container.querySelectorAll('.dot-label')].map((t) => t.textContent)

  it('names the dots by their note and puts the role in the tooltip', () => {
    const { container } = renderUi(<GuitarDiagram chord={chord} shape={shape} tones={byChord} />)
    expect(dots(container).length).toBeGreaterThan(0)
    expect(dots(container).every((l) => ['G', 'B', 'D', 'F'].includes(l ?? ''))).toBe(true)
    expect(container.querySelector('g[data-tone="s1"] title')?.textContent).toBe('G, root')
    expect(container.querySelector('g[data-tone="s3"] title')?.textContent).toBe('B, 3rd')
  })

  it('keeps the same names by key and changes only the role in the tooltip', () => {
    const { container } = renderUi(<GuitarDiagram chord={chord} shape={shape} tones={key} />)
    expect(dots(container).every((l) => ['G', 'B', 'D', 'F'].includes(l ?? ''))).toBe(true)
    expect(container.querySelector('g[data-tone="s5"] title')?.textContent).toBe('G, degree 5, chord tone')
  })

  it('tones the piano keys of a chord by role and rings nothing', () => {
    const marks = chordMarks(chord, [55, 59, 62, 65], byChord)
    expect([...marks.values()].map((m) => `${m.tone}:${m.label}:${m.role}`)).toEqual([
      's1:G:root',
      's3:B:3rd',
      's5:D:5th',
      's7:F:7th',
    ])
    expect([...marks.values()].some((m) => m.target)).toBe(false)
  })
})
