import { ActionIcon, Button, Group, Paper, SimpleGrid, Slider, Stack, Text, Tooltip } from '@mantine/core'
import { IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { useState } from 'react'
import { BUSES, getMix, resetMix, setChannel, setMaster, type Bus, type Channel } from '../audio'

const LABELS: Record<Bus, string> = { chords: 'Chords', bass: 'Bass', drums: 'Drums', melody: 'Improv' }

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
}: {
  label: string
  value: number
  muted: boolean
  onChange: (v: number) => void
}) {
  return (
    <Slider
      color={muted ? 'gray' : 'violet'}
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

export function Mixer() {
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
    <SimpleGrid cols={{ base: 2, sm: 3, lg: 5 }} spacing="sm" pt="md" className="mixer">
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
          <Volume label="Master" value={mix.master} muted={mix.masterMuted} onChange={(v) => master({ master: v })} />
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
      {BUSES.map((bus) => {
        const c = mix.channels[bus]
        return (
          <Paper key={bus} withBorder radius="md" p="xs" className={c.muted ? 'mixer-muted' : ''}>
            <Stack gap={6}>
              <Group justify="space-between" wrap="nowrap">
                <Text fz="sm" fw={600}>
                  {LABELS[bus]}
                </Text>
                <MuteButton label={LABELS[bus]} muted={c.muted} onToggle={() => channel(bus, { muted: !c.muted })} />
              </Group>
              <Volume
                label={LABELS[bus]}
                value={c.volume}
                muted={c.muted}
                onChange={(v) => channel(bus, { volume: v })}
              />
              <SimpleGrid cols={5} spacing={6}>
                {EFFECTS.map((e) => (
                  <Stack key={e.key} gap={2}>
                    <Text fz={10} c="dimmed" fw={600}>
                      {e.label}
                    </Text>
                    <Slider
                      size="xs"
                      color="gray"
                      min={0}
                      max={1}
                      step={0.01}
                      value={c[e.key]}
                      label={percent}
                      aria-label={`${LABELS[bus]} ${e.label.toLowerCase()}`}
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
