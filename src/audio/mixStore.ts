import { createSignal } from '../util/signal'
import {
  BUSES,
  DEFAULT_MIX,
  TRACK_CHANNEL,
  addFx,
  applyFxPreset,
  isTrackBus,
  moveFx,
  patchFxParams,
  removeFx,
  retypeFx,
  toggleFx,
  type Bus,
  type Channel,
  type FxSlot,
  type FxType,
  type Mix,
} from './fx'

const mix = createSignal<Mix>(structuredClone(DEFAULT_MIX))
const solo = createSignal<ReadonlySet<Bus>>(new Set())

let depth = 0
let staged: Mix | null = null

export const getMix = (): Mix => staged ?? mix.get()
export const subscribeMix = mix.subscribe

export const channelOf = (bus: Bus): Channel => getMix().channels[bus] ?? TRACK_CHANNEL

export const commitMix = (next: Mix) => {
  if (depth > 0) staged = next
  else mix.set(next)
}

// Groups several changes into one graph update and one notification.
export function batchMix(fn: () => void) {
  depth++
  try {
    fn()
  } finally {
    if (--depth === 0 && staged) {
      const next = staged
      staged = null
      mix.set(next)
    }
  }
}

// Solo is session-only: it is not part of the mix, it is never saved and an undo does not touch it. A soloed
// channel plays even if it is muted, every other channel is silent while at least one is soloed.
export const getSolo = (): ReadonlySet<Bus> => solo.get()
export const subscribeSolo = solo.subscribe

export function setSolo(bus: Bus, on: boolean) {
  if (solo.get().has(bus) === on) return
  const next = new Set(solo.get())
  if (on) next.add(bus)
  else next.delete(bus)
  solo.set(next)
}

export function clearSolo() {
  if (solo.get().size > 0) solo.set(new Set())
}

export const isAudible = (bus: Bus, channel: Channel) => {
  const soloed = solo.get()
  return soloed.size > 0 ? soloed.has(bus) : !channel.muted
}

export function setMaster(next: Partial<Pick<Mix, 'master' | 'masterMuted'>>) {
  commitMix({ ...getMix(), ...next })
}

export function setChannel(bus: Bus, next: Partial<Channel>) {
  const current = getMix()
  commitMix({ ...current, channels: { ...current.channels, [bus]: { ...channelOf(bus), ...next } } })
}

export function removeChannel(bus: Bus) {
  const { [bus]: removed, ...channels } = getMix().channels
  if (removed) commitMix({ ...getMix(), channels: channels as Mix['channels'] })
}

// A mix with every fixed bus present, falling back to the defaults, and the track channels it carries.
export function completeMix(next: Mix): Mix {
  const channels = {} as Mix['channels']
  for (const bus of BUSES) channels[bus] = structuredClone(next.channels[bus] ?? DEFAULT_MIX.channels[bus])
  for (const [bus, channel] of Object.entries(next.channels) as [Bus, Channel | undefined][]) {
    if (isTrackBus(bus) && channel) channels[bus] = structuredClone(channel)
  }
  return { master: next.master, masterMuted: next.masterMuted, channels }
}

function editFx(bus: Bus, edit: (fx: FxSlot[]) => FxSlot[]) {
  const before = channelOf(bus).fx
  const fx = edit(before)
  if (fx !== before && JSON.stringify(fx) !== JSON.stringify(before)) setChannel(bus, { fx })
}

// Returns the id of the new slot, or null when the channel is full or already has a reverb.
export function addEffect(bus: Bus, type: FxType, params?: unknown): number | null {
  const before = channelOf(bus).fx
  const fx = addFx(before, type, params)
  if (fx === before) return null
  setChannel(bus, { fx })
  return fx[fx.length - 1].id
}

export const removeEffect = (bus: Bus, id: number) => editFx(bus, (fx) => removeFx(fx, id))
export const moveEffect = (bus: Bus, id: number, to: number) => editFx(bus, (fx) => moveFx(fx, id, to))
export const setEffectOn = (bus: Bus, id: number, on: boolean) => editFx(bus, (fx) => toggleFx(fx, id, on))
export const setEffectParams = (bus: Bus, id: number, patch: Record<string, unknown>) =>
  editFx(bus, (fx) => patchFxParams(fx, id, patch))
export const changeEffectType = (bus: Bus, id: number, type: FxType) => editFx(bus, (fx) => retypeFx(fx, id, type))
export const applyEffectPreset = (bus: Bus, id: number, name: string) =>
  editFx(bus, (fx) => applyFxPreset(fx, id, name))

export function resetMix() {
  clearSolo()
  commitMix(structuredClone(DEFAULT_MIX))
}
