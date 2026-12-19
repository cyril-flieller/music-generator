import {
  IconArrowsMinimize,
  IconCircles,
  IconFilter,
  IconFlame,
  IconHistory,
  IconRipple,
  IconWaveSine,
  type Icon,
} from '@tabler/icons-react'
import { FX_PRESETS, FX_SPEC, type FxSlot, type FxType } from '../../audio'

export const FX_ICONS: Record<FxType, Icon> = {
  compressor: IconArrowsMinimize,
  drive: IconFlame,
  chorus: IconCircles,
  delay: IconHistory,
  filter: IconFilter,
  tremolo: IconWaveSine,
  reverb: IconRipple,
}

export const fxName = (type: FxType) => FX_SPEC[type].label

// The preset whose values the slot still holds, if any.
export function presetOf(slot: FxSlot): string | null {
  const params = slot.params as Record<string, unknown>
  const found = FX_PRESETS[slot.type].find((p) =>
    Object.entries(p.params as Record<string, unknown>).every(([k, v]) => params[k] === v),
  )
  return found?.name ?? null
}

// The tooltip of a slot button: type, preset if any, state.
export function slotSummary(slot: FxSlot): string {
  const preset = presetOf(slot)
  return [fxName(slot.type), preset, slot.on ? 'On' : 'Bypassed'].filter(Boolean).join(', ')
}

// The slot a button stands for: empty slots all lead to the first empty position, where an effect would be added.
export const slotAt = (slot: number, fx: readonly FxSlot[]) => Math.min(slot, fx.length)
