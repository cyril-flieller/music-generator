import type { BankCredit } from '../audio/credits'

export interface CreditGroup {
  library: string
  author: string
  licence: string
  licenceUrl?: string
  sourceUrl: string
  instruments: string[]
  // The credit texts the licence asks for, each once.
  credits: string[]
}

// Banks of one library, by one author, under one licence, are credited together.
export function groupCredits(banks: BankCredit[]): CreditGroup[] {
  const groups = new Map<string, CreditGroup>()
  for (const bank of banks) {
    const key = [bank.library, bank.author, bank.licence, bank.licenceUrl, bank.sourceUrl].join('\n')
    const group = groups.get(key) ?? {
      library: bank.library,
      author: bank.author,
      licence: bank.licence,
      licenceUrl: bank.licenceUrl,
      sourceUrl: bank.sourceUrl,
      instruments: [],
      credits: [],
    }
    for (const name of bank.instruments) if (!group.instruments.includes(name)) group.instruments.push(name)
    if (bank.attributionRequired && !group.credits.includes(bank.credit)) group.credits.push(bank.credit)
    groups.set(key, group)
  }
  return [...groups.values()]
}
