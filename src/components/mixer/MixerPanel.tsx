import { Button, Collapse, Modal, Text, Tooltip } from '@mantine/core'
import { IconArrowLeft, IconChevronDown, IconPlayerPlayFilled, IconPlayerStopFilled } from '@tabler/icons-react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Bus } from '../../audio'
import type { PartId, Song } from '../../song/types'
import { usePanelSlot } from '../panelSlot'
import { ToolButton } from '../ToolButton'
import { channelInventory, playingBuses, type Inventory } from './channels'
import { ChannelPan, ClearSolo, MixerMenu, PanReadout, SlotButtons } from './controls'
import { MetersActive } from './meterActive'
import { MasterRow, Row } from './Row'
import { SlotPanel } from './SlotPanel'
import { MasterStrip, Strip } from './Strip'
import { OptionSelect } from '../OptionSelect'
import { useOverlay } from '../../hooks/useOverlay'
import './mixer.css'

export interface MixerTrackInfo {
  id: number
  name: string
}

export interface MixerTransport {
  playing: boolean
  onPlay: () => void
  onStop: () => void
}

interface Props {
  open: boolean
  compact: boolean
  page: 'scene' | 'song'
  modules: readonly string[]
  tracks: readonly MixerTrackInfo[]
  song: Pick<Song, 'parts' | 'scenes'>
  // The part the song is playing, null when it is not playing.
  playingPartId: PartId | null
  // The channel and the effect slot of the panel. A null slot leaves the panel empty.
  selected: Bus | null
  slot: number | null
  // Phone only: the panel replaces the list.
  inspecting: boolean
  onSelect: (bus: Bus | null, slot: number | null) => void
  onInspect: (on: boolean) => void
  onClose: () => void
  transport: MixerTransport
}

interface ViewProps {
  inventory: Inventory
  songPage: boolean
  playing: ReadonlySet<Bus>
  playingPartId: PartId | null
  selected: Bus | null
  label: string
}

const labelOf = (inventory: Inventory, bus: Bus | null) => inventory.all.find((e) => e.bus === bus)?.label ?? ''

function NowPlayingTag() {
  return (
    <Tooltip label="Now playing" openDelay={200}>
      <span className="mx-now-dot" role="img" aria-label="Now playing" />
    </Tooltip>
  )
}

function GroupHead({ label, playing }: { label: string | null; playing: boolean }) {
  return (
    <div className="mx-cluster-head">
      <span className="mx-cluster-name">{label ?? 'Instruments'}</span>
      {playing && <NowPlayingTag />}
    </div>
  )
}

