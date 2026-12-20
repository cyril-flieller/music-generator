import type { Song } from '../song/types'
import { canon } from './canon'
import { gymnopedie } from './gymnopedie'
import { korobeiniki } from './korobeiniki'
import { mountainKing } from './mountainKing'
import { risingSun } from './risingSun'

export interface Demo {
  id: string
  name: string
  build: () => Song
}

// Public domain tunes, arranged as full songs to load and take apart.
export const DEMOS: Demo[] = [
  { id: 'korobeiniki', name: 'Korobeiniki', build: korobeiniki },
  { id: 'mountain-king', name: 'In the Hall of the Mountain King', build: mountainKing },
  { id: 'canon', name: 'Canon in D', build: canon },
  { id: 'rising-sun', name: 'House of the Rising Sun', build: risingSun },
  { id: 'gymnopedie', name: 'Gymnopedie No. 1', build: gymnopedie },
]
