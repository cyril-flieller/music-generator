import { Button, Menu } from '@mantine/core'
import { IconDots, IconHeadphones, IconPlus, IconRestore } from '@tabler/icons-react'
import { useState } from 'react'
import { useOverlayState } from '../../hooks/useOverlay'
import { MAX_FX, type Bus } from '../../audio'
import { MuteButton } from '../ChannelMute'
import { ConfirmModal } from '../ConfirmModal'
import { ModuleGlyph } from '../moduleIcons'
import { kindOfBus } from '../moduleKinds'
import { ToolButton, type ToolSize } from '../ToolButton'
import { mixer, useMix, useSolo, writer } from '../useMixer'
import { Fader, TrackSlider } from './TrackSlider'
import { clsx } from '../../util/clsx'
import { FX_ICONS, slotAt, slotSummary } from './fxView'
import { useChannel } from './useChannel'
import { formatDb, formatPan, gainToDb, panScale } from './scales'

interface FaderProps {
  orientation?: 'horizontal' | 'vertical'
  className?: string
}

// The name of a channel, with a dot while its part plays.
export function ChannelName({ bus, label, playing }: { bus: Bus; label: string; playing: boolean }) {
  return (
    <div className="mx-name" title={label}>
      {playing && <span className="mx-now-dot" title="Now playing" />}
      <ModuleGlyph kind={kindOfBus(bus)} size={14} className="mx-name-icon" />
      <span>{label}</span>
    </div>
  )
}

export function ChannelFader({ bus, label, ...rest }: FaderProps & { bus: Bus; label: string }) {
  const { channel } = useChannel(bus)
  return (
    <Fader
      {...rest}
      label={label}
      gain={channel.volume}
      muted={channel.muted}
      onGain={(volume, drag) => writer(drag).channel(bus, { volume })}
    />
  )
}

export function MasterFader(props: FaderProps) {
  const mix = useMix()
  return (
    <Fader
      {...props}
      label="Master"
      gain={mix.master}
      muted={mix.masterMuted}
      onGain={(master, drag) => writer(drag).master({ master })}
    />
  )
}

export function DbReadout({ gain, className }: { gain: number; className?: string }) {
  return (
    <output className={className ?? 'mx-db'} aria-hidden="true">
      {formatDb(gainToDb(gain))}
    </output>
  )
}

export function ChannelDb({ bus }: { bus: Bus }) {
  return <DbReadout gain={useChannel(bus).channel.volume} />
}

export function MasterDb() {
  return <DbReadout gain={useMix().master} />
}

export function ChannelPan({ bus, label }: { bus: Bus; label: string }) {
  const { channel } = useChannel(bus)
  return (
    <TrackSlider
      scale={panScale}
      value={channel.pan}
      label={`${label} pan`}
      valueText={formatPan(channel.pan)}
      fill="center"
      marks={[{ value: 0, major: true }]}
      className="mx-pan"
      muted={channel.muted}
      onChange={(pan, drag) => writer(drag).channel(bus, { pan })}
      onReset={() => mixer.channel(bus, { pan: 0 })}
    />
  )
}

export function PanReadout({ bus }: { bus: Bus }) {
  return <span className="mx-pan-text">{formatPan(useChannel(bus).channel.pan)}</span>
}

export function ChannelButtons({ bus, label }: { bus: Bus; label: string }) {
  const { channel, soloed } = useChannel(bus)
  return (
    <>
      <MuteButton label={label} muted={channel.muted} onToggle={() => mixer.channel(bus, { muted: !channel.muted })} />
      <ToolButton
        label={`Solo ${label}`}
        tip={soloed ? `Unsolo ${label}` : `Solo ${label}`}
        icon={IconHeadphones}
        pressed={soloed}
        onClick={() => mixer.solo(bus, !soloed)}
      />
    </>
  )
}

export function MasterMute() {
  const mix = useMix()
  return (
    <MuteButton
      label="master"
      muted={mix.masterMuted}
      onToggle={() => mixer.master({ masterMuted: !mix.masterMuted })}
    />
  )
}

interface SlotButtonsProps {
  bus: Bus
  label: string
  // The slot the panel shows, null for none.
  slot: number | null
  onPick: (slot: number) => void
  size?: ToolSize
  className?: string
}

// One button per slot of the chain, in chain order: the icon of the effect, a plus for a free position.
export function SlotButtons({ bus, label, slot, onPick, size, className }: SlotButtonsProps) {
  const { fx } = useChannel(bus).channel
  const at = slot === null ? null : slotAt(slot, fx)
  return (
    <div role="group" aria-label={`${label} effect slots`} className={clsx('mx-fxbtns', className)}>
      {Array.from({ length: MAX_FX }, (_, i) => {
        const effect = fx[i]
        return (
          <ToolButton
            key={i}
            label={`Slot ${i + 1}: ${effect ? slotSummary(effect) : 'empty'}`}
            tip={effect ? slotSummary(effect) : 'Add an effect'}
            icon={effect ? FX_ICONS[effect.type] : IconPlus}
            tone={effect ? 'action' : 'layout'}
            size={size}
            pressed={at === i}
            className="mx-fxbtn"
            data-empty={effect ? undefined : true}
            data-bypassed={effect && !effect.on ? true : undefined}
            onClick={() => onPick(i)}
          />
        )
      })}
    </div>
  )
}

export function ClearSolo({ className }: { className?: string }) {
  const solo = useSolo()
  if (solo.size === 0) return null
  return (
    <Button size="compact-xs" variant="light" color="orange" className={className} onClick={mixer.clearSolo}>
      Clear solo
    </Button>
  )
}

export function MixerMenu() {
  const [confirm, setConfirm] = useState(false)
  const [menu, setMenu] = useOverlayState()
  return (
    <>
      <Menu position="top-end" shadow="md" withinPortal opened={menu} onChange={setMenu}>
        <Menu.Target>
          <ToolButton label="Mixer options" icon={IconDots} tone="layout" />
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconRestore size={14} />} onClick={() => setConfirm(true)}>
            Reset mixer
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <ConfirmModal
        opened={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={mixer.reset}
        title="Reset the mixer?"
        confirmLabel="Reset mixer"
        zIndex={400}
      >
        Volumes, pans, mutes and effects of every channel go back to their defaults. Solo is cleared.
      </ConfirmModal>
    </>
  )
}
