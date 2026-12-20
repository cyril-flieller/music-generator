import { Button, Group, Menu, SegmentedControl, Switch, Text } from '@mantine/core'
import { IconArrowLeft, IconArrowRight, IconTrash, IconWand } from '@tabler/icons-react'
import {
  FX_PRESETS,
  FX_SPEC,
  MAX_FX,
  type Bus,
  type EnumParam,
  type FxSlot,
  type FxType,
  type NumberParam,
} from '../../audio'
import { hasReverb } from '../../audio/fx'
import { ToolButton } from '../ToolButton'
import { mixer, writer } from '../useMixer'
import { FX_GROUPS, FX_ICONS, fxName, slotAt } from './fxView'
import { TrackSlider } from './TrackSlider'
import { useChannel } from './useChannel'
import { formatParam, paramScale } from './scales'
import { OptionSelect } from '../OptionSelect'
import { useOverlayState } from '../../hooks/useOverlay'
import { clsx } from '../../util/clsx'

function NumberControl({ bus, slot, name, spec }: { bus: Bus; slot: FxSlot; name: string; spec: NumberParam }) {
  const value = Number((slot.params as Record<string, unknown>)[name])
  const scale = paramScale(spec)
  const set = (v: number, drag: boolean) => writer(drag).effectParams(bus, slot.id, { [name]: v })
  return (
    <div className="mx-param">
      <div className="mx-param-head">
        <span>{spec.label}</span>
        <span className="mx-param-value">{formatParam(spec, value)}</span>
      </div>
      <TrackSlider
        scale={scale}
        value={value}
        label={spec.label}
        valueText={formatParam(spec, value)}
        fill="start"
        onChange={set}
        onReset={() => mixer.effectParams(bus, slot.id, { [name]: spec.default })}
      />
    </div>
  )
}

function EnumControl({ bus, slot, name, spec }: { bus: Bus; slot: FxSlot; name: string; spec: EnumParam }) {
  const value = String((slot.params as Record<string, unknown>)[name])
  const set = (v: string) => mixer.effectParams(bus, slot.id, { [name]: v })
  return (
    <div className="mx-param">
      <div className="mx-param-head">
        <span>{spec.label}</span>
      </div>
      {spec.options.length <= 3 ? (
        <SegmentedControl
          fullWidth
          size="xs"
          aria-label={spec.label}
          value={value}
          onChange={set}
          data={spec.options.map((o) => ({ value: o.value, label: o.label }))}
        />
      ) : (
        <OptionSelect
          size="xs"
          aria-label={spec.label}
          value={value}
          onChange={set}
          data={spec.options.map((o) => ({ value: o.value, label: o.label }))}
        />
      )}
    </div>
  )
}

interface Props {
  bus: Bus
  label: string
  // The slot to edit. A position past the filled ones stands for the first free one.
  slot: number
  onSlot: (slot: number) => void
}

// The panel of one effect slot: the type, on or bypass, presets, position, and the params of the effect.
export function SlotPanel({ bus, label, slot: wanted, onSlot }: Props) {
  const { fx } = useChannel(bus).channel
  const [presets, setPresets] = useOverlayState()
  const index = slotAt(wanted, fx)
  const effect: FxSlot | undefined = fx[index]
  const name = effect ? fxName(effect.type) : 'effect'

  const choose = (value: string) => {
    const type = value as FxType
    if (effect) mixer.changeEffectType(bus, effect.id, type)
    else if (mixer.addEffect(bus, type) !== null) onSlot(fx.length)
  }

  const move = (to: number) => {
    if (!effect) return
    mixer.moveEffect(bus, effect.id, to)
    onSlot(to)
  }

  return (
    <section className="mx-panel" aria-label={`${label}, effect ${index + 1}`}>
      <div className="mx-panel-head">
        <Text fw={700} fz="sm" truncate>
          {label}
        </Text>
        <Text fz="xs" c="dimmed">
          Effect {index + 1} of {MAX_FX}
        </Text>
      </div>
      <OptionSelect
        size="sm"
        aria-label="Effect type"
        placeholder="Choose an effect"
        value={effect?.type ?? null}
        leftSection={effect ? <TypeIcon type={effect.type} /> : undefined}
        data={FX_GROUPS.map(({ group, types }) => ({
          group,
          items: types.map((t) => ({
            value: t,
            label: fxName(t),
            disabled: t === 'reverb' && effect?.type !== 'reverb' && hasReverb(fx),
          })),
        }))}
        renderOption={({ option }) => (
          <Group gap={8} wrap="nowrap">
            <TypeIcon type={option.value as FxType} />
            <span>{option.label}</span>
            {option.disabled && (
              <Text span fz="xs" c="dimmed">
                (already on this channel)
              </Text>
            )}
          </Group>
        )}
        onChange={choose}
      />
      {effect ? (
        <>
          <Group gap={6} wrap="nowrap" className="mx-panel-tools">
            <Switch
              size="sm"
              label={effect.on ? 'On' : 'Bypassed'}
              checked={effect.on}
              onChange={(e) => mixer.setEffectOn(bus, effect.id, e.currentTarget.checked)}
            />
            <span className="mx-spacer" />
            <Menu position="bottom-end" shadow="md" withinPortal opened={presets} onChange={setPresets}>
              <Menu.Target>
                <Button size="compact-sm" variant="light" leftSection={<IconWand size={14} />}>
                  Presets
                </Button>
              </Menu.Target>
              <Menu.Dropdown aria-label={`${name} presets`}>
                {FX_PRESETS[effect.type].map((p) => (
                  <Menu.Item key={p.name} onClick={() => mixer.applyEffectPreset(bus, effect.id, p.name)}>
                    {p.name}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
            <ToolButton
              label={`Move ${name} left`}
              icon={IconArrowLeft}
              tone="layout"
              disabled={index === 0}
              onClick={() => move(index - 1)}
            />
            <ToolButton
              label={`Move ${name} right`}
              icon={IconArrowRight}
              tone="layout"
              disabled={index === fx.length - 1}
              onClick={() => move(index + 1)}
            />
            <ToolButton
              label={`Remove ${name}`}
              icon={IconTrash}
              tone="danger"
              onClick={() => {
                mixer.removeEffect(bus, effect.id)
              }}
            />
          </Group>
          <div className={clsx('mx-params', !effect.on && 'bypassed')}>
            {(Object.entries(FX_SPEC[effect.type].params) as [string, NumberParam | EnumParam][]).map(([key, spec]) =>
              spec.kind === 'number' ? (
                <NumberControl key={key} bus={bus} slot={effect} name={key} spec={spec} />
              ) : (
                <EnumControl key={key} bus={bus} slot={effect} name={key} spec={spec} />
              ),
            )}
          </div>
        </>
      ) : (
        <Text fz="sm" c="dimmed" className="mx-empty">
          Empty slot. Pick an effect to add it to this channel.
        </Text>
      )}
    </section>
  )
}

function TypeIcon({ type }: { type: FxType }) {
  const Glyph = FX_ICONS[type]
  return <Glyph size={16} />
}
