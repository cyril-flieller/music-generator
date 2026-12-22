// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BankCredit } from '../audio/credits'
import { renderUi } from '../test/dom'
import { CreditsModal } from './Credits'
import { groupCredits } from './creditGroups'

const bank = (patch: Partial<BankCredit> & { id: string }): BankCredit =>
  ({
    instruments: ['Piano'],
    library: 'Lib',
    author: 'Ann',
    licence: 'CC0',
    sourceUrl: 'https://example.org/lib',
    attributionRequired: false,
    ...patch,
  }) as BankCredit

describe('groupCredits', () => {
  it('puts the banks of one library, author and licence together, with each instrument and credit once', () => {
    const credit = { attributionRequired: true as const, credit: 'Sounds by Ann.' }
    const groups = groupCredits([
      bank({ id: 'a', instruments: ['Violin', 'Viola'], ...credit }),
      bank({ id: 'b', instruments: ['Viola', 'Cello'], ...credit }),
      bank({ id: 'c', library: 'Other' }),
    ])
    expect(groups.map((g) => g.library)).toEqual(['Lib', 'Other'])
    expect(groups[0].instruments).toEqual(['Violin', 'Viola', 'Cello'])
    expect(groups[0].credits).toEqual(['Sounds by Ann.'])
    expect(groups[1].credits).toEqual([])
  })

  it('keeps a library apart when its banks differ in licence', () => {
    const groups = groupCredits([bank({ id: 'a' }), bank({ id: 'b', licence: 'CC BY 4.0' })])
    expect(groups.map((g) => g.licence)).toEqual(['CC0', 'CC BY 4.0'])
  })
})

describe('CreditsModal', () => {
  it('lists the libraries with links that open in a new tab and do not leak the opener', () => {
    renderUi(<CreditsModal opened onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'Credits' })
    const links = within(dialog).getAllByRole('link')
    expect(links.length).toBeGreaterThan(4)
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//)
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toContain('noopener')
    }
    expect(within(dialog).getByRole('heading', { name: 'Splendid Grand Piano' })).toBeTruthy()
    expect(within(dialog).getByRole('heading', { name: 'Code' })).toBeTruthy()
  })

  it('shows the credit text of a licence that asks for it, word for word, and none for one that does not', () => {
    const text = 'Rhodes samples by jRhodes3d, CC BY 4.0.'
    renderUi(
      <CreditsModal
        opened
        onClose={vi.fn()}
        banks={[
          bank({ id: 'a', library: 'jRhodes3d', licence: 'CC BY 4.0', attributionRequired: true, credit: text }),
          bank({ id: 'b', library: 'Plain', credit: 'Not to show.' }),
        ]}
      />,
    )
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.queryByText('Not to show.')).toBeNull()
  })

  it('closes with Escape', async () => {
    const onClose = vi.fn()
    renderUi(<CreditsModal opened onClose={onClose} />)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})
