import { describe, expect, it } from 'vitest'
import { deepEqual } from './deepEqual'

describe('deepEqual', () => {
  it('ignores key order and undefined properties', () => {
    expect(deepEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true)
    expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true)
  })

  it('treats undefined array items as null', () => {
    expect(deepEqual([undefined, 'x'], [null, 'x'])).toBe(true)
  })

  it('tells real differences apart', () => {
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false)
    expect(deepEqual([1], [1, 2])).toBe(false)
    expect(deepEqual({ a: null }, {})).toBe(false)
    expect(deepEqual({ a: [] }, { a: {} })).toBe(false)
  })
})
