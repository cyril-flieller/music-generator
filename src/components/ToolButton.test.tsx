// @vitest-environment jsdom
import { IconPlus } from '@tabler/icons-react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderUi } from '../test/dom'
import { ToolButton } from './ToolButton'

const sizeOf = (name: string) => {
  const button = screen.getByRole('button', { name })
  return {
    box: button.style.getPropertyValue('--ai-size'),
    glyph: button.querySelector('svg')?.getAttribute('width'),
  }
}

describe('ToolButton size', () => {
  it('is the 30px tile by default and the 34px tile for lg', () => {
    renderUi(
      <>
        <ToolButton label="Default" icon={IconPlus} />
        <ToolButton label="Large" icon={IconPlus} size="lg" />
      </>,
    )
    expect(sizeOf('Default')).toEqual({ box: 'calc(1.875rem * var(--mantine-scale))', glyph: '16' })
    expect(sizeOf('Large')).toEqual({ box: 'calc(2.125rem * var(--mantine-scale))', glyph: '18' })
  })
})
