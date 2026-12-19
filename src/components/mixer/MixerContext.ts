import { createContext } from 'react'
import type { Bus } from '../../audio'

// Lets a module open the mixer on its own channel. Set by the App.
export const OpenInMixerContext = createContext<(bus: Bus) => void>(() => {})

// The channel a module owns, set by the module shell for everything inside it.
export const ModuleChannelContext = createContext<{ bus: Bus; label: string } | null>(null)
