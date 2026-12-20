import type { CompactView } from '../../audio/transport'
import { usePrefs } from '../../hooks/usePrefs'

// The view a track is drawn in: its own choice, else the display preference.
export const viewOf = (track: { compactView?: CompactView }, preference: CompactView): CompactView =>
  track.compactView ?? preference

export const useTrackView = (track: { compactView?: CompactView }): CompactView => viewOf(track, usePrefs().rollView)
