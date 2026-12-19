import { Select, type SelectProps } from '@mantine/core'
import { useOverlayState } from '../hooks/useOverlay'

interface Props extends Omit<SelectProps, 'onChange' | 'allowDeselect' | 'comboboxProps'> {
  onChange: (value: string) => void
  // Inside a More menu the list opens in place, so picking an option does not count as a click outside the menu.
  inMenu?: boolean
}

const IN_MENU = { withinPortal: false }

// The one dropdown of the app: always has a value, and tells the page it is open.
export function OptionSelect({ onChange, inMenu, onDropdownOpen, onDropdownClose, ...rest }: Props) {
  const [, setOpened] = useOverlayState()
  return (
    <Select
      {...rest}
      allowDeselect={false}
      comboboxProps={inMenu ? IN_MENU : undefined}
      onChange={(value) => value && onChange(value)}
      onDropdownOpen={() => {
        setOpened(true)
        onDropdownOpen?.()
      }}
      onDropdownClose={() => {
        setOpened(false)
        onDropdownClose?.()
      }}
    />
  )
}
