import { Collapse, Group, Paper, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'

interface Props {
  title: string
  aside?: ReactNode
  meta?: ReactNode
  children: ReactNode
  defaultOpen?: boolean
}

export function Section({ title, aside, meta, children, defaultOpen = true }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Paper withBorder radius="lg" p="md" shadow="xs" className="section">
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <Group gap="lg" align="center" wrap="wrap" mih={36}>
          <UnstyledButton className="section-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <IconChevronDown size={20} className={`section-chevron ${open ? '' : 'closed'}`} />
            <Title order={3}>{title}</Title>
          </UnstyledButton>
          {meta}
        </Group>
        {aside}
      </Group>
      <Collapse expanded={open}>
        <div className="section-body">{children}</div>
      </Collapse>
    </Paper>
  )
}
