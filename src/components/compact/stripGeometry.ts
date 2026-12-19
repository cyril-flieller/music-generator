import { LANE_COUNT } from './noteLanes'

// The collapsed strips are as tall as the chords' boxes.
export const STRIP_HEIGHT = 36
// The widest ring, outline or edge a chip can wear. All of them are drawn inside the chip, and the rows keep this much
// clear of the strip's edge besides, so nothing a chip wears can be cut by the strip.
export const DECOR = 2
export const ROW_HEIGHT = 10

const usable = STRIP_HEIGHT - 2 * DECOR

// A long note is a chip as tall as the rows together.
export const WIDE = { top: DECOR, height: usable }

// The label rows share the usable height, the first at its top and the last at its bottom.
export const rowTop = (lane: number) => DECOR + lane * ((usable - ROW_HEIGHT) / (LANE_COUNT - 1))
