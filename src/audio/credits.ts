interface BankCreditBase {
  // The folder of the bank under public/samples.
  id: string
  // What the app calls the instruments and kits that play from it.
  instruments: string[]
  library: string
  author: string
  licence: string
  licenceUrl?: string
  sourceUrl: string
}

// A licence that asks for credit comes with the text to show, word for word.
export type BankCredit = BankCreditBase &
  ({ attributionRequired: true; credit: string } | { attributionRequired: false; credit?: string })

const CC0 = { licence: 'CC0 1.0 Universal', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' }

const VSCO = {
  library: 'Versilian Studios Community Edition (VSCO 2 CE)',
  author: 'Versilian Studios (recorded by Sam Gossner and Simon Dalzell, cut by Elan Hickler)',
  ...CC0,
  sourceUrl: 'https://github.com/sgossner/VSCO-2-CE',
  attributionRequired: false,
} as const

const VCSL = {
  library: 'Versilian Community Sample Library (VCSL)',
  author: 'Versilian Studios LLC',
  ...CC0,
  sourceUrl: 'https://github.com/sgossner/VCSL',
  attributionRequired: false,
} as const

const VIRTUOSITY = {
  library: 'Virtuosity Drums',
  author: 'Austin McMahon, recorded by Versilian Studios on the kit of Virtuosity Musical Instruments',
  ...CC0,
  sourceUrl: 'https://github.com/sfzinstruments/virtuosity_drums',
  attributionRequired: false,
} as const

export const BANK_CREDITS: BankCredit[] = [
  {
    id: 'piano',
    instruments: ['Piano'],
    library: 'Splendid Grand Piano',
    author: 'Akai, with the SFZ mapping and flac conversion by kinwie',
    licence: 'Public domain',
    sourceUrl: 'https://github.com/sfzinstruments/SplendidGrandPiano',
    attributionRequired: false,
  },
  { id: 'violin', instruments: ['Violin', 'Violin, fast bowing'], ...VSCO },
  { id: 'spiccato', instruments: ['Spiccato strings'], ...VSCO },
  { id: 'strings', instruments: ['Strings', 'Tutti strings'], ...VSCO },
  { id: 'cello', instruments: ['Cello'], ...VSCO },
  { id: 'flute', instruments: ['Flute'], ...VSCO },
  { id: 'oboe', instruments: ['Oboe'], ...VSCO },
  { id: 'clarinet', instruments: ['Clarinet'], ...VSCO },
  { id: 'bassoon', instruments: ['Bassoon'], ...VSCO },
  { id: 'horn', instruments: ['French horn'], ...VSCO },
  { id: 'harpsichord', instruments: ['Harpsichord'], ...VCSL },
  { id: 'harp', instruments: ['Harp'], ...VCSL },
  { id: 'reed', instruments: ['Harmonica'], ...VCSL },
  { id: 'marimba', instruments: ['Marimba'], ...VCSL },
  { id: 'vibes', instruments: ['Vibraphone'], ...VCSL },
  { id: 'kalimba', instruments: ['Kalimba'], ...VCSL },
  { id: 'glass', instruments: ['Glass pad'], ...VCSL },
  {
    id: 'upright',
    instruments: ['Upright'],
    library: 'Rubner double bass',
    author: 'D. Smolken',
    ...CC0,
    sourceUrl: 'https://github.com/sfzinstruments/dsmolken.double-bass',
    attributionRequired: false,
  },
  {
    id: 'finger',
    instruments: ['Finger bass'],
    library: 'Clean Electric Bass YR',
    author: 'Andrea Biasior, for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html',
    attributionRequired: false,
  },
  {
    id: 'picked',
    instruments: ['Picked'],
    library: 'Clean Electric Bass YR',
    author: 'Andrea Biasior, for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html',
    attributionRequired: false,
  },
  {
    id: 'accordion',
    instruments: ['Accordion'],
    library: 'Button Accordion HN',
    author: 'Jeff Stauffer (recording), michael02022 (processing), for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/Organ/accordion.html',
    attributionRequired: false,
  },
  {
    id: 'bagpipe',
    instruments: ['Bagpipe'],
    library: 'Bagpipe',
    author: 'Gilles Sadowski, for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/Ethnic/bagpipe.html',
    attributionRequired: false,
  },
  {
    id: 'ocarina',
    instruments: ['Ocarina'],
    library: 'Ocarina',
    author: 'Xavimart, Gonzalo and Roberto, for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/Wind/ocarina.html',
    attributionRequired: false,
  },
  {
    id: 'guitar',
    instruments: ['Nylon pluck'],
    library: 'Spanish classical guitar',
    author: 'Roberto, for FreePats',
    ...CC0,
    sourceUrl: 'https://freepats.zenvoid.org/Guitar/acoustic-guitar.html',
    attributionRequired: false,
  },
  {
    id: 'rhodes',
    instruments: ['Rhodes'],
    library: 'jRhodes3d',
    author: 'Jeff Learman',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://github.com/sfzinstruments/jlearman.jRhodes3d',
    attributionRequired: true,
    credit:
      'Samples based on jRhodes3d - https://github.com/sfzinstruments/jlearman.jRhodes3d, by Jeff Learman (CC BY 4.0). Trimmed, level matched and re-encoded.',
  },
  {
    id: 'wurli',
    instruments: ['Wurlitzer'],
    library: "Greg Sullivan's E-Pianos (Wurlitzer EP200)",
    author: 'Greg Sullivan, mapped by kinwie',
    licence: 'CC BY 3.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
    sourceUrl: 'https://github.com/sfzinstruments/GregSullivan.E-Pianos',
    attributionRequired: true,
    credit:
      'Wurlitzer samples are based on the Wurlitzer EP200 Electric Piano by Greg Sullivan, http://www.sullivang.net/, from https://github.com/sfzinstruments/GregSullivan.E-Pianos (CC BY 3.0), trimmed, level matched and re-encoded.',
  },
  { id: 'drums/close', instruments: ['Acoustic drums', 'Lo-fi dusty drums'], ...VIRTUOSITY },
  { id: 'drums/rock', instruments: ['Big rock drums'], ...VIRTUOSITY },
  { id: 'drums/vintage', instruments: ['Vintage 70s drums'], ...VIRTUOSITY },
  {
    id: 'drums/brush',
    instruments: ['Jazz brushes'],
    library: 'Big Rusty Drums',
    author: 'Karoryfer Samplelabs',
    ...CC0,
    sourceUrl: 'https://github.com/sfzinstruments/karoryfer.big-rusty-drums',
    attributionRequired: false,
  },
  {
    id: 'ir/hall',
    instruments: ['Hall reverb'],
    library: 'Kajahdus, Konsa set (Helsinki Conservatory of Music)',
    author: 'lehtoroni',
    ...CC0,
    sourceUrl: 'https://github.com/lehtoroni/kajahdus',
    attributionRequired: false,
  },
]

export interface CodeCredit {
  name: string
  licence: string
  url: string
}

export const CODE_CREDITS: CodeCredit[] = [
  { name: 'React', licence: 'MIT', url: 'https://react.dev/' },
  { name: 'Mantine', licence: 'MIT', url: 'https://mantine.dev/' },
  { name: 'Tabler Icons', licence: 'MIT', url: 'https://tabler.io/icons' },
]
