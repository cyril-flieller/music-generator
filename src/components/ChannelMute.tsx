import { IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { channelOf, type Bus } from '../audio'
import { ToolButton } from './ToolButton'
import { mixer, useMix } from './useMixer'

interface MuteButtonProps {
  label: string
  muted: boolean
  onToggle: () => void
}

export function MuteButton({ label, muted, onToggle }: MuteButtonProps) {
  return (
    <ToolButton
      label={`Mute ${label}`}
      tip={muted ? `Unmute ${label}` : `Mute ${label}`}
      icon={muted ? IconVolumeOff : IconVolume}
      pressed={muted}
      tone="neutral"
      onClick={onToggle}
    />
  )
}

export function ChannelMute({ bus, label }: { bus: Bus; label: string }) {
  const mix = useMix()
  const muted = (mix.channels[bus] ?? channelOf(bus)).muted
  return <MuteButton label={label} muted={muted} onToggle={() => mixer.channel(bus, { muted: !muted })} />
}
