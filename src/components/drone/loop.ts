export interface Frame {
  // Seconds, from the first frame the loop drew.
  time: number
  // Whether the drone is sounding. A stopped module draws still frames.
  playing: boolean
}

export type Draw = (frame: Frame) => void

interface Gates {
  playing: boolean
  // The page is in front, the module is on screen, and the player did not ask for less motion.
  visible: boolean
  inView: boolean
  reduced: boolean
}

// One requestAnimationFrame loop for every canvas of the module. It only runs while the drone plays and someone can see
// it. Otherwise each canvas gets one still frame whenever something it draws changes.
export class DroneLoop {
  private draws = new Set<Draw>()
  private gates: Gates = { playing: false, visible: true, inView: true, reduced: false }
  private frame = 0
  private still = 0
  private origin: number | null = null

  get running() {
    const g = this.gates
    return g.playing && g.visible && g.inView && !g.reduced
  }

  add(draw: Draw) {
    this.draws.add(draw)
    this.redraw()
    return () => {
      this.draws.delete(draw)
    }
  }

  set(patch: Partial<Gates>) {
    this.gates = { ...this.gates, ...patch }
    if (this.running) {
      this.cancelStill()
      if (!this.frame) this.frame = requestAnimationFrame(this.tick)
    } else {
      this.cancelFrame()
      this.redraw()
    }
  }

  // One still frame on the next animation frame, however many times it is asked for.
  redraw() {
    if (this.running || this.still) return
    this.still = requestAnimationFrame((now) => {
      this.still = 0
      this.paint(now)
    })
  }

  dispose() {
    this.cancelFrame()
    this.cancelStill()
    this.draws.clear()
  }

  private tick = (now: number) => {
    this.frame = 0
    if (!this.running) return
    this.paint(now)
    this.frame = requestAnimationFrame(this.tick)
  }

  private paint(now: number) {
    this.origin ??= now
    const frame = { time: (now - this.origin) / 1000, playing: this.gates.playing }
    for (const draw of this.draws) draw(frame)
  }

  private cancelFrame() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private cancelStill() {
    if (this.still) cancelAnimationFrame(this.still)
    this.still = 0
  }
}
