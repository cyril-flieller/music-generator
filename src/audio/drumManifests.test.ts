import { describe, expect, it } from 'vitest'
import { DRUM_KITS } from './drums'
import type { BankManifest } from './samples'

const manifests = import.meta.glob<BankManifest>('/public/samples/drums/*/manifest.json', {
  eager: true,
  import: 'default',
})
const notices = import.meta.glob('/public/samples/drums/*/NOTICE.md', { query: '?raw', import: 'default', eager: true })
const audio = Object.keys(import.meta.glob('/public/samples/drums/*/*.{ogg,m4a}'))

// The General MIDI notes drums.ts files the recordings under, and the voices with no recording.
const ROOTS = [36, 37, 38, 42, 46, 47, 49, 51]

const banks = [...new Set(Object.values(DRUM_KITS).flatMap((k) => (k.sample ? [k.sample.bank] : [])))]
const ofBank = (bank: string) => manifests[`/public/samples/${bank}/manifest.json`]

describe('drum banks on disk', () => {
  it('has a manifest for the bank of every sampled kit', () => {
    expect(banks.length).toBeGreaterThan(1)
    for (const bank of banks) expect(ofBank(bank), bank).toBeDefined()
  })

  for (const bank of banks) {
    describe(bank, () => {
      it('has three velocity layers that cover 0 to 1 without a gap', () => {
        const { layers } = ofBank(bank)
        expect(layers).toHaveLength(3)
        expect(layers[0].from).toBe(0)
        expect(layers.at(-1)?.to).toBe(1)
        layers.slice(1).forEach((layer, i) => expect(layer.from).toBe(layers[i].to))
      })

      it('has two or three round robins of every voice in every layer, in the order of the manifest', () => {
        for (const { samples } of ofBank(bank).layers)
          for (const root of ROOTS) {
            const robins = samples.filter((s) => s.root === root)
            expect(robins.length, `${bank} root ${root}`).toBeGreaterThanOrEqual(2)
            expect(robins.length, `${bank} root ${root}`).toBeLessThanOrEqual(3)
            expect(new Set(robins.map((s) => s.file)).size).toBe(robins.length)
          }
      })

      it('keeps the roots it has no voice for out, the clap among them', () => {
        for (const { samples } of ofBank(bank).layers) for (const s of samples) expect(ROOTS).toContain(s.root)
      })

      it('ships every file in both formats, and nothing that no layer uses', () => {
        const stems = new Set(ofBank(bank).layers.flatMap((l) => l.samples.map((s) => s.file)))
        const dir = `/public/samples/${bank}/`
        for (const stem of stems)
          for (const ext of ['ogg', 'm4a']) expect(audio, `${stem}.${ext}`).toContain(`${dir}${stem}.${ext}`)
        const shipped = audio.filter((f) => f.startsWith(dir))
        expect(shipped.length).toBe(stems.size * 2)
      })

      it('says where it comes from and under which licence', () => {
        const notice = notices[`/public/samples/${bank}/NOTICE.md`] as string
        expect(notice).toMatch(/github\.com\/sfzinstruments\//)
        expect(notice).toMatch(/CC0/)
      })
    })
  }
})
