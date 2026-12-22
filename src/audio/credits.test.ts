import { describe, expect, it } from 'vitest'
import { BANK_CREDITS, CODE_CREDITS } from './credits'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'

const notices = Object.keys(import.meta.glob('/public/samples/**/NOTICE.md', { query: '?raw' }))
const folders = notices.map((path) => path.replace('/public/samples/', '').replace('/NOTICE.md', ''))

describe('the credits of the sample banks', () => {
  it('has one entry for each bank folder that carries a notice, and none for another', () => {
    expect(BANK_CREDITS.map((b) => b.id).sort()).toEqual(folders.sort())
  })

  it('names each instrument, library, author and licence, with links that open on the web', () => {
    for (const bank of BANK_CREDITS) {
      expect(bank.instruments.length, bank.id).toBeGreaterThan(0)
      for (const text of [bank.library, bank.author, bank.licence]) expect(text.trim(), bank.id).not.toBe('')
      expect(bank.sourceUrl, bank.id).toMatch(/^https:\/\//)
      if (bank.licenceUrl) expect(bank.licenceUrl, bank.id).toMatch(/^https:\/\//)
    }
  })

  it('gives the credit text of every licence that asks for credit', () => {
    for (const bank of BANK_CREDITS.filter((b) => b.attributionRequired))
      expect(bank.credit?.trim(), bank.id).toBeTruthy()
  })

  it('names every instrument that plays a bank in the entry of that bank', () => {
    for (const inst of [CHORD_SOUNDS, BASS_SOUNDS, MELODY_SOUNDS]
      .flatMap((c) => Object.values(c))
      .filter((i) => i.sample)) {
      const bank = BANK_CREDITS.find((b) => b.id === inst.sample)
      expect(bank?.instruments, `${inst.sample} is credited`).toContain(inst.name)
    }
  })

  it('lists each instrument once across the banks', () => {
    const names = BANK_CREDITS.flatMap((b) => b.instruments)
    expect(new Set(names).size).toBe(names.length)
  })

  it('credits the code libraries with a licence and a link', () => {
    for (const lib of CODE_CREDITS) {
      expect(lib.licence).not.toBe('')
      expect(lib.url).toMatch(/^https:\/\//)
    }
  })
})
