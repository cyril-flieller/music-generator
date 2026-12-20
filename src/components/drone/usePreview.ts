import { useEffect, useState } from 'react'
import { useLatest } from '../../hooks/useLatest'
import type { SceneDrone } from '../../theory/droneTypes'
import { Preview } from './preview'

// The audible preview of the open module, following the committed drone and whether the scene plays.
export function usePreview(drone: SceneDrone, bars: () => number | null): Preview {
  const latest = useLatest({ drone, bars })
  const [preview] = useState(
    () =>
      new Preview(
        () => latest.current.drone,
        () => latest.current.bars() !== null,
      ),
  )
  useEffect(() => () => preview.dispose(), [preview])
  return preview
}