function Dock({
  inventory,
  songPage,
  playing,
  playingPartId,
  selected,
  slot,
  label,
  onSelect,
}: ViewProps & { slot: number | null; onSelect: Props['onSelect'] }) {
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!selected) return
    const strip = [...(scroller.current?.querySelectorAll<HTMLElement>('[data-bus]') ?? [])].find(
      (el) => el.dataset.bus === selected,
    )
    strip?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [selected])
  return (
    <section aria-label="Mixer" className="mx-dock" data-song={songPage || undefined}>
      <div className="mx-strips" ref={scroller}>
        {inventory.groups.map((group, g) => (
          <div key={group.partId ?? `fixed-${g}`} className="mx-cluster">
            {songPage && (
              <GroupHead label={group.label} playing={group.partId !== null && group.partId === playingPartId} />
            )}
            <div className="mx-cluster-strips">
              {group.entries.map((e) => (
                <Strip
                  key={e.bus}
                  bus={e.bus}
                  label={e.label}
                  selected={e.bus === selected}
                  slot={e.bus === selected ? slot : null}
                  playing={playing.has(e.bus)}
                  onSelect={(bus) => onSelect(bus, bus === selected ? slot : null)}
                  onPick={onSelect}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <MasterStrip />
      <aside className="mx-side" aria-label="Effect">
        {selected && slot !== null ? (
          <SlotPanel bus={selected} label={label} slot={slot} onSlot={(next) => onSelect(selected, next)} />
        ) : (
          <Text fz="sm" c="dimmed" className="mx-empty">
            Pick an effect slot on a channel to edit it.
          </Text>
        )}
      </aside>
    </section>
  )
}

function ChannelList({
  inventory,
  songPage,
  playing,
  playingPartId,
  scrollRef,
  onPick,
}: Pick<ViewProps, 'inventory' | 'songPage' | 'playing' | 'playingPartId'> & {
  scrollRef: RefObject<number>
  onPick: (bus: Bus, slot: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = scrollRef.current
  }, [scrollRef])
  return (
    <div className="mx-list" ref={ref} onScroll={(e) => (scrollRef.current = e.currentTarget.scrollTop)}>
      {inventory.groups.map((group, g) => (
        <Fragment key={group.partId ?? `fixed-${g}`}>
          {songPage && (
            <GroupHead label={group.label} playing={group.partId !== null && group.partId === playingPartId} />
          )}
          {group.entries.map((e) => (
            <Row key={e.bus} bus={e.bus} label={e.label} playing={playing.has(e.bus)} onPick={onPick} />
          ))}
        </Fragment>
      ))}
    </div>
  )
}

function Sheet(props: Props & ViewProps) {
  const { inventory, selected, slot, inspecting, onSelect, onInspect, onClose, transport, label } = props
  const scroll = useRef(0)
  const inspect = inspecting && selected !== null
  return (
    <div className="mx-sheet">
      <header className="mx-sheet-head">
        <ToolButton label="Close mixer" icon={IconChevronDown} tone="layout" onClick={onClose} />
        <Text fw={700} className="mx-sheet-title">
          Mixer
        </Text>
        <span className="mx-spacer" />
        <ClearSolo />
        <MixerMenu />
        <ToolButton
          label={transport.playing ? 'Stop' : 'Play'}
          icon={transport.playing ? IconPlayerStopFilled : IconPlayerPlayFilled}
          tone="transport"
          active={transport.playing}
          onClick={transport.playing ? transport.onStop : transport.onPlay}
        />
      </header>
      {inspect ? (
        <div className="mx-sheet-body">
          <div className="mx-inspect-bar">
            <Button
              size="compact-md"
              variant="subtle"
              color="gray"
              leftSection={<IconArrowLeft size={16} />}
              onClick={() => onInspect(false)}
            >
              Back
            </Button>
            <OptionSelect
              aria-label="Channel"
              size="sm"
              value={selected}
              data={inventory.all.map((e) => ({ value: e.bus, label: e.label }))}
              onChange={(v) => onSelect(v as Bus, 0)}
            />
          </div>
          <div className="mx-inspect-scroll">
            <div className="mx-inspect-top">
              <span>Pan</span>
              <ChannelPan bus={selected} label={label} />
              <PanReadout bus={selected} />
              <span>Effects</span>
              <SlotButtons bus={selected} label={label} slot={slot} size="lg" onPick={(i) => onSelect(selected, i)} />
            </div>
            {slot !== null ? (
              <SlotPanel bus={selected} label={label} slot={slot} onSlot={(next) => onSelect(selected, next)} />
            ) : (
              <Text fz="sm" c="dimmed" className="mx-empty">
                Pick an effect slot to edit it.
              </Text>
            )}
          </div>
        </div>
      ) : (
        <div className="mx-sheet-body">
          <div className="mx-master-pin">
            <MasterRow />
          </div>
          <ChannelList
            inventory={inventory}
            songPage={props.songPage}
            playing={props.playing}
            playingPartId={props.playingPartId}
            scrollRef={scroll}
            onPick={(bus, i) => {
              onSelect(bus, i)
              onInspect(true)
            }}
          />
        </div>
      )}
    </div>
  )
}

export function MixerPanel(props: Props) {
  const { open, compact, page, modules, tracks, song, playingPartId, selected, slot, onSelect, onClose } = props
  const panelSlot = usePanelSlot()
  useOverlay(compact && open)
  const inventory = useMemo(() => channelInventory({ page, modules, tracks, song }), [page, modules, tracks, song])
  const playing = useMemo(() => playingBuses(song, page === 'song' ? playingPartId : null), [song, page, playingPartId])
  const current = inventory.all.some((e) => e.bus === selected) ? selected : null
  const view: ViewProps = {
    inventory,
    songPage: page === 'song',
    playing,
    playingPartId: page === 'song' ? playingPartId : null,
    selected: current,
    label: labelOf(inventory, current),
  }

  // The dock stays mounted while it folds away, then drops its content so no meter keeps running.
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  useEffect(() => {
    if (open) return
    const t = window.setTimeout(() => setMounted(false), 400)
    return () => window.clearTimeout(t)
  }, [open])

  if (compact) {
    return (
      <Modal.Root
        opened={open}
        onClose={onClose}
        fullScreen
        transitionProps={{ transition: 'slide-up', duration: 200 }}
      >
        <Modal.Overlay />
        <Modal.Content aria-label="Mixer" className="mx-modal">
          <Sheet {...props} {...view} />
        </Modal.Content>
      </Modal.Root>
    )
  }

  if (!panelSlot) return null
  return createPortal(
    <Collapse expanded={open}>
      <MetersActive value={open}>{mounted && <Dock {...view} slot={slot} onSelect={onSelect} />}</MetersActive>
    </Collapse>,
    panelSlot,
  )
}
