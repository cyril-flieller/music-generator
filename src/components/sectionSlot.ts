import { createContext } from 'react'

// The far right slot of a section header. undefined means there is no section around.
export const SectionSlot = createContext<HTMLElement | null | undefined>(undefined)
