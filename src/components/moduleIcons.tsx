import { Tooltip } from '@mantine/core'
import { MODULE_ICONS, type ModuleKind } from './moduleKinds'

interface GlyphProps {
  kind: ModuleKind
  size?: number
  className?: string
}

// The icon next to a name that is written out, or on its own inside a mark.
export function ModuleGlyph({ kind, size = 16, className }: GlyphProps) {
  const Glyph = MODULE_ICONS[kind]
  return <Glyph size={size} aria-hidden className={className} />
}

interface MarkProps {
  kind: ModuleKind
  name: string
}

// The icon alone, with the name in its tooltip and its accessible label.
export function ModuleMark({ kind, name }: MarkProps) {
  return (
    <Tooltip label={name} openDelay={200}>
      <span className="module-mark" role="img" aria-label={name} tabIndex={0}>
        <ModuleGlyph kind={kind} size={16} />
      </span>
    </Tooltip>
  )
}
