import { useEffect, useState, type RefObject } from 'react'
import { useLatest } from '../../hooks/useLatest'
import { DroneLoop, type Frame } from './loop'
import { fitCanvas, readPalette, type Palette } from './canvas'

export interface DroneCanvases {
  loop: DroneLoop
  // The colors of the module, read from the tokens at the first draw and again after a scheme change.
  palette: () => Palette
  forgetPalette: () => void
}

// The loop of one open module. It follows whether the drone plays, the page visibility, whether the module is on screen,
// and prefers-reduced-motion, and it drops the colors it read when the color scheme changes.
export function useDroneLoop(root: RefObject<HTMLElement | null>, playing: boolean): DroneCanvases {
  const [canvases] = useState<DroneCanvases>(() => {
    const loop = new DroneLoop()
    let palette: Palette | null = null
    return {
      loop,
      palette: () => {
        palette ??= readPalette(root.current ?? document.documentElement)
        return palette
      },
      forgetPalette: () => {
        palette = null
      },
    }
  })
  const { loop, forgetPalette } = canvases

  useEffect(() => {
    const observer = new MutationObserver(() => {
      forgetPalette()
      loop.redraw()
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-mantine-color-scheme', 'class'],
    })
    return () => observer.disconnect()
  }, [loop, forgetPalette])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onVisibility = () => loop.set({ visible: document.visibilityState === 'visible' })
    const onMotion = () => loop.set({ reduced: motion.matches })
    onVisibility()
    onMotion()
    document.addEventListener('visibilitychange', onVisibility)
    motion.addEventListener('change', onMotion)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      motion.removeEventListener('change', onMotion)
    }
  }, [loop])

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1]
      if (last) loop.set({ inView: last.isIntersecting })
    })
    seen.observe(el)
    return () => seen.disconnect()
  }, [loop, root])

  useEffect(() => loop.set({ playing }), [loop, playing])

  useEffect(() => () => loop.dispose(), [loop])

  return canvases
}

// Sizes a canvas to its box at the device pixel ratio and gives it to `draw` on every frame of the loop.
// `draw` reads what it needs from refs, so a render is never needed to move a frame.
export function useLoopCanvas(
  canvases: DroneCanvases,
  canvas: RefObject<HTMLCanvasElement | null>,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, playing: boolean) => void,
) {
  const { loop } = canvases
  const latest = useLatest(draw)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    let width = 0
    let height = 0
    const fit = () => {
      ;({ width, height } = fitCanvas(el, ctx))
      loop.redraw()
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(el)
    const remove = loop.add(({ time, playing }) => {
      ctx.clearRect(0, 0, width, height)
      latest.current(ctx, width, height, time, playing)
    })
    return () => {
      resize.disconnect()
      remove()
    }
  }, [canvas, loop, latest])

  // A render means something the canvas shows may have changed: one still frame, when nothing animates it.
  useEffect(() => loop.redraw())
}

// Runs `update` on every frame of the loop for something that is not a canvas, such as a marker on a slider. It moves the
// element itself: a render per frame is never needed.
export function useLoopEffect(canvases: DroneCanvases, update: (frame: Frame) => void) {
  const { loop } = canvases
  const latest = useLatest(update)
  useEffect(() => loop.add((frame) => latest.current(frame)), [loop, latest])
}
