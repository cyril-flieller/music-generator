import { NumberInput, TextInput, type NumberInputProps, type TextInputProps } from '@mantine/core'
import { useRef, useState } from 'react'

interface TextProps extends Omit<TextInputProps, 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'onKeyDown'> {
  value: string
  onCommit: (value: string) => void
  // Called once the field is left, with how it was left.
  onDone?: (how: 'enter' | 'escape' | 'blur') => void
}

// Typing stays local. Enter or leaving the field commits a changed, non-empty name, Escape drops the edit.
export function DraftTextInput({ value, onCommit, onDone, ...rest }: TextProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const how = useRef<'enter' | 'escape' | 'blur'>('blur')
  const commit = () => {
    const next = (draft ?? value).trim()
    if (!cancelled.current && next && next !== value) onCommit(next)
    cancelled.current = false
    setDraft(null)
    onDone?.(how.current)
    how.current = 'blur'
  }
  return (
    <TextInput
      {...rest}
      value={draft ?? value}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          how.current = 'enter'
          e.currentTarget.blur()
        }
        if (e.key === 'Escape') {
          cancelled.current = true
          how.current = 'escape'
          e.currentTarget.blur()
        }
      }}
    />
  )
}

interface NumberProps extends Omit<
  NumberInputProps,
  'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'onKeyDown' | 'min' | 'max'
> {
  // An empty string shows an empty field, for a value that is not set.
  value: number | ''
  min: number
  max: number
  onCommit: (value: number) => void
}

// A number typed inside min and max is committed as it goes. Leaving the field with one outside them makes Mantine
// clamp it, which commits the clamped number. Enter leaves the field.
export function DraftNumberInput({ value, min, max, onCommit, ...rest }: NumberProps) {
  const [draft, setDraft] = useState<number | string | null>(null)
  return (
    <NumberInput
      {...rest}
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(v) => {
        setDraft(v)
        if (typeof v === 'number' && v >= min && v <= max) onCommit(v)
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}
