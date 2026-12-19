import { ActionIcon, Button, Group, Paper, SimpleGrid, Slider, Stack, Text, Tooltip } from '@mantine/core'
import { IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { useMediaQuery } from '@mantine/hooks'
import { useState } from 'react'
import {
  BUSES,
  channelOf,
  getMix,
  resetMix,
  setChannel,
  setMaster,
  trackBus,
  type Bus,
  type Channel,
  type FixedBus,
} from '../audio'

const LABELS: Record<FixedBus, string> = { chords: 'Chords', bass: 'Bass', drums: 'Drums', melody: 'Improv' }

const EFFECTS: { key: 'compression' | 'drive' | 'chorus' | 'delay' | 'reverb'; label: string }[] = [
  { key: 'compression', label: 'Comp' },
  { key: 'drive', label: 'Drive' },
  { key: 'chorus', label: 'Chorus' },
  { key: 'delay', label: 'Delay' },
  { key: 'reverb', label: 'Reverb' },
]

const percent = (v: number) => `${Math.round(v * 100)}%`

function MuteButton({ label, muted, onToggle }: { label: string; muted: boolean; onToggle: () => void }) {
  return (
    <Tooltip label={muted ? `Unmute ${label}` : `Mute ${label}`} openDelay={300}>
      <ActionIcon
        size="sm"
        variant={muted ? 'filled' : 'subtle'}
        color={muted ? 'red' : 'gray'}
        aria-label={`Mute ${label}`}
        aria-pressed={muted}
        onClick={onToggle}
      >
        {muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}
      </ActionIcon>
    </Tooltip>
  )
}

function Volume({
  label,
  value,
  muted,
  onChange,
  touch,
}: {
  label: string
  value: number
  muted: boolean
  onChange: (v: number) => void
  touch: boolean
}) {
  return (
    <Slider
      color={muted ? 'gray' : 'violet'}
      size={touch ? 'lg' : 'md'}
      thumbSize={touch ? 26 : undefined}
      min={0}
      max={1.5}
      step={0.01}
      value={value}
      label={percent}
      aria-label={`${label} volume`}
      onChange={onChange}
    />
  )
}

export interface MixerTrack {
  id: number
  name: string
}

export function Mixer({ tracks }: { tracks: MixerTrack[] }) {
  const touch = useMediaQuery('(max-width: 48em), (pointer: coarse)') ?? false
  const [mix, setLocal] = useState(getMix)
  const refresh = () => setLocal(getMix())
  const channel = (bus: Bus, next: Partial<Channel>) => {
    setChannel(bus, next)
    refresh()
  }
  const master = (next: Parameters<typeof setMaster>[0]) => {
    setMaster(next)
    refresh()
  }

  return (
    <SimpleGrid cols={{ base: 1, xs: 2, sm: 3, lg: 6 }} spacing="sm" pt="md" className="mixer">
      <Paper withBorder radius="md" p="xs">
        <Stack gap={6}>
          <Group justify="space-between" wrap="nowrap">
            <Text fz="sm" fw={700}>
              Master
            </Text>
            <MuteButton
              label="master"
              muted={mix.masterMuted}
              onToggle={() => master({ masterMuted: !mix.masterMuted })}
            />
          </Group>
          <Volume
            touch={touch}
            label="Master"
            value={mix.master}
            muted={mix.masterMuted}
            onChange={(v) => master({ master: v })}
          />
          <Button
            size="compact-xs"
            variant="subtle"
            color="gray"
            mt={4}
            onClick={() => {
              resetMix()
              refresh()
            }}
          >
            Reset mixer
          </Button>
        </Stack>
      </Paper>
      {[
        ...BUSES.map((bus): [Bus, string] => [bus, LABELS[bus]]),
        ...tracks.map((t): [Bus, string] => [trackBus(t.id), t.name || 'Track']),
      ].map(([bus, label]) => {
        const c = mix.channels[bus] ?? channelOf(bus)
        return (
          <Paper key={bus} withBorder radius="md" p="xs" className={c.muted ? 'mixer-muted' : ''}>
            <Stack gap={6}>
              <Group justify="space-between" wrap="nowrap">
                <Text fz="sm" fw={600}>
                  {label}
                </Text>
                <MuteButton label={label} muted={c.muted} onToggle={() => channel(bus, { muted: !c.muted })} />
              </Group>
              <Volume
                touch={touch}
                label={label}
                value={c.volume}
                muted={c.muted}
                onChange={(v) => channel(bus, { volume: v })}
              />
              <SimpleGrid cols={touch ? 1 : 5} spacing={6} verticalSpacing={touch ? 14 : 6}>
                {EFFECTS.map((e) => (
                  <Stack key={e.key} gap={2} className={touch ? 'mixer-effect-row' : undefined}>
                    <Text fz={touch ? 'xs' : 10} c="dimmed" fw={600} w={touch ? 64 : undefined}>
                      {e.label}
                    </Text>
                    <Slider
                      flex={touch ? 1 : undefined}
                      size={touch ? 'md' : 'xs'}
                      thumbSize={touch ? 22 : undefined}
                      color="gray"
                      min={0}
                      max={1}
                      step={0.01}
                      value={c[e.key]}
                      label={percent}
                      aria-label={`${label} ${e.label.toLowerCase()}`}
                      onChange={(v) => channel(bus, { [e.key]: v })}
                    />
                  </Stack>
                ))}
              </SimpleGrid>
            </Stack>
          </Paper>
        )
      })}
    </SimpleGrid>
  )
}
