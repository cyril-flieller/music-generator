import { ActionIcon, Tooltip, type ActionIconProps } from '@mantine/core'
import type { Icon } from '@tabler/icons-react'
import type { MouseEventHandler, Ref } from 'react'
import { toneLook, type ButtonTone } from './toolTones'
import { clsx } from '../util/clsx'

export type ToolSize = 'sm' | 'md' | 'lg' | 'xl'

const SIZES: Record<ToolSize, { box: number; glyph: number }> = {
  sm: { box: 22, glyph: 13 },
  md: { box: 30, glyph: 16 },
  lg: { box: 34, glyph: 18 },
  xl: { box: 36, glyph: 16 },
}

export interface ToolButtonProps extends Omit<ActionIconProps, 'variant' | 'color' | 'size' | 'children'> {
  label: string
  // Shown in the tooltip when it differs from the accessible label.
  tip?: string
  icon: Icon
  // Toggle state, announced as pressed and filled when on.
  pressed?: boolean
  // Filled without being announced, for a button whose label already says the state.
  active?: boolean
  expanded?: boolean
  tone?: ButtonTone
  // sm is the 22px tile that sits beside a name, md is the 30px tile, lg is the 34px one for touch, xl the 36px one of the transport.
  size?: ToolSize
  onClick?: MouseEventHandler<HTMLButtonElement>
  ref?: Ref<HTMLButtonElement>
  'data-move'?: string
}

// Every icon button of a header or of the bar: the same rounded tile, 30px unless asked larger, coloured by its role.
export function ToolButton({
  label,
  tip,
  icon: Glyph,
  pressed,
  active,
  expanded,
  tone = 'action',
  size = 'md',
  className,
  ...rest
}: ToolButtonProps) {
  return (
    <Tooltip label={tip ?? label} openDelay={300} disabled={rest.disabled}>
      <ActionIcon
        {...rest}
        {...toneLook(tone, Boolean(pressed || active))}
        size={SIZES[size].box}
        aria-label={label}
        aria-pressed={pressed}
        aria-expanded={expanded}
        className={clsx('tool-btn', `tool-${tone}`, className)}
      >
        <Glyph size={SIZES[size].glyph} />
      </ActionIcon>
    </Tooltip>
  )
}
