import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { noteName } from './notes'
import { ALL_MODES } from './scales'

describe('scales', () => {
  it('spells scales with one letter per degree', () => {
    expect(scaleOf('D', 'major-0').map(noteName).join(' ')).toBe('D E F♯ G A B C♯')
    expect(scaleOf('F', 'major-0').map(noteName).join(' ')).toBe('F G A B♭ C D E')
    expect(scaleOf('A', 'harmonic-0').map(noteName).join(' ')).toBe('A B C D E F G♯')
    expect(scaleOf('E', 'harmonic-4').map(noteName).join(' ')).toBe('E F G♯ A B C D')
    expect(scaleOf('C', 'melodic-6').map(noteName).join(' ')).toBe('C D♭ E♭ F♭ G♭ A♭ B♭')
  })

  it('exposes 21 modes', () => {
    expect(ALL_MODES).toHaveLength(21)
  })
})
