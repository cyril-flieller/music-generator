import { Button, Divider, Popover, ScrollArea, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { Fragment, useState } from 'react'

export interface PickerItem {
  value: string
  label: string
  detail: string
}

export interface PickerGroup {
  label?: string
  items: PickerItem[]
}

interface Props {
  value: string
  label: string
  groups: PickerGroup[]
  onChoose: (value: string) => void
}

export function ProgressionPicker({ value, label, groups, onChoose }: Props) {
  const [open, setOpen] = useState(false)
  const visible = groups.filter((g) => g.items.length > 0)

  return (
    <Popover opened={open} onChange={setOpen} position="bottom-start" shadow="lg" radius="md" width={400}>
      <Popover.Target>
        <Button
          variant="default"
          rightSection={<IconChevronDown size={16} />}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          miw={200}
          justify="space-between"
          title={label}
        >
          <Text span truncate maw={220} fz="sm" fw={600}>
            {label}
          </Text>
        </Button>
      </Popover.Target>
      <Popover.Dropdown p={4}>
        <ScrollArea.Autosize mah="60vh" type="auto">
          <Stack gap={0} role="listbox" aria-label="Progression">
            {visible.map((g, gi) => (
              <Fragment key={g.label ?? 'top'}>
                {gi > 0 && <Divider my={4} />}
                {g.label && (
                  <Text fz={11} fw={600} tt="uppercase" c="dimmed" px="sm" pt={6} pb={2} lts={0.5}>
                    {g.label}
                  </Text>
                )}
                {g.items.map((item) => (
                  <UnstyledButton
                    key={item.value}
                    role="option"
                    aria-selected={item.value === value}
                    className={`picker-item ${item.value === value ? 'active' : ''}`}
                    onClick={() => {
                      onChoose(item.value)
                      setOpen(false)
                    }}
                  >
                    <span>{item.label}</span>
                    <span className="picker-detail">{item.detail}</span>
                  </UnstyledButton>
                ))}
              </Fragment>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  )
}
