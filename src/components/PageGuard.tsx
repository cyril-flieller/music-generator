import type { SongEditor } from '../hooks/useSongEditor'
import type { useSongPages } from '../hooks/useSongPages'
import { ConfirmModal } from './ConfirmModal'
import { UnsavedModal } from './song/UnsavedModal'

interface Props {
  editor: SongEditor
  pages: ReturnType<typeof useSongPages>
  // The part the open scene belongs to, null while it is not one.
  partName: string | null
}

// The questions the page changes ask: keep the scene, drop it, or replace the whole song.
export function PageGuard({ editor, pages, partName }: Props) {
  const { guard, dismissGuard } = pages
  const finish = (revert: boolean) => {
    if (!guard) return
    if (revert) editor.revertPart()
    dismissGuard()
    guard.run()
  }
  return (
    <>
      {(guard?.kind === 'leave' || guard?.kind === 'replace') && (
        <UnsavedModal
          opened
          partName={partName}
          defaultName={`Part ${editor.parts.length + 1}`}
          discardLabel={
            guard.kind === 'replace' ? 'Discard scene' : partName === null ? 'Leave unsaved' : 'Discard changes'
          }
          onSave={(name) => {
            if (partName === null) editor.saveAsPart(name)
            else editor.updatePart()
            finish(false)
          }}
          onDiscard={() => finish(guard.kind === 'leave' && partName !== null)}
          onCancel={dismissGuard}
        />
      )}
      <ConfirmModal
        opened={guard?.kind === 'import'}
        onClose={dismissGuard}
        onConfirm={() => guard?.run()}
        title="Replace the song?"
        confirmLabel="Replace song"
      >
        Importing replaces your song and the open scene. Unsaved changes are lost.
      </ConfirmModal>
    </>
  )
}
