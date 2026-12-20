// The curve of a musical tie, drawn in the ink of the chord it sits on.
export function TieGlyph({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 14 7" width="14" height="7" aria-hidden="true">
      <path d="M1 1 Q7 8.5 13 1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
