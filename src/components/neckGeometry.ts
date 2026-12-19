// The drawing arithmetic of the neck that has no React in it.

// How far the rings of a note shared by several triads sit from each other.
export const RING_STEP = 2.4
// How far apart two lines that follow the same segment are drawn.
export const LINE_GAP = 3

// The radii of the rings of a note that belongs to `count` triads: the first on the edge of the dot, the others each
// one step inside it, so every ring stays within the dot and nothing is clipped.
export const ringRadii = (count: number, radius: number, step = RING_STEP): number[] =>
  Array.from({ length: count }, (_, k) => radius - k * step)

interface Point {
  string: number
  fret: number
}

export interface DrawnSegment {
  line: number
  x1: number
  y1: number
  x2: number
  y2: number
}

const idOf = (p: Point) => `${p.string}:${p.fret}`

// Every segment of every line in pixels. A segment that several lines share is drawn once per line, each pushed aside
// from the others along the normal of the segment, so the lines stay visible side by side instead of hiding each other.
export function lineSegments(
  lines: Point[][],
  project: (p: Point) => { x: number; y: number },
  gap = LINE_GAP,
): DrawnSegment[] {
  const owners = new Map<string, number[]>()
  const key = (a: Point, b: Point) => (idOf(a) < idOf(b) ? `${idOf(a)}|${idOf(b)}` : `${idOf(b)}|${idOf(a)}`)
  lines.forEach((points, line) => {
    for (let i = 0; i < points.length - 1; i++) {
      const k = key(points[i], points[i + 1])
      const list = owners.get(k) ?? []
      if (!list.includes(line)) list.push(line)
      owners.set(k, list)
    }
  })
  const out: DrawnSegment[] = []
  lines.forEach((points, line) => {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]
      const b = points[i + 1]
      const list = owners.get(key(a, b))!
      // The normal comes from the segment read in a fixed direction, so two lines that walk it in opposite
      // directions are still pushed to opposite sides.
      const [from, to] = idOf(a) < idOf(b) ? [a, b] : [b, a]
      const f = project(from)
      const t = project(to)
      const length = Math.hypot(t.x - f.x, t.y - f.y) || 1
      const shift = (list.indexOf(line) - (list.length - 1) / 2) * gap
      const dx = (-(t.y - f.y) / length) * shift
      const dy = ((t.x - f.x) / length) * shift
      const pa = project(a)
      const pb = project(b)
      out.push({ line, x1: pa.x + dx, y1: pa.y + dy, x2: pb.x + dx, y2: pb.y + dy })
    }
  })
  return out
}
