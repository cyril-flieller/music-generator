import { useCallback, useState } from 'react'
import { resumeAudio } from '../audio'

// `ensure` has to run from a user gesture. When the browser still refuses, `blocked` tells the UI to ask for a tap.
export function useAudioGate() {
  const [blocked, setBlocked] = useState(false)
  const ensure = useCallback(async () => {
    const ok = await resumeAudio()
    setBlocked(!ok)
    return ok
  }, [])
  return { blocked, ensure }
}
