import type { ReactNode } from 'react'

interface Props {
  playing: boolean
  // Stopped, first line: the options of the module.
  options: ReactNode
  // Stopped, second line: what the module has, on one line.
  line: ReactNode
  // Playing: the strip, over the height of both lines.
  children: ReactNode
}

// Every collapsed module is two lines tall, whatever the chords and whether it plays or not. Stopped, the options and then
// one line of what the module has. Playing, the strip takes both lines: one row of the chords' columns, or two rows for a
// long progression, centered.
export function CompactFrame({ playing, options, line, children }: Props) {
  return (
    <div className="cs-frame" data-playing={playing || undefined}>
      {playing ? (
        <div className="cs-frame-live">{children}</div>
      ) : (
        <>
          <div className="cs-frame-line">{options}</div>
          <div className="cs-frame-line">{line}</div>
        </>
      )}
    </div>
  )
}
