import { Button } from '@mantine/core'
import type { MouseEventHandler, ReactNode } from 'react'
import { ToolButton, type ToolButtonProps } from './ToolButton'
import { toneLook } from './toolTones'

interface Props extends Pick<
  ToolButtonProps,
  'label' | 'tip' | 'icon' | 'tone' | 'pressed' | 'active' | 'expanded' | 'className' | 'disabled'
> {
  // What the text button shows when it is not the label. The label then stays its accessible name.
  text?: ReactNode
  // The icon tile on narrow screens.
  size?: ToolButtonProps['size']
  // A smaller text button, for the header of a module.
  compact?: boolean
  onClick?: MouseEventHandler<HTMLButtonElement>
}

// A text button on wide screens, the icon tile on narrow ones, so a bar stays on one line at 375px.
export function ResponsiveButton({
  label,
  text,
  icon: Glyph,
  tone = 'action',
  pressed,
  active,
  expanded,
  compact,
  size,
  tip,
  className,
  disabled,
  onClick,
}: Props) {
  return (
    <>
      <Button
        {...toneLook(tone, Boolean(pressed || active))}
        size={compact ? 'xs' : undefined}
        visibleFrom="sm"
        leftSection={<Glyph size={compact ? 14 : 16} />}
        aria-label={text === undefined ? undefined : label}
        aria-pressed={pressed}
        aria-expanded={expanded}
        className={className}
        disabled={disabled}
        onClick={onClick}
      >
        {text ?? label}
      </Button>
      <ToolButton
        label={label}
        tip={tip}
        icon={Glyph}
        tone={tone}
        pressed={pressed}
        active={active}
        expanded={expanded}
        size={size}
        className={className}
        disabled={disabled}
        hiddenFrom="sm"
        onClick={onClick}
      />
    </>
  )
}
