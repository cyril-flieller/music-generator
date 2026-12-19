import { useEffect } from 'react'
import { useLatest } from './useLatest'

// Calls `tick` once per animation frame while `active`, without re-rendering anything.
export function useFrame(tick: () => void, active = true) {
  const latest = useLatest(tick)
  useEffect(() => {
    if (!active) return
    let frame = 0
    const loop = () => {
      latest.current()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [active, latest])
}
