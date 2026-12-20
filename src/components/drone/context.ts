import { createContext, useContext } from 'react'
import type { DroneAction } from '../../song/actions'
import type { SceneDrone } from '../../song/types'
import type { Clock } from './motion'
import type { Preview } from './preview'
import type { DroneCanvases } from './useLoop'

// What every part of the open module reads: the stored drone, a way to change it, and the live bits the canvases draw.
export interface DroneView {
  drone: SceneDrone
  send: (action: DroneAction) => void
  // The names of the four textures, in corner order.
  corners: readonly string[]
  // Drone clock in bars as heard now, or null when nothing sounds.
  bars: () => number | null
  // The drone clock as heard now for the modulators, or null when nothing sounds.
  clock: () => Clock | null
  canvases: DroneCanvases
  // Sends what a drag holds to the engine while the scene plays.
  preview: Preview
  // The MIDI note of every voice on every chord, voice 1 (the highest) first.
  voicings: number[][]
  // The written tracks of the scene, which the grain can listen to.
  tracks: readonly { id: number; name: string }[]
}

export const DroneContext = createContext<DroneView | null>(null)

export function useDrone(): DroneView {
  const view = useContext(DroneContext)
  if (!view) throw new Error('useDrone needs a DroneContext above it')
  return view
}
