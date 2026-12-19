import { clsx } from '../../util/clsx'
import { ScrollArea, SegmentedControl, Stack, Text } from '@mantine/core'
import type { Chord } from '../../theory/chords'

interface Props {
  chords: Chord[]
  index: number
  // While it plays the control shows the chord under the playhead and cannot be moved.
  sounding: boolean
  onSelect: (index: number) => void
}

// Which chord the boards show while nothing plays. It belongs to the melody alone: the other modules never read it
// and playback never starts from it.
export function ChordInspect({ chords, index, sounding, onSelect }: Props) {
  return (
    <Stack gap={4} align="flex-end" className={clsx('chord-inspect', !sounding && 'pick')}>
      <Text fz="xs" fw={600} c="dimmed" component="span" id="inspect-chord-label">
        Inspect chord
      </Text>
      <ScrollArea type="auto" scrollbars="x" offsetScrollbars={false} maw="100%">
        <SegmentedControl
          size="xs"
          radius="md"
          aria-labelledby="inspect-chord-label"
          readOnly={sounding}
          value={String(index)}
          onChange={(v) => onSelect(Number(v))}
          data={chords.map((c, i) => ({ value: String(i), label: c.symbol }))}
        />
      </ScrollArea>
    </Stack>
  )
}
