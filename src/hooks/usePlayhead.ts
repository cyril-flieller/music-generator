import { useEffect, useState } from 'react'

export type Position = () => number | null

// Current playback position in beats, snapped to a twelfth of a beat so both sixteenths and
// triplets line up. Refreshed every frame, re-rendering only when it moves.
export const PLAYHEAD_STEPS = 12

export function usePlayhead(position: Position | undefined, stepsPerBeat = PLAYHEAD_STEPS): number | null {
  const [step, setStep] = useState<number | null>(null)
  useEffect(() => {
    if (!position) return
    let frame = 0
    const tick = () => {
      const p = position()
      const next = p === null ? null : Math.floor(p * stepsPerBeat + 1e-6)
      setStep((s) => (s === next ? s : next))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [position, stepsPerBeat])
  return step
}
