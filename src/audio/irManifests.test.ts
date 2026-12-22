import { describe, expect, it } from 'vitest'
import { MEASURED_SPACES } from './fxNodes'
import type { BankManifest } from './samples'

const manifests = import.meta.glob<BankManifest>('/public/samples/ir/*/manifest.json', {
  eager: true,
  import: 'default',
})
const notices = import.meta.glob('/public/samples/ir/*/NOTICE.md', { query: '?raw', import: 'default', eager: true })
const audio = Object.keys(import.meta.glob('/public/samples/ir/*/*.{ogg,m4a}'))

describe('impulse responses on disk', () => {
  it('has a bank for every space that names one', () => {
    expect(Object.keys(MEASURED_SPACES)).toEqual(['hall'])
    for (const bank of Object.values(MEASURED_SPACES))
      expect(manifests[`/public/samples/${bank}/manifest.json`], bank).toBeDefined()
  })

  for (const [space, bank] of Object.entries(MEASURED_SPACES)) {
    describe(`${space} (${bank})`, () => {
      const manifest = () => manifests[`/public/samples/${bank}/manifest.json`]

      it('holds one recording, for every velocity, at a trim that is not silent and not a boost of the wet level by much', () => {
        const { layers, gain } = manifest()
        expect(layers).toHaveLength(1)
        expect(layers[0]).toMatchObject({ from: 0, to: 1 })
        expect(layers[0].samples).toHaveLength(1)
        expect(layers[0].samples[0].root).toBe(0)
        expect(gain).toBeGreaterThan(0.2)
        expect(gain).toBeLessThan(3)
      })

      it('ships its file in both formats', () => {
        const [{ file }] = manifest().layers[0].samples
        for (const ext of ['ogg', 'm4a']) expect(audio).toContain(`/public/samples/${bank}/${file}.${ext}`)
        expect(audio.filter((f) => f.startsWith(`/public/samples/${bank}/`))).toHaveLength(2)
      })

      it('says where it comes from and under which licence', () => {
        const notice = notices[`/public/samples/${bank}/NOTICE.md`] as string
        expect(notice).toMatch(/github\.com\/lehtoroni\/kajahdus/)
        expect(notice).toMatch(/CC0/)
      })
    })
  }
})
