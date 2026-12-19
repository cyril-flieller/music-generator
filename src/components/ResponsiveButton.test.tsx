// @vitest-environment jsdom
import { IconSettings } from '@tabler/icons-react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { ResponsiveButton } from './ResponsiveButton'

// jsdom evaluates the breakpoint classes, so one of the two is always hidden from the accessibility tree.
const buttons = (container: HTMLElement) => [...container.querySelectorAll('button')]

describe('ResponsiveButton', () => {
  it('renders the text button and the icon tile under one label, both doing the same thing', async () => {
    const onClick = vi.fn()
    const { container } = renderUi(<ResponsiveButton label="More" icon={IconSettings} onClick={onClick} />)
    const [text, tile] = buttons(container)
    expect(text.textContent).toBe('More')
    expect(tile.getAttribute('aria-label')).toBe('More')
    expect(tile.textContent).toBe('')
    await userEvent.click(text)
    await userEvent.click(tile)
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('keeps the label as the name of the text button when it shows something else', () => {
    const { container } = renderUi(<ResponsiveButton label="Back to song: Demo" text="Demo" icon={IconSettings} />)
    const [text] = buttons(container)
    expect(text.textContent).toBe('Demo')
    expect(text.getAttribute('aria-label')).toBe('Back to song: Demo')
  })

  it('announces the open state on both', () => {
    const { container } = renderUi(<ResponsiveButton label="Mixer" icon={IconSettings} active expanded />)
    for (const button of buttons(container)) {
      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(button.getAttribute('data-variant')).toBe('filled')
    }
  })
})
