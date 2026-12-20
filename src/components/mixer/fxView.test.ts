import { describe, expect, it } from 'vitest'
import { FX_TYPES } from '../../audio'
import { FX_GROUPS, FX_ICONS } from './fxView'

describe('effect picker groups', () => {
  it('lists every effect type exactly once, reverb last', () => {
    const listed = FX_GROUPS.flatMap((g) => g.types)
    expect([...listed].sort()).toEqual([...FX_TYPES].sort())
    expect(listed.at(-1)).toBe('reverb')
  })

  it('gives every type its own icon', () => {
    expect(new Set(FX_TYPES.map((t) => FX_ICONS[t])).size).toBe(FX_TYPES.length)
  })
})
