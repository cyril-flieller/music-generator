import { sendDrone } from '../../audio'
import type { SceneDrone } from '../../theory/droneTypes'

// A drag reaches the engine this fast, so the preview moves with the hand and not with a click.
const PREVIEW_FADE = 0.05

// Sends the patch of a drag in progress to the engine, so it is heard before the commit. At most one patch goes out per
// animation frame, the latest one. Nothing goes out while no drone sounds: the preview is only for a playing scene.
export class Preview {
  private pending: SceneDrone | null = null
  private frame = 0
  private committed: () => SceneDrone
  private sounding: () => boolean
  private send: typeof sendDrone

  constructor(committed: () => SceneDrone, sounding: () => boolean, send: typeof sendDrone = sendDrone) {
    this.committed = committed
    this.sounding = sounding
    this.send = send
  }

  // The patch with the value the hand holds now.
  preview(patch: SceneDrone) {
    if (this.sounding()) this.queue(patch)
  }

  // The drag was taken away: the committed patch sounds again.
  cancel() {
    if (this.sounding()) this.queue(this.committed())
    else this.drop()
  }

  // The drag ended and the commit follows. A preview still waiting goes out now, so the engine ends on the last value
  // the hand held even if the commit changes nothing.
  settle() {
    const patch = this.pending
    this.drop()
    if (patch && this.sounding()) this.send({ type: 'patch', patch, fade: PREVIEW_FADE }, 0)
  }

  dispose() {
    this.drop()
  }

  private queue(patch: SceneDrone) {
    this.pending = patch
    this.frame ||= requestAnimationFrame(this.flush)
  }

  private drop() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    this.pending = null
  }

  private flush = () => {
    this.frame = 0
    const patch = this.pending
    this.pending = null
    if (patch && this.sounding()) this.send({ type: 'patch', patch, fade: PREVIEW_FADE }, 0)
  }
}
