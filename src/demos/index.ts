import type { Song } from '../song/types'
import { canon } from './canon'
import { gnossienne } from './gnossienne'
import { fourSeasons } from './fourSeasons'
import { greensleeves } from './greensleeves'
import { gymnopedie } from './gymnopedie'
import { korobeiniki } from './korobeiniki'
import { michao } from './michao'
import { mountainKing } from './mountainKing'
import { nachtmusik } from './nachtmusik'
import { oldJoeClark } from './oldJoeClark'
import { promenade } from './promenade'
import { symphony40 } from './symphony40'
import { triMartolod } from './triMartolod'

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
  { id: 'greensleeves', name: 'Greensleeves', build: greensleeves },
  { id: 'gymnopedie', name: 'Gymnopedie No. 1', build: gymnopedie },
  { id: 'gnossienne', name: 'Gnossienne No. 1', build: gnossienne },
  { id: 'four-seasons', name: 'The Four Seasons', build: fourSeasons },
  { id: 'nachtmusik', name: 'Eine kleine Nachtmusik', build: nachtmusik },
  { id: 'symphony-40', name: 'Symphony No. 40', build: symphony40 },
  { id: 'promenade', name: 'Promenade', build: promenade },
  { id: 'michao', name: 'La jument de Michao', build: michao },
  { id: 'tri-martolod', name: 'Tri Martolod', build: triMartolod },
  { id: 'old-joe-clark', name: 'Old Joe Clark', build: oldJoeClark },
]
