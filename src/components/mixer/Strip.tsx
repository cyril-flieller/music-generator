import type { Bus } from '../../audio'
import { useMix } from '../useMixer'
import {
  ChannelButtons,
  ChannelDb,
  ChannelFader,
  ChannelName,
  ChannelPan,
  ClearSolo,
  MasterDb,
  MasterFader,
  MasterMute,
  MixerMenu,
  PanReadout,
  SlotButtons,
} from './controls'
import { Meter } from './Meter'
import { useChannel } from './useChannel'
import { clsx } from '../../util/clsx'

interface StripProps {
  bus: Bus
  label: string
  selected: boolean
  playing: boolean
  // The slot of this channel that the panel shows, null for none.
  slot: number | null
  onSelect: (bus: Bus) => void
  onPick: (bus: Bus, slot: number) => void
}

// A vertical channel of the desktop dock. A click on its body selects the channel, a slot button opens that effect.
export function Strip({ bus, label, selected, playing, slot, onSelect, onPick }: StripProps) {
  const { channel } = useChannel(bus)
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('mx-strip', selected && 'selected', channel.muted && 'muted')}
      data-bus={bus}
      data-playing={playing || undefined}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button, [role="slider"]')) onSelect(bus)
      }}
    >
      <ChannelName bus={bus} label={label} playing={playing} />
      <div className="mx-pan-row">
        <ChannelPan bus={bus} label={label} />
        <PanReadout bus={bus} />
      </div>
      <div className="mx-fader-row">
        <ChannelFader bus={bus} label={label} />
        <Meter target={bus} />
      </div>
      <ChannelDb bus={bus} />
      <div className="mx-buttons">
        <ChannelButtons bus={bus} label={label} />
      </div>
      <SlotButtons bus={bus} label={label} slot={slot} onPick={(i) => onPick(bus, i)} />
    </div>
  )
}

export function MasterStrip() {
  const mix = useMix()
  return (
    <div role="group" aria-label="Master" className={clsx('mx-strip master', mix.masterMuted && 'muted')}>
      <div className="mx-name">Master</div>
      <div className="mx-pan-row" aria-hidden="true" />
      <div className="mx-fader-row">
        <MasterFader />
        <Meter target="master" clip />
      </div>
      <MasterDb />
      <div className="mx-buttons">
        <MasterMute />
        <MixerMenu />
      </div>
      <div className="mx-clear">
        <ClearSolo />
      </div>
    </div>
  )
}
