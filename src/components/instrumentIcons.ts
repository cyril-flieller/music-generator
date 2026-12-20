import { createReactComponent } from '@tabler/icons-react'

type IconNode = Parameters<typeof createReactComponent>[3]

const paths = (...d: string[]): IconNode => d.map((path, i) => ['path', { d: path, key: `svg-${i}` }])

// The instruments Tabler does not draw, on its grid: 24px, 2px stroke, round caps and joins, no fill.

// The headstock of a Fender Precision Bass, traced from a front photo: the bass side swells out toward the top, the
// tip is rounded, the four round tuning pegs sit along the bass edge and the nut closes the outline at the bottom.
export const IconBassHeadstock = createReactComponent(
  'outline',
  'bass-headstock',
  'BassHeadstock',
  paths(
    'M11.6 22C11.37 21.92 10.6 21.75 10.2 21.5C9.8 21.25 9.4 20.85 9.2 20.5C9 20.15 8.97 20.03 9 19.4C9.03 18.77 9.22 17.7 9.4 16.7C9.58 15.7 9.82 14.5 10.1 13.4C10.38 12.3 10.73 11.2 11.1 10.1C11.47 9 11.93 7.77 12.3 6.8C12.67 5.83 13.02 4.93 13.3 4.3C13.58 3.67 13.67 3.37 14 3C14.33 2.63 14.8 2.2 15.3 2.1C15.8 2 16.53 2.1 17 2.4C17.47 2.7 17.95 3.33 18.1 3.9C18.25 4.47 18.1 5.28 17.9 5.8C17.7 6.32 17.13 6.57 16.9 7C16.67 7.43 16.52 7.75 16.5 8.4C16.48 9.05 16.65 10.02 16.8 10.9C16.95 11.78 17.18 12.75 17.4 13.7C17.62 14.65 17.98 15.92 18.1 16.6C18.22 17.28 18.18 17.4 18.1 17.8C18.02 18.2 17.85 18.62 17.6 19C17.35 19.38 16.88 19.77 16.6 20.1C16.32 20.43 16.07 20.68 15.9 21C15.73 21.32 15.65 21.83 15.6 22z',
    'M13.08 4.8h-2.9M11.64 8.6h-2.9M10.37 12.4h-2.9M9.49 16.2h-2.9',
    'M9.38 4.8a0.7 0.7 0 1 0 1.4 0a0.7 0.7 0 1 0 -1.4 0M7.94 8.6a0.7 0.7 0 1 0 1.4 0a0.7 0.7 0 1 0 -1.4 0M6.67 12.4a0.7 0.7 0 1 0 1.4 0a0.7 0.7 0 1 0 -1.4 0M5.79 16.2a0.7 0.7 0 1 0 1.4 0a0.7 0.7 0 1 0 -1.4 0',
  ),
)

// A snare drum with its two sticks.
export const IconSnareDrum = createReactComponent(
  'outline',
  'snare-drum',
  'SnareDrum',
  paths('M4 12a8 3 0 1 0 16 0a8 3 0 1 0 -16 0', 'M4 12v5c0 1.7 3.6 3 8 3s8 -1.3 8 -3v-5', 'M7 3l5 7', 'M17 3l-5 7'),
)

// A piano roll: the keys down the left, the notes as bars of different lengths.
export const IconPianoRoll = createReactComponent(
  'outline',
  'piano-roll',
  'PianoRoll',
  paths(
    'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-12a1 1 0 0 1 1 -1',
    'M8 5v14',
    'M3 9h3M3 15h3',
    'M11 8.5h4',
    'M13 12h5',
    'M11 15.5h3',
  ),
)
