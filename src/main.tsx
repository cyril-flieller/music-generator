import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import { MantineProvider, Select, createTheme } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './styles/index.css'

const theme = createTheme({
  primaryColor: 'violet',
  defaultRadius: 'md',
  fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  headings: { fontWeight: '750' },
  components: {
    Select: Select.extend({
      defaultProps: {
        comboboxProps: { width: 'max-content', position: 'bottom-start', middlewares: { flip: true, shift: true } },
        maxDropdownHeight: 360,
      },
      styles: {
        option: { whiteSpace: 'nowrap' },
        input: { textOverflow: 'ellipsis' },
      },
    }),
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <Notifications position="bottom-center" limit={3} />
      <App />
    </MantineProvider>
  </StrictMode>,
)
