import type { Bus } from '../../audio'
import { useMix } from '../useMixer'
import {
  ChannelButtons,
  ChannelDb,
  ChannelFader,
  ChannelName,
  MasterDb,
  MasterFader,
  MasterMute,
  SlotButtons,
} from './controls'
import { Meter } from './Meter'
import { useChannel } from './useChannel'
import { clsx } from '../../util/clsx'

interface RowProps {
  bus: Bus
  label: string
  playing: boolean
  onPick: (bus: Bus, slot: number) => void
}

// A channel of the phone list: name and level, mute and solo on top, the fader and the four effect slots below it.
export function Row({ bus, label, playing, onPick }: RowProps) {
  const { channel } = useChannel(bus)
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('mx-row', channel.muted && 'muted')}
      data-bus={bus}
      data-playing={playing || undefined}
    >
      <div className="mx-row-top">
        <ChannelName bus={bus} label={label} playing={playing} />
        <ChannelDb bus={bus} />
        <ChannelButtons bus={bus} label={label} />
      </div>
      <div className="mx-row-main">
        <div className="mx-row-level">
          <ChannelFader bus={bus} label={label} orientation="horizontal" />
          <Meter target={bus} orientation="horizontal" />
        </div>
        <SlotButtons bus={bus} label={label} slot={null} size="lg" onPick={(i) => onPick(bus, i)} />
      </div>
    </div>
  )
}

export function MasterRow() {
  const mix = useMix()
  return (
    <div role="group" aria-label="Master" className={clsx('mx-row master', mix.masterMuted && 'muted')}>
      <div className="mx-row-top">
        <div className="mx-name">Master</div>
        <MasterDb />
        <MasterMute />
      </div>
      <div className="mx-row-main">
        <div className="mx-row-level">
          <MasterFader orientation="horizontal" />
          <Meter target="master" orientation="horizontal" clip />
        </div>
      </div>
    </div>
  )
}
