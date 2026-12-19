import { VisuallyHidden } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import { useRef } from 'react'
import { toneOfDegree } from '../display/tones'
import { useFrame } from '../hooks/useFrame'
import { BEATS_PER_BAR } from '../theory/time'
import type { NowPlaying } from './nowPlaying'

// The fill and the bar counter follow the playhead straight in the DOM, once per frame, without React renders.
function useLiveProgress({ position, start, length, bars }: NowPlaying) {
  const fill = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const p = position()
    if (p === null) return
    const ratio = Math.min(1, Math.max(0, (p - start) / length))
    if (fill.current) fill.current.style.transform = `scaleX(${ratio})`
    const text = `${Math.min(bars, Math.floor(p / BEATS_PER_BAR) + 1)}/${bars}`
    if (bar.current && bar.current.textContent !== text) bar.current.textContent = text
  })
  return { fill, bar }
}

export function NowPlayingLine({ now }: { now: NowPlaying }) {
  const { fill, bar } = useLiveProgress(now)
  const { current, upcoming } = now
  return (
    <div className="np" role="group" aria-label="Now playing">
      <VisuallyHidden>
        {current.symbol}
        {upcoming[0] ? `, next ${upcoming[0].symbol}` : ', last chord'}
      </VisuallyHidden>
      {now.part && (
        <span className="np-part" aria-hidden>
          {now.part.name} {now.part.rep}/{now.part.repeat}
        </span>
      )}
      <span
        key={now.index}
        data-tone={toneOfDegree(current.degree)}
        className="np-chip np-current tone-box flush accent playing"
        aria-hidden
      >
        <span className="box-title">{current.symbol}</span>
        <span className="np-roman roman">{current.roman}</span>
        <span className="np-track">
          <span ref={fill} className="np-fill" />
        </span>
      </span>
      <span ref={bar} className="np-bar" aria-hidden>
        1/{now.bars}
      </span>
      {upcoming.length > 0 ? (
        <>
          <IconChevronRight size={14} className="np-arrow" aria-hidden />
          <span key={now.index} className="np-next" aria-hidden>
            {upcoming.map((c, k) => (
              <span
                key={k}
                data-tone={toneOfDegree(c.degree)}
                className="np-chip np-upcoming tone-box flush accent"
                style={{ '--k': k } as React.CSSProperties}
              >
                {c.symbol}
              </span>
            ))}
          </span>
        </>
      ) : (
        <span className="np-end" aria-hidden>
          end
        </span>
      )}
    </div>
  )
}
