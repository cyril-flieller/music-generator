import { MantineProvider } from '@mantine/core'
import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach } from 'vitest'

class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom lacks what Mantine reads on mount.
globalThis.ResizeObserver ??= StubObserver as unknown as typeof ResizeObserver
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia
Element.prototype.scrollIntoView ??= () => {}

afterEach(cleanup)

export const renderUi = (ui: ReactElement) => render(<MantineProvider env="test">{ui}</MantineProvider>)
