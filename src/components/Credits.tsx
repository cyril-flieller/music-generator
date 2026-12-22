import { Anchor, Modal, Stack, Text, Title, VisuallyHidden } from '@mantine/core'
import { IconExternalLink } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { BANK_CREDITS, CODE_CREDITS, type BankCredit } from '../audio/credits'
import { groupCredits } from './creditGroups'
import { useOverlay } from '../hooks/useOverlay'
import { usePhone } from '../hooks/usePhone'

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Anchor href={href} target="_blank" rel="noopener noreferrer" className="credit-link">
      {children}
      <IconExternalLink size={12} aria-hidden="true" />
      <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
    </Anchor>
  )
}

interface Props {
  opened: boolean
  onClose: () => void
  banks?: BankCredit[]
}

export function CreditsModal({ opened, onClose, banks = BANK_CREDITS }: Props) {
  const phone = usePhone()
  useOverlay(opened)
  const groups = groupCredits(banks)
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="Credits"
      size="lg"
      centered={!phone}
      fullScreen={phone}
      className="credits"
    >
      <Stack gap="lg">
        <Text fz="sm" c="dimmed">
          The recorded sounds come from free sample libraries, reduced and trimmed for this app.
        </Text>
        {groups.map((group, i) => (
          <section key={i} className="credit-group" aria-labelledby={`credit-${i}`}>
            <Title order={3} fz="md" id={`credit-${i}`}>
              {group.library}
            </Title>
            <Text fz="sm" c="dimmed">
              {group.instruments.join(', ')}
            </Text>
            <Text fz="sm">By {group.author}</Text>
            <Text fz="sm" className="credit-links">
              {group.licenceUrl ? <External href={group.licenceUrl}>{group.licence}</External> : group.licence}
              <External href={group.sourceUrl}>Source</External>
            </Text>
            {group.credits.map((text) => (
              <Text key={text} fz="sm" className="credit-text">
                {text}
              </Text>
            ))}
          </section>
        ))}
        <section className="credit-group" aria-labelledby="credit-code">
          <Title order={3} fz="md" id="credit-code">
            Code
          </Title>
          <ul className="credit-code">
            {CODE_CREDITS.map((lib) => (
              <li key={lib.name}>
                <Text fz="sm" component="span">
                  <External href={lib.url}>{lib.name}</External> ({lib.licence})
                </Text>
              </li>
            ))}
          </ul>
        </section>
      </Stack>
    </Modal>
  )
}
