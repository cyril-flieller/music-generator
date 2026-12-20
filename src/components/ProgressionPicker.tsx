import { Button, CloseButton, Modal, Text, TextInput } from '@mantine/core'
import { IconChevronDown, IconDice5, IconSearch } from '@tabler/icons-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { useOverlayState } from '../hooks/useOverlay'
import { usePhone } from '../hooks/usePhone'
import { clsx } from '../util/clsx'

export interface PickerItem {
  value: string
  label: string
  detail: string
  // The chords as roman numerals, one chip each. Absent for entries that are not a fixed progression.
  romans?: string[]
  feel?: string
  // Runs something when chosen instead of selecting a progression, so it never shows as the current one.
  action?: boolean
}

export interface PickerGroup {
  label?: string
  items: PickerItem[]
}

interface Props {
  value: string
  label: string
  groups: PickerGroup[]
  hint?: string
  onChoose: (value: string) => void
}

const matches = (item: PickerItem, words: string[]) => {
  const hay = `${item.label} ${item.detail} ${item.feel ?? ''}`.toLowerCase()
  return words.every((w) => hay.includes(w))
}

// The card of the cell next to the focused one, in the given direction, found from where the cards sit on screen.
function neighbour(cards: HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const i = cards.indexOf(from)
  if (key === 'ArrowRight') return cards[i + 1]
  if (key === 'ArrowLeft') return cards[i - 1]
  const here = from.getBoundingClientRect()
  const down = key === 'ArrowDown'
  const rows = cards
    .map((c) => ({ c, r: c.getBoundingClientRect() }))
    .filter(({ r }) => (down ? r.top > here.top + 4 : r.top < here.top - 4))
  if (rows.length === 0) return undefined
  const nearestRow = down ? Math.min(...rows.map(({ r }) => r.top)) : Math.max(...rows.map(({ r }) => r.top))
  return rows
    .filter(({ r }) => Math.abs(r.top - nearestRow) < 4)
    .sort((a, b) => Math.abs(a.r.left - here.left) - Math.abs(b.r.left - here.left))[0]?.c
}

function Card({ item, active, onChoose }: { item: PickerItem; active: boolean; onChoose: () => void }) {
  const random = !item.romans
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-picker-card
      className={clsx('pp-card', active && 'active', random && 'random')}
      onClick={onChoose}
    >
      <span className="pp-card-head">
        <span className="pp-name">
          {random && <IconDice5 size={16} aria-hidden />}
          {item.label}
        </span>
        {item.feel && <span className="pp-feel">{item.feel}</span>}
      </span>
      {item.romans ? (
        <span className="pp-romans" aria-label={item.detail}>
          {item.romans.map((r, i) => (
            <span key={i} className="pp-roman roman">
              {r}
            </span>
          ))}
          <span className="pp-count">{item.romans.length} chords</span>
        </span>
      ) : (
        <span className="pp-sub">{item.detail}</span>
      )}
    </button>
  )
}

export function ProgressionPicker({ value, label, groups, hint, onChoose }: Props) {
  const [open, setOpen] = useOverlayState()
  const [query, setQuery] = useState('')
  const phone = usePhone()
  const panel = useRef<HTMLDivElement>(null)

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const visible = groups
    .map((g) => ({ ...g, items: g.items.filter((item) => matches(item, words)) }))
    .filter((g) => g.items.length > 0)
  const total = visible.reduce((n, g) => n + g.items.length, 0)

  const close = () => {
    setOpen(false)
    setQuery('')
  }
  const cards = () => [...(panel.current?.querySelectorAll<HTMLElement>('[data-picker-card]') ?? [])]

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    const target = e.target as HTMLElement
    const all = cards()
    const inInput = target.tagName === 'INPUT'
    if (inInput) {
      if (e.key === 'ArrowDown' && all[0]) {
        e.preventDefault()
        all[0].focus()
      }
      return
    }
    e.preventDefault()
    if (e.key === 'Home') return all[0]?.focus()
    if (e.key === 'End') return all.at(-1)?.focus()
    const next = neighbour(all, target, e.key)
    if (next) next.focus()
    else if (e.key === 'ArrowUp') panel.current?.querySelector<HTMLElement>('input')?.focus()
  }

  return (
    <>
      <Button
        variant="default"
        rightSection={<IconChevronDown size={16} />}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        miw={200}
        justify="space-between"
        title={label}
      >
        <Text span truncate maw={220} fz="sm" fw={600}>
          {label}
        </Text>
      </Button>
      <Modal.Root
        opened={open}
        onClose={close}
        fullScreen={phone}
        centered={!phone}
        size="min(1100px, 94vw)"
        radius="lg"
        padding={0}
        trapFocus
        returnFocus
        transitionProps={{ transition: phone ? 'slide-up' : 'pop', duration: 160 }}
      >
        <Modal.Overlay />
        <Modal.Content aria-label="Choose a progression" className="pp-modal">
          <Modal.Body>
            <div ref={panel} className="pp" onKeyDown={onKeyDown}>
              <div className="pp-bar">
                <TextInput
                  data-autofocus
                  className="pp-search"
                  size="md"
                  radius="md"
                  placeholder="Search name, feel or numeral"
                  aria-label="Search progressions"
                  leftSection={<IconSearch size={16} />}
                  rightSection={
                    query ? <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} /> : null
                  }
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                />
                <Button variant="default" onClick={close}>
                  Close
                </Button>
              </div>
              {hint && !query && (
                <Text c="dimmed" fz="sm" px="md" pt="sm">
                  {hint}
                </Text>
              )}
              <div className="pp-body" role="listbox" aria-label="Progression">
                {total === 0 && (
                  <Text c="dimmed" ta="center" py="xl">
                    No progression matches "{query}"
                  </Text>
                )}
                {visible.map((g, gi) => (
                  <section key={g.label ?? `top${gi}`} className="pp-group">
                    {g.label && (
                      <h4 className="pp-group-title">
                        {g.label}
                        <span>{g.items.length}</span>
                      </h4>
                    )}
                    <div className="pp-grid">
                      {g.items.map((item) => (
                        <Card
                          key={item.value}
                          item={item}
                          active={!item.action && item.value === value}
                          onChoose={() => {
                            onChoose(item.value)
                            close()
                          }}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          </Modal.Body>
        </Modal.Content>
      </Modal.Root>
    </>
  )
}
