import { describe, expect, it } from 'vitest'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import type { BankManifest } from './samples'

const ROOT = '/public/samples'

const text = import.meta.glob<string>('/public/samples/*/*.{json,md}', {
  query: '?raw',
  import: 'default',
  eager: true,
})
// Only the names matter for the audio: which files are there.
const audio = new Set(Object.keys(import.meta.glob('/public/samples/*/*.{ogg,m4a}', { query: '?raw' })))

// The register each bank has to reach, in MIDI: its roots start at or below the low note and end at or above the high.
const REACH: Record<string, [number, number]> = {
  piano: [27, 108],
  violin: [55, 93],
  spiccato: [36, 93],
  strings: [36, 83],
  cello: [36, 72],
  flute: [60, 90],
  oboe: [58, 86],
  clarinet: [50, 88],
  bassoon: [34, 72],
  horn: [33, 72],
  harpsichord: [30, 80],
  harp: [28, 100],
  // The electric basses are recorded over one octave from E1: the notes above it play from the highest root.
  upright: [28, 57],
  finger: [28, 37],
  picked: [28, 40],
  accordion: [47, 76],
  bagpipe: [67, 79],
  ocarina: [66, 88],
  guitar: [40, 82],
  reed: [60, 96],
  marimba: [41, 96],
  vibes: [53, 84],
  kalimba: [43, 97],
  // Four wine glasses, a third apart.
  glass: [75, 86],
  rhodes: [29, 96],
  wurli: [33, 92],
}

// The widest step between two roots, in semitones. The libraries record about every minor third, a few sit further
// apart, and the F horn has nothing recorded between C3 and D4.
const MAX_GAP: Record<string, number> = { horn: 14 }
const DEFAULT_GAP = 7

// The banks of sustained sounds, which hold for as long as the note does: their recordings loop.
const LOOPED = [
  'violin',
  'strings',
  'cello',
  'flute',
  'oboe',
  'clarinet',
  'bassoon',
  'horn',
  'accordion',
  'bagpipe',
  'ocarina',
  'reed',
  'glass',
]

const banks = [
  ...new Set([CHORD_SOUNDS, BASS_SOUNDS, MELODY_SOUNDS].flatMap((c) => Object.values(c).map((i) => i.sample ?? ''))),
].filter(Boolean)
const manifest = (bank: string) => JSON.parse(text[`${ROOT}/${bank}/manifest.json`]) as BankManifest
const files = (bank: string) =>
  [...Object.keys(text), ...audio].filter((p) => p.startsWith(`${ROOT}/${bank}/`)).map((p) => p.split('/').at(-1) ?? '')

describe('sample banks on disk', () => {
  it('has a manifest for every bank an instrument names, and reach for each', () => {
    expect(banks.length).toBeGreaterThan(0)
    for (const bank of banks) {
      expect(text[`${ROOT}/${bank}/manifest.json`], `${bank} manifest`).toBeDefined()
      expect(REACH[bank], `${bank} has an expected register`).toBeDefined()
    }
  })

  for (const bank of banks) {
    describe(bank, () => {
      it('has velocity layers that are sorted and cover 0 to 1 without a gap', () => {
        const { layers, gain } = manifest(bank)
        expect(gain).toBeGreaterThan(0)
        expect(gain).toBeLessThan(16)
        expect(layers.length).toBeGreaterThanOrEqual(1)
        expect(layers[0].from).toBe(0)
        expect(layers.at(-1)?.to).toBe(1)
        layers.forEach((layer, i) => {
          expect(layer.to, `${bank} layer ${i}`).toBeGreaterThan(layer.from)
          if (i > 0) expect(layer.from, `${bank} layer ${i} starts where the one before ends`).toBe(layers[i - 1].to)
        })
      })

      it('has roots that rise, no further apart than the library allows, over the register of the instrument', () => {
        const [low, high] = REACH[bank]
        for (const { samples } of manifest(bank).layers) {
          const roots = samples.map((s) => s.root)
          expect(roots).toEqual([...roots].sort((a, b) => a - b))
          expect(new Set(roots).size).toBe(roots.length)
          roots.forEach((r) => expect(Number.isInteger(r) && r >= 0 && r <= 127).toBe(true))
          roots
            .slice(1)
            .forEach((r, i) =>
              expect(r - roots[i], `${bank} gap above ${roots[i]}`).toBeLessThanOrEqual(MAX_GAP[bank] ?? DEFAULT_GAP),
            )
          expect(roots[0], `${bank} lowest root`).toBeLessThanOrEqual(low)
          expect(roots.at(-1), `${bank} highest root`).toBeGreaterThanOrEqual(high)
        }
      })

      it('ships every file in both formats, and nothing that no layer uses', () => {
        const stems = new Set(manifest(bank).layers.flatMap((l) => l.samples.map((s) => s.file)))
        for (const stem of stems)
          for (const ext of ['ogg', 'm4a']) {
            const path = `${ROOT}/${bank}/${stem}.${ext}`
            expect(audio.has(path), path).toBe(true)
          }
        const known = new Set(['manifest.json', 'NOTICE.md'])
        const strays = files(bank).filter((f) => !known.has(f) && !stems.has(f.replace(/\.(ogg|m4a)$/, '')))
        expect(strays).toEqual([])
      })

      it('has loops that are whole, inside the file, and in every sample of a sustained bank', () => {
        const samples = manifest(bank).layers.flatMap((l) => l.samples)
        for (const s of samples) {
          expect(s.loopStart === undefined, `${bank}/${s.file}`).toBe(s.loopEnd === undefined)
          if (s.loopStart === undefined || s.loopEnd === undefined) continue
          expect(s.loopStart).toBeGreaterThanOrEqual(0.3)
          expect(s.loopEnd - s.loopStart).toBeGreaterThanOrEqual(0.3)
        }
        expect(
          samples.every((s) => s.loopStart !== undefined),
          `${bank} loops`,
        ).toBe(LOOPED.includes(bank))
      })

      it('says where it comes from and under which licence', () => {
        const notice = text[`${ROOT}/${bank}/NOTICE.md`]
        expect(notice).toMatch(/https:\/\//)
        expect(notice).toMatch(/CC0|public domain|CC BY/i)
      })
    })
  }
})

describe('instruments that play a bank', () => {
  it('share the bank of the sound they stand for', () => {
    expect(CHORD_SOUNDS.tuttiStrings.sample).toBe(CHORD_SOUNDS.strings.sample)
    expect(MELODY_SOUNDS.detache.sample).toBe(MELODY_SOUNDS.violin.sample)
    expect(MELODY_SOUNDS.spiccato.sample).toBe('spiccato')
  })
})
