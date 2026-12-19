import { describe, expect, it } from 'vitest'
import { FX_SPEC, type NumberParam } from '../../audio/fx'
import {
  FADER_FLOOR_DB,
  FADER_MAX_DB,
  dbScale,
  dbToGain,
  formatDb,
  formatPan,
  formatParam,
  gainToDb,
  panScale,
  paramScale,
} from './scales'

describe('fader in dB', () => {
  it('puts unity at 0 dB and the top of the travel at the maximum gain', () => {
    expect(gainToDb(1)).toBe(0)
    expect(dbToGain(0)).toBe(1)
    expect(dbToGain(FADER_MAX_DB)).toBeCloseTo(1.5, 10)
    expect(dbToGain(FADER_MAX_DB)).toBeLessThanOrEqual(1.5)
  })

  it('treats the floor as silence both ways', () => {
    expect(dbToGain(FADER_FLOOR_DB)).toBe(0)
    expect(gainToDb(0)).toBe(FADER_FLOOR_DB)
  })

  it('formats the value with one decimal and a real minus sign', () => {
    expect(formatDb(0)).toBe('0.0 dB')
    expect(formatDb(-6)).toBe('−6.0 dB')
    expect(formatDb(-0.04)).toBe('0.0 dB')
    expect(formatDb(2.04)).toBe('+2.0 dB')
    expect(formatDb(gainToDb(1.5))).toBe('+3.5 dB')
    expect(formatDb(FADER_FLOOR_DB)).toBe('−∞ dB')
  })

  it('maps travel and value back and forth', () => {
    for (const db of [-60, -48, -24, -9, -3, 0, 2, FADER_MAX_DB]) {
      expect(dbScale.fromPos(dbScale.toPos(db))).toBeCloseTo(db, 6)
    }
    expect(dbScale.toPos(FADER_FLOOR_DB)).toBe(0)
    expect(dbScale.toPos(FADER_MAX_DB)).toBe(1)
    expect(dbScale.toPos(0)).toBeCloseTo(0.8, 6)
  })

  it('steps by 1 dB, 0.1 dB with fine and 6 dB with page, landing on whole values', () => {
    expect(dbScale.next(0, 1, 'step')).toBe(1)
    expect(dbScale.next(0, -1, 'step')).toBe(-1)
    expect(dbScale.next(-0.4, -1, 'step')).toBe(-1)
    expect(dbScale.next(-0.4, 1, 'step')).toBe(0)
    expect(dbScale.next(0, 1, 'fine')).toBe(0.1)
    expect(dbScale.next(0, -1, 'page')).toBe(-6)
    expect(dbScale.next(0.1, -1, 'page')).toBe(-5.9)
  })

  it('stays inside the travel', () => {
    expect(dbScale.next(FADER_MAX_DB, 1, 'step')).toBe(FADER_MAX_DB)
    expect(dbScale.next(3, 1, 'step')).toBe(FADER_MAX_DB)
    expect(dbScale.next(FADER_FLOOR_DB, -1, 'step')).toBe(FADER_FLOOR_DB)
    expect(dbScale.next(-59.5, -1, 'step')).toBe(FADER_FLOOR_DB)
  })
})

describe('pan', () => {
  it('shows the side and the amount', () => {
    expect(formatPan(0)).toBe('C')
    expect(formatPan(-0.3)).toBe('L 30')
    expect(formatPan(1)).toBe('R 100')
  })

  it('has a center detent and 5% steps', () => {
    expect(panScale.snap).toEqual({ value: 0, radius: expect.any(Number) })
    expect(panScale.toPos(0)).toBe(0.5)
    expect(panScale.next(0, 1, 'step')).toBe(0.05)
    expect(panScale.next(0.98, 1, 'step')).toBe(1)
    expect(panScale.next(0, -1, 'fine')).toBe(-0.01)
  })
})

describe('effect params', () => {
  const spec = (type: 'filter', key: 'frequency') => FX_SPEC[type].params[key]

  it('spends the same travel on every octave of a log param', () => {
    const scale = paramScale(spec('filter', 'frequency'))
    const octave = (f: number) => scale.toPos(f * 2) - scale.toPos(f)
    expect(octave(100)).toBeCloseTo(octave(1000), 6)
    expect(scale.fromPos(scale.toPos(1200))).toBe(1200)
    expect(scale.fromPos(0)).toBe(40)
    expect(scale.fromPos(1)).toBe(18000)
  })

  it('is linear for a linear param and rounds to its step', () => {
    const drive: NumberParam = FX_SPEC.drive.params.drive
    const scale = paramScale(drive)
    expect(scale.toPos(0.5)).toBe(0.5)
    expect(scale.fromPos(0.333)).toBe(0.33)
    expect(scale.next(0.4, 1, 'step')).toBe(0.41)
    expect(scale.next(1, 1, 'step')).toBe(1)
    expect(scale.reset).toBe(drive.default)
  })

  it('moves a log param by a visible amount per key press', () => {
    const scale = paramScale(spec('filter', 'frequency'))
    const up = scale.next(1200, 1, 'step')
    expect(up).toBeGreaterThan(1200)
    expect(scale.next(up, -1, 'step')).toBeLessThan(up)
    expect(scale.next(18000, 1, 'step')).toBe(18000)
  })

  it('formats each unit', () => {
    const p = FX_SPEC
    expect(formatParam(p.drive.params.drive, 0.4)).toBe('40%')
    expect(formatParam(p.compressor.params.threshold, -20)).toBe('−20 dB')
    expect(formatParam(p.drive.params.level, 0)).toBe('0 dB')
    expect(formatParam(p.drive.params.level, 2.5)).toBe('+2.5 dB')
    expect(formatParam(p.compressor.params.release, 199.6)).toBe('200 ms')
    expect(formatParam(p.filter.params.frequency, 1200)).toBe('1.2 kHz')
    expect(formatParam(p.filter.params.frequency, 400)).toBe('400 Hz')
    expect(formatParam(p.chorus.params.rate, 0.7)).toBe('0.7 Hz')
    expect(formatParam(p.compressor.params.ratio, 4)).toBe('4x')
    expect(formatParam(p.filter.params.resonance, 0.7)).toBe('0.7')
  })
})
