import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import { DEFAULT_THEME, MantineProvider, Select, createTheme } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './styles/index.css'
import { createThemeManager } from './display/theme'

const theme = createTheme({
  primaryColor: 'action',
  // The shades only name the color: the light and filled looks of a tool are the --tool-action tokens of tools.css.
  colors: { action: DEFAULT_THEME.colors.indigo },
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

const themeManager = createThemeManager()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="auto" colorSchemeManager={themeManager}>
      <Notifications position="bottom-center" limit={3} />
      <App />
    </MantineProvider>
  </StrictMode>,
)
