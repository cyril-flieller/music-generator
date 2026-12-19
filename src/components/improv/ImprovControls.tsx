import { Button, Chip, Group, Input, SegmentedControl, Switch, Tooltip } from '@mantine/core'
import { IconMetronome, IconTimeline } from '@tabler/icons-react'
import { MELODY_SOUNDS } from '../../audio'
import { ARP_PATTERNS } from '../../theory/arpeggio'
import type { Chord } from '../../theory/chords'
import { IMPROV_RHYTHMS } from '../../theory/improvLine'
import { STRING_SET_LABELS, type Follow, type NeckMode, type TriadView } from '../../theory/improvNeck'
import { positionLabel, type PositionShape, type PositionSystem } from '../../theory/neck'
import { MoreMenu } from '../MoreMenu'
import type { SceneMelody } from '../../song/types'
import { OptionSelect } from '../OptionSelect'
import { namedOptions } from '../selectData'

interface Props {
  chords: Chord[]
  index: number
  options: SceneMelody
  neckMode: NeckMode
  arpId: string
  piano: boolean
  hasPenta: boolean
  keyPositions: PositionShape[]
  positionSystem: PositionSystem
  positionIndex: number
  onChange: (patch: Partial<SceneMelody>) => void
  onSelect: (index: number) => void
  onGenerate: () => void
}

export function ImprovControls({
  chords,
  index,
  options,
  neckMode,
  arpId,
  piano,
  hasPenta,
  keyPositions,
  positionSystem,
  positionIndex,
  onChange,
  onSelect,
  onGenerate,
}: Props) {
  const { sound, rate, penta, follow, stringSets, triadView, context } = options
  return (
    <>
      <Group gap="sm" wrap="wrap" justify="flex-end">
        <SegmentedControl
          size="xs"
          radius="md"
          value={String(index)}
          onChange={(v) => onSelect(Number(v))}
          data={chords.map((c, i) => ({ value: String(i), label: c.symbol }))}
        />
        <OptionSelect
          w={200}
          size="xs"
          aria-label="Play pattern"
          data={[...new Set(Object.values(ARP_PATTERNS).map((a) => a.group))].map((group) => ({
            group,
            items: Object.entries(ARP_PATTERNS)
              .filter(([, a]) => a.group === group)
              .map(([value, a]) => ({
                value,
                label: a.name,
                disabled: a.kind === (neckMode === 'triads' ? 'line' : 'inversions'),
              })),
          }))}
          value={arpId}
          onChange={(v) => onChange({ arp: v })}
        />
        <Tooltip label="Write what Play would play into a new piano roll" openDelay={300}>
          <Button
            size="xs"
            variant="light"
            color="violet"
            leftSection={<IconTimeline size={14} />}
            onClick={onGenerate}
          >
            Generate melody
          </Button>
        </Tooltip>
      </Group>
      <MoreMenu width={340}>
        <OptionSelect
          label="Melody sound"
          size="xs"
          inMenu
          data={namedOptions(MELODY_SOUNDS)}
          value={sound}
          onChange={(v) => onChange({ sound: v })}
        />
        <OptionSelect
          label="Melody rhythm"
          size="xs"
          inMenu
          leftSection={<IconMetronome size={14} />}
          data={namedOptions(IMPROV_RHYTHMS)}
          value={rate}
          onChange={(v) => onChange({ rate: v })}
        />
        <Input.Wrapper label="Scale" size="xs">
          <SegmentedControl
            fullWidth
            size="xs"
            radius="md"
            value={penta && (hasPenta || follow === 'chord') ? 'penta' : 'full'}
            onChange={(v) => onChange({ penta: v === 'penta' })}
            data={[
              { value: 'full', label: 'Full scale' },
              { value: 'penta', label: 'Pentatonic', disabled: !hasPenta && follow === 'key' },
            ]}
          />
        </Input.Wrapper>
        <Input.Wrapper label="Follows" size="xs">
          <SegmentedControl
            fullWidth
            size="xs"
            radius="md"
            value={follow}
            onChange={(v) => onChange({ follow: v as Follow })}
            disabled={neckMode === 'triads'}
            data={[
              { value: 'key', label: 'Key scale' },
              { value: 'chord', label: 'Scale per chord' },
            ]}
          />
        </Input.Wrapper>
        <Input.Wrapper label="Neck view" size="xs">
          <SegmentedControl
            fullWidth
            size="xs"
            radius="md"
            value={neckMode}
            onChange={(v) => onChange({ neckMode: v as NeckMode })}
            data={[
              { value: 'scale', label: 'Scale + chord' },
              { value: 'positions', label: 'Positions', disabled: piano },
              { value: 'triads', label: 'Triads' },
            ]}
          />
        </Input.Wrapper>
        {!piano && neckMode === 'positions' && (
          <>
            <OptionSelect
              label="Position"
              size="xs"
              inMenu
              data={keyPositions.map((p, i) => ({
                value: String(i),
                label: positionLabel(p, positionSystem),
                disabled: !p.available,
              }))}
              value={String(positionIndex)}
              onChange={(v) => onChange({ position: Number(v) })}
            />
            <Switch
              size="xs"
              label="Show the rest of the scale"
              checked={context}
              onChange={(e) => onChange({ context: e.currentTarget.checked })}
            />
          </>
        )}
        {!piano && neckMode === 'triads' && (
          <>
            <Input.Wrapper label="String sets" size="xs">
              <Chip.Group
                multiple
                value={stringSets.map(String)}
                onChange={(v) => v.length > 0 && onChange({ stringSets: v.map(Number).sort() })}
              >
                <Group gap={4} wrap="wrap">
                  {STRING_SET_LABELS.map((label, i) => (
                    <Chip
                      key={i}
                      value={String(i)}
                      size="xs"
                      radius="sm"
                      color="violet"
                      variant="light"
                      className="string-chip"
                    >
                      {label}
                    </Chip>
                  ))}
                </Group>
              </Chip.Group>
            </Input.Wrapper>
            <Input.Wrapper label="Show" size="xs">
              <SegmentedControl
                fullWidth
                size="xs"
                radius="md"
                value={triadView}
                onChange={(v) => onChange({ triadView: v as TriadView })}
                data={[
                  { value: 'current', label: 'Current chord' },
                  { value: 'all', label: 'All chords' },
                ]}
              />
            </Input.Wrapper>
          </>
        )}
      </MoreMenu>
    </>
  )
}
