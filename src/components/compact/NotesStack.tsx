import { VisuallyHidden } from '@mantine/core'
import { clsx } from '../../util/clsx'
import type { NoteTag } from './noteTags'
import { StackedRow } from './StackedRow'

// The notes a module plays, one colored tag each, on the second line: shrunk to fit, then stacked, like the chords.
export function NotesStack({ label, tags, width = 44 }: { label: string; tags: NoteTag[]; width?: number }) {
  return (
    <StackedRow
      label={label}
      className="cs-tags"
      itemWidth={width}
      minWidth={Math.min(width, 32)}
      focusable
      items={tags.map(({ name, tone, voice, title }, i) => (
        <span
          key={i}
          className={clsx('cs-tag', voice && `voice-${voice}`)}
          data-tone={tone}
          data-voice={voice}
          title={title ?? name}
        >
          {title ? (
            <>
              <span aria-hidden>{name}</span>
              <VisuallyHidden>{title}</VisuallyHidden>
            </>
          ) : (
            name
          )}
        </span>
      ))}
    />
  )
}
