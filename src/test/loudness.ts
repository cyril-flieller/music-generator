// Loudness after ITU-R BS.1770-5, https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-5-202311-I!!PDF-E.pdf
// Annex 1: two-stage K-weighting at 48 kHz (Tables 1 and 2), mean square per channel, channel weights Gi (Table 3),
// -0.691 + 10 log10(sum Gi zi) (eq. 2), 400 ms gating blocks overlapping by 75%, absolute gate at -70 LKFS and relative
// gate 10 LU below the absolute-gated loudness (eq. 6 and 7), the incomplete block at the end dropped.
// The test signals that hold the meter to it are EBU Tech 3341 (2023), Table 1, https://tech.ebu.ch/docs/tech/tech3341.pdf

export const RATE = 48000

const STAGES = [
  { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
  { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] },
]

export function kWeighted(samples: ArrayLike<number>): Float64Array {
  let x = Float64Array.from(samples)
  for (const { b, a } of STAGES) {
    const y = new Float64Array(x.length)
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < x.length; i++) {
      const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2
      x2 = x1
      x1 = x[i]
      y2 = y1
      y1 = v
      y[i] = v
    }
    x = y
  }
  return x
}

const lufsOf = (power: number) => -0.691 + 10 * Math.log10(power)

export interface Loudness {
  // Integrated loudness: gated, in LUFS.
  lufs: number
  // The loudest 400 ms block, not gated, in LUFS.
  momentary: number
}

// Left and right (or centre) weigh 1, the surround channels 1.41.
export const STEREO = [1, 1]

// `channels` are K-weighted already, `weights` the Gi of each. Measures the samples from `from` up to `to`.
export function measure(channels: Float64Array[], weights: number[], from = 0, to = channels[0].length): Loudness {
  const block = Math.round(0.4 * RATE)
  const hop = Math.round(0.1 * RATE)
  const powers: number[] = []
  for (let start = from; start + block <= to; start += hop) {
    let power = 0
    channels.forEach((ch, c) => {
      let sum = 0
      for (let i = start; i < start + block; i++) sum += ch[i] * ch[i]
      power += (weights[c] * sum) / block
    })
    powers.push(power)
  }
  const audible = powers.filter((p) => lufsOf(p) > -70)
  if (audible.length === 0) return { lufs: -Infinity, momentary: -Infinity }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const gate = lufsOf(mean(audible)) - 10
  const gated = audible.filter((p) => lufsOf(p) > gate)
  return { lufs: lufsOf(mean(gated)), momentary: lufsOf(Math.max(...powers)) }
}

export function loudness(channels: ArrayLike<number>[], weights: number[] = STEREO): Loudness {
  return measure(channels.map(kWeighted), weights)
}
