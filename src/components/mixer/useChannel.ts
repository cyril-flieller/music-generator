import { channelOf, type Bus } from '../../audio'
import { useMix, useSolo } from '../useMixer'

export const useChannel = (bus: Bus) => {
  const mix = useMix()
  const channel = mix.channels[bus] ?? channelOf(bus)
  const soloed = useSolo().has(bus)
  return { channel, soloed }
}
