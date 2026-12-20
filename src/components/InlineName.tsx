import { IconPencil } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { DraftTextInput } from './DraftInputs'
import { ToolButton } from './ToolButton'

interface Props {
  value: string
  // The accessible name of the field while it edits.
  label: string
  maxLength: number
  // The accessible name of the pencil. By default, Rename and the current name.
  renameLabel?: string
  onCommit: (value: string) => void
  className?: string
}

// A name that reads as plain text. A pencil beside it, shown on hover or focus, turns it into a field that fits its text.
// Enter or leaving commits, Escape drops the edit, and Enter or Escape put the focus back on the pencil.
export function InlineName({ value, label, maxLength, renameLabel, onCommit, className }: Props) {
  const [editing, setEditing] = useState(false)
  const pencil = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (editing || !refocus.current) return
    refocus.current = false
    // After the key's own events, or the Enter that committed would press the pencil again.
    const id = setTimeout(() => pencil.current?.focus(), 0)
    return () => clearTimeout(id)
  }, [editing])
  return (
    <span className={`inline-name${className ? ` ${className}` : ''}`}>
      {editing && (
        <DraftTextInput
          aria-label={label}
          size="xs"
          variant="filled"
          maxLength={maxLength}
          className="inline-name-field"
          value={value}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onCommit={onCommit}
          onDone={(how) => {
            refocus.current = how !== 'blur'
            setEditing(false)
          }}
        />
      )}
      {!editing && <span className="inline-name-text">{value}</span>}
      <ToolButton
        ref={pencil}
        label={renameLabel ?? `Rename ${value}`}
        icon={IconPencil}
        size="sm"
        className="inline-name-edit card-tools"
        style={editing ? { visibility: 'hidden' } : undefined}
        onClick={() => setEditing(true)}
      />
    </span>
  )
}
