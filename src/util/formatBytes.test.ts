import { describe, expect, it } from 'vitest'
import { formatBytes } from './formatBytes'

describe('formatBytes', () => {
  it('uses the largest unit that keeps the number short', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(25_000)).toBe('25.0 KB')
    expect(formatBytes(337_000)).toBe('337 KB')
    expect(formatBytes(3_200_000)).toBe('3.2 MB')
    expect(formatBytes(2_000_000_000)).toBe('2.0 GB')
  })
})
