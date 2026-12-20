import { describe, expect, it } from 'vitest'
import { runEbuCases, TOLERANCE } from './ebu3341'

describe('the loudness meter against the EBU Tech 3341 test signals', () => {
  for (const result of runEbuCases()) {
    it(result.name, () => {
      expect(Math.abs(result.integrated - result.expectedIntegrated)).toBeLessThanOrEqual(TOLERANCE)
      if (result.expectedMomentary !== null)
        expect(Math.abs(result.momentary - result.expectedMomentary)).toBeLessThanOrEqual(TOLERANCE)
    })
  }
})
