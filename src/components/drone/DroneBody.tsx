import { Tabs } from '@mantine/core'
import { useCallback, useMemo, useRef, useState } from 'react'
import { audioTime } from '../../audio'
import { useLatest } from '../../hooks/useLatest'
import { usePhone } from '../../hooks/usePhone'
import type { DroneAction } from '../../song/actions'
import type { SceneDrone } from '../../song/types'
import { presetByName } from '../../song/dronePresets'
import { useScene } from '../sceneContext'
import { DroneContext, type DroneView } from './context'
import { MotionPanel } from './MotionPanel'
import type { Clock } from './motion'
import { NotesPanel } from './NotesPanel'
import { SoundPanel } from './SoundPanel'
import { TexturePanel } from './TexturePanel'
import { useDroneLoop } from './useLoop'
import { usePreview } from './usePreview'

interface Props {
  drone: SceneDrone
  send: (action: DroneAction) => void
  bars: () => number | null
  voicings: number[][]
  bpm: number
  tracks: DroneView['tracks']
}

const FALLBACK_CORNERS = ['Top left', 'Top right', 'Bottom left', 'Bottom right']
const TABS = [
  { value: 'texture', label: 'Texture' },
  { value: 'notes', label: 'Notes' },
  { value: 'sound', label: 'Sound' },
  { value: 'motion', label: 'Motion' },
] as const
type TabName = (typeof TABS)[number]['value']

// The open module: all three zones side by side, or one at a time under tabs on a phone.
export function DroneBody({ drone, send, bars, voicings, bpm, tracks }: Props) {
  const phone = usePhone()
  const { playing, bar } = useScene()
  const root = useRef<HTMLDivElement>(null)
  const canvases = useDroneLoop(root, playing !== null)
  const preview = usePreview(drone, bars)
  const latest = useLatest({ bars, bpm, bar })
  const clock = useCallback((): Clock | null => {
    const now = latest.current.bars()
    return now === null ? null : { bars: now, seconds: audioTime(), bpm: latest.current.bpm, beats: latest.current.bar }
  }, [latest])
  const [tab, setTab] = useState<TabName>('texture')
  const corners = presetByName(drone.preset)?.corners ?? FALLBACK_CORNERS
  const view = useMemo<DroneView>(
    () => ({ drone, send, corners, bars, clock, canvases, preview, voicings, tracks }),
    [drone, send, corners, bars, clock, canvases, preview, voicings, tracks],
  )
  return (
    <DroneContext.Provider value={view}>
      <div ref={root} className="drone">
        {phone ? (
          <Tabs
            value={tab}
            onChange={(next) => next && setTab(next as TabName)}
            keepMounted={false}
            className="drone-tabs"
          >
            <Tabs.List grow aria-label="Drone zones">
              {TABS.map((t) => (
                <Tabs.Tab key={t.value} value={t.value}>
                  {t.label}
                </Tabs.Tab>
              ))}
            </Tabs.List>
            <Tabs.Panel value="texture">
              <TexturePanel />
            </Tabs.Panel>
            <Tabs.Panel value="notes">
              <NotesPanel />
            </Tabs.Panel>
            <Tabs.Panel value="sound">
              <SoundPanel />
            </Tabs.Panel>
            <Tabs.Panel value="motion">
              <MotionPanel />
            </Tabs.Panel>
          </Tabs>
        ) : (
          <div className="drone-zones">
            <TexturePanel title="Texture" />
            <NotesPanel title="Notes" />
            <SoundPanel title="Sound" />
            <MotionPanel title="Motion" />
          </div>
        )}
      </div>
    </DroneContext.Provider>
  )
}
