export const formatDuration = (beats: number, bpm: number): string => formatSeconds((beats * 60) / bpm)

export function formatSeconds(total: number): string {
  const seconds = Math.round(total)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const barsLabel = (bars: number) => `${bars} ${bars === 1 ? 'bar' : 'bars'}`
