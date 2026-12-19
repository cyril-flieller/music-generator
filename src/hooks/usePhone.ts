import { useMediaQuery } from '@mantine/hooks'

// The width under which the bar and the headers turn their text buttons into icons. It is the 48em of Mantine's `sm`
// breakpoint, which `visibleFrom` and `hiddenFrom` use.
export const usePhone = () => useMediaQuery('(max-width: 48em)', false, { getInitialValueInEffect: false })
