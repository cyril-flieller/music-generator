import { useState } from 'react'

// The chord picked in the Chords module. It is local to the open scene: not saved and not in the undo history. It goes
// when a shorter progression no longer has that chord.
export function useChordSelection(count: number) {
  const [picked, setPicked] = useState<number | null>(null)
  const gone = picked !== null && picked >= count
  if (gone) setPicked(null)
  return [gone ? null : picked, setPicked] as const
}
