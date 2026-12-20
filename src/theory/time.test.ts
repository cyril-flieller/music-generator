import { describe, expect, it } from 'vitest'
import { ALL_METERS, barBeats, fitsMeter, forMeter, isMeterFree } from './time'

describe('meter tags', () => {
  it('treats an entry without tag as 4/4 only', () => {
    expect(fitsMeter({})).toBe(true)
    expect(fitsMeter({}, '4/4')).toBe(true)
    expect(fitsMeter({}, '3/4')).toBe(false)
    expect(fitsMeter({}, '6/8')).toBe(false)
    expect(isMeterFree({})).toBe(false)
  })

  it('reads the tag as the meters the entry is written for', () => {
    expect(fitsMeter({ meters: ['3/4'] }, '3/4')).toBe(true)
    expect(fitsMeter({ meters: ['3/4'] }, '4/4')).toBe(false)
    expect(fitsMeter({ meters: ['3/4'] })).toBe(false)
    expect(isMeterFree({ meters: ALL_METERS })).toBe(true)
    expect(isMeterFree({ meters: ['4/4', '3/4'] })).toBe(false)
  })

  it('keeps the entries that fit, and the one the scene holds', () => {
    const items = { a: {}, b: { meters: ['3/4'] as const }, c: { meters: ALL_METERS } }
    expect(Object.keys(forMeter(items, '4/4'))).toEqual(['a', 'c'])
    expect(Object.keys(forMeter(items, '3/4'))).toEqual(['b', 'c'])
    expect(Object.keys(forMeter(items, '3/4', 'a'))).toEqual(['a', 'b', 'c'])
  })

  it('knows the bar of every meter', () => {
    expect([barBeats(), barBeats('4/4'), barBeats('3/4'), barBeats('6/8')]).toEqual([4, 4, 3, 3])
  })
})
