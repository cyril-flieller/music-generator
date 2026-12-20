import type { MantineGradient } from '@mantine/core'

// The colour roles of the small buttons. A play button looks the same everywhere, layout controls stay discreet, tools
// are very light blue, stronger when on, a toggle that mutes something is neutral and only what destroys something is red.
// Violet is left to what plays.
export type ButtonTone = 'action' | 'layout' | 'transport' | 'danger' | 'neutral'

const TRANSPORT_PLAY = { variant: 'gradient', gradient: { from: 'teal.6', to: 'green.5', deg: 120 } } as const
const TRANSPORT_STOP = { variant: 'filled', color: 'dark' } as const
// A tool is a very light blue tile at rest and a stronger blue when on: the tokens are in tools.css.
const ACTION_REST = { variant: 'light', color: 'action' } as const
const ACTION_ON = { variant: 'filled', color: 'action' } as const

// Which look a tone has, and how it changes when the button is on.
interface ToneLook {
  variant: string
  color?: string
  gradient?: MantineGradient
}

export function toneLook(tone: ButtonTone, on: boolean): ToneLook {
  switch (tone) {
    case 'transport':
      return on ? TRANSPORT_STOP : TRANSPORT_PLAY
    case 'layout':
      return { variant: on ? 'light' : 'subtle', color: 'gray' }
    case 'neutral':
      return { variant: on ? 'filled' : 'light', color: 'dark' }
    case 'danger':
      return { variant: on ? 'filled' : 'light', color: 'red' }
    default:
      return on ? ACTION_ON : ACTION_REST
  }
}
