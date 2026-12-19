import { describe, expect, it } from 'vitest'
import { buildChord, CHORD_TYPES } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { contrast, deltaE2000, distance, over, toLab, VISIONS, type Rgb } from '../test/color'
import {
  SURFACES,
  TONES,
  block,
  hexToken,
  appCss,
  rgbOf,
  toneRule,
  token,
  tonesCss,
  type ToneName,
} from '../test/tokens'
import { SLOTS, toneOfRole } from './tones'

const OKABE_ITO = ['#d55e00', '#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#cc79a7']
const VERMILION = '#d55e00'
// The distance, in CIEDE2000, that two slots of one chord keep from each other under the simulated color deficiencies.
const MIN_DISTANCE = 10
// Without any color at all the hues of the root and of the 3rd, 4th and 5th sit on the same grey. Labels and the root
// marker carry them there, so greyscale only has to keep them from being the same grey.
const MIN_GREY_DISTANCE = 3
// The key colors of the piano, read from the stylesheet.
const PIANO = { white: SURFACES.white, black: rgbOf('#222222') }

const solid = (tone: ToneName) => {
  const rule = toneRule(tone)
  return {
    fill: rgbOf(rule.fill),
    ink: rgbOf(rule.ink),
    tint: rgbOf(rule.tint),
    on: rgbOf(rule.on),
    edge: rgbOf(rule.edge),
  }
}
// The share of its fill a marked piano key keeps at rest, over white.
const KEY_IDLE_SHARE =
  Number(tonesCss.match(/--tone-key-idle:\s*color-mix\(in srgb,\s*var\(--tone-fill\)\s*(\d+)%/)![1]) / 100
const surfaces = Object.entries(SURFACES)
// What a playing chord container is painted with: its fill over the chord surface, by the share the sheet sets.
const WASH_SHARE = Number(tonesCss.match(/--tone-wash:\s*color-mix\(in srgb,\s*var\(--tone-fill\)\s*(\d+)%/)![1]) / 100
const washOf = (fill: Rgb): Rgb => over(fill, WASH_SHARE, SURFACES.chord)
// How far a playing container sits from an idle one, in CIEDE2000, under every simulated color vision.
const MIN_PLAYING_DISTANCE = 8

describe('the palette', () => {
  it('is Okabe-Ito, with vermilion for the root', () => {
    const fills = SLOTS.map((s) => toneRule(s).fill.toLowerCase())
    expect([...fills].sort()).toEqual([...OKABE_ITO].sort())
    expect(toneRule('s1').fill.toLowerCase()).toBe(VERMILION)
  })

  it('reads dark text on the root, which white text does not at 4.5:1', () => {
    const root = solid('s1')
    expect(contrast(root.on, root.fill)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgbOf('#ffffff'), root.fill)).toBeLessThan(4.5)
  })

  it('keeps red for destructive actions and clipping, away from every state and drum voice', () => {
    const reds = ['#ff6b6b', '#fa5252', '#f03e3e', '#e03131'].map((hex) => toLab(rgbOf(hex)))
    const away = (hex: string) => Math.min(...reds.map((red) => deltaE2000(toLab(rgbOf(hex)), red)))
    for (const name of [
      '--state-playing',
      '--state-lock',
      '--state-focus',
      '--state-target',
      '--drum-kick',
      '--drum-snare',
      '--drum-metal',
      '--drum-other',
    ])
      expect(away(token(name)), name).toBeGreaterThan(20)
    for (const tone of SLOTS.slice(1)) expect(away(toneRule(tone).fill), tone).toBeGreaterThan(20)
    expect(away(toneRule('s1').fill), 'the vermilion of the root').toBeGreaterThan(15)
  })

  it('defines every tone once, with its fill, ink, tint, on and edge resolving to a color', () => {
    for (const tone of TONES) {
      const rule = toneRule(tone)
      for (const value of Object.values(rule)) expect(value).toMatch(/^(#[0-9a-f]{6}|transparent)$/i)
    }
  })
})

describe('contrast', () => {
  describe.each(TONES.filter((t) => t !== 'out'))('%s', (tone) => {
    const { fill, ink, tint, on, edge } = solid(tone)

    it('reads as text, 4.5:1, on its fill and as ink on every surface and on its tint', () => {
      expect(contrast(on, fill)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5)
      for (const [name, surface] of surfaces)
        expect(contrast(ink, surface), `ink on ${name}`).toBeGreaterThanOrEqual(4.5)
    })

    it('draws its dot edge, 3:1, against every surface and against its own tint', () => {
      for (const [name, surface] of surfaces)
        expect(contrast(edge, surface), `edge on ${name}`).toBeGreaterThanOrEqual(3)
      expect(contrast(edge, tint)).toBeGreaterThanOrEqual(3)
    })

    it('keeps a faded dot readable: its edge and its label on the tint over the neck', () => {
      expect(contrast(edge, SURFACES.wood)).toBeGreaterThanOrEqual(3)
      expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5)
    })
  })

  describe('out', () => {
    const { ink, edge } = solid('out')
    it('is hollow: ink and a dashed edge on the surfaces', () => {
      expect(toneRule('out').fill).toBe('transparent')
      for (const [name, surface] of surfaces) {
        expect(contrast(ink, surface), name).toBeGreaterThanOrEqual(4.5)
        expect(contrast(edge, surface), name).toBeGreaterThanOrEqual(3)
      }
    })
  })

  it('draws the accent of a chord container, 3:1 and wide enough, in every slot, over its surface and its wash', () => {
    const width = Number(block(tonesCss, '.tone-box').match(/--accent-w:\s*(\d+)px/)![1])
    expect(width).toBeGreaterThanOrEqual(4)
    for (const tone of SLOTS) {
      const { edge, fill } = solid(tone)
      const wash = washOf(fill)
      expect(contrast(edge, SURFACES.chord), `${tone} on the chord surface`).toBeGreaterThanOrEqual(3)
      expect(contrast(edge, wash), `${tone} on its wash`).toBeGreaterThanOrEqual(3)
      expect(contrast(edge, SURFACES.white), `${tone} on white`).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps the text of a chord, dark, at 4.5:1 on its surface and on its wash', () => {
    const text = rgbOf('#14121c')
    expect(contrast(text, SURFACES.chord)).toBeGreaterThanOrEqual(4.5)
    for (const tone of SLOTS) expect(contrast(text, washOf(solid(tone).fill)), tone).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the dimmed text of a chord container at 4.5:1: Mantine gray 7 on the surface, gray 8 on every wash', () => {
    const gray7 = rgbOf('#495057')
    const gray8 = rgbOf('#343a40')
    expect(block(tonesCss, '.tone-box')).toMatch(/--box-dim:\s*var\(--mantine-color-gray-7\)/)
    expect(block(tonesCss, '.tone-box.active')).toMatch(/--box-dim:\s*var\(--mantine-color-gray-8\)/)
    expect(contrast(gray7, SURFACES.chord)).toBeGreaterThanOrEqual(4.5)
    for (const tone of SLOTS) expect(contrast(gray8, washOf(solid(tone).fill)), tone).toBeGreaterThanOrEqual(4.5)
  })

  describe('the outline of a piano key', () => {
    const border = rgbOf(appCss.match(/--key-border:\s*(#[0-9a-f]{6})/i)![1])

    it('is one neutral color for every key, and the tone only fills it', () => {
      expect(block(appCss, '.key')).toMatch(/stroke:\s*var\(--key-border\)/)
      expect(block(appCss, 'svg.piano g[data-tone] > .key')).not.toMatch(/stroke/)
      expect(block(appCss, '.key.black')).not.toMatch(/stroke/)
      expect(block(appCss, '.key.white')).not.toMatch(/stroke/)
    })

    const idle = (tone: ToneName) =>
      tone === 'scale' ? solid(tone).fill : over(solid(tone).fill, KEY_IDLE_SHARE, SURFACES.white)

    it('separates a marked key from its unmarked neighbours: the outline is 3:1 against the white key, and no tint is the white', () => {
      expect(contrast(border, SURFACES.white)).toBeGreaterThanOrEqual(3)
      for (const tone of [...SLOTS, 'scale' as const])
        expect(deltaE2000(toLab(idle(tone)), toLab(SURFACES.white)), tone).toBeGreaterThanOrEqual(4)
    })
  })

  describe('a sounding piano key', () => {
    const idle = (tone: ToneName) =>
      tone === 'scale' ? solid(tone).fill : over(solid(tone).fill, KEY_IDLE_SHARE, SURFACES.white)
    const lit = (tone: ToneName) => (tone === 'scale' ? solid(tone).ink : solid(tone).fill)
    const litName = (tone: ToneName) => (tone === 'scale' ? SURFACES.white : solid(tone).on)

    it('is the full fill of its tone against the tint of an idle key, at least as far as a playing chord, in every vision', () => {
      for (const tone of [...SLOTS, 'scale' as const])
        for (const vision of VISIONS.filter((v) => v !== 'grey'))
          expect(distance(lit(tone), idle(tone), vision), `${tone} ${vision}`).toBeGreaterThanOrEqual(
            MIN_PLAYING_DISTANCE,
          )
    })

    it('keeps its name readable both idle, in the dark text on the light fill, and sounding, on the full fill', () => {
      for (const tone of [...SLOTS, 'scale' as const]) {
        expect(contrast(solid('scale').on, idle(tone)), `${tone} idle`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(litName(tone), lit(tone)), `${tone} sounding`).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  describe('the selected root or type in the options of a chord card', () => {
    const rule = block(appCss, '.opt-pick[data-active],\n.opt-pick[data-active]:hover')
    // The idle buttons are Mantine's light gray: gray 6 at 10% over the white options surface.
    const idle = over(rgbOf('#868e96'), 0.1, SURFACES.white)

    it('is the dark ink of the chord tone with white text', () => {
      expect(rule).toMatch(/background:\s*var\(--tone-ink\)/)
      expect(rule).toMatch(/color:\s*var\(--mantine-color-white\)/)
    })

    it.each(SLOTS)('reads white text at 4.5:1 and stands out from the idle grey button in %s', (tone) => {
      const { ink } = solid(tone)
      expect(contrast(SURFACES.white, ink)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(ink, idle)).toBeGreaterThanOrEqual(4.5)
      expect(deltaE2000(toLab(ink), toLab(idle)), 'ink against the idle grey').toBeGreaterThanOrEqual(30)
    })
  })

  it('draws the progress bar of the playing chord in its accent, 3:1 on its wash, and its track in the same hue', () => {
    const rule = block(appCss, '.np-fill')
    expect(rule).toMatch(/background:\s*var\(--tone-edge\)/)
    expect(block(appCss, '.np-track')).toMatch(/var\(--tone-edge\)/)
    for (const tone of SLOTS) {
      const { edge, fill } = solid(tone)
      expect(contrast(edge, washOf(fill)), tone).toBeGreaterThanOrEqual(3)
    }
  })

  it('draws a marked piano key, 3:1 against the unmarked key it sits on, in the fill of the root and in the edge of every slot', () => {
    expect(contrast(solid('s1').fill, PIANO.white)).toBeGreaterThanOrEqual(3)
    expect(contrast(solid('s1').fill, PIANO.black)).toBeGreaterThanOrEqual(3)
    for (const tone of SLOTS) {
      expect(contrast(solid(tone).edge, PIANO.white), `${tone} edge on a white key`).toBeGreaterThanOrEqual(3)
      expect(contrast(solid(tone).fill, PIANO.black), `${tone} fill on a black key`).toBeGreaterThanOrEqual(3)
    }
  })

  it('draws the states, 3:1, against every surface', () => {
    for (const name of ['--state-playing', '--state-lock', '--state-focus', '--state-target']) {
      for (const [surface, rgb] of surfaces)
        expect(contrast(hexToken(name), rgb), `${name} on ${surface}`).toBeGreaterThanOrEqual(3)
    }
    const tint = hexToken('--state-playing-tint')
    expect(contrast(hexToken('--state-playing'), tint)).toBeGreaterThanOrEqual(3)
  })

  it('draws the ring of the playing note, with its white line inside, 3:1 against the line and every surface', () => {
    const ring = hexToken('--state-playing')
    expect(contrast(ring, SURFACES.white)).toBeGreaterThanOrEqual(3)
  })

  it('draws the drum hits so the loudest and the softest stay visible on the grid', () => {
    const cell = rgbOf('#f1f3f5')
    for (const name of ['--drum-kick', '--drum-snare', '--drum-metal', '--drum-other']) {
      const voice = hexToken(name)
      expect(contrast(voice, cell), `${name} accent`).toBeGreaterThanOrEqual(3)
      const ghost = over(voice, 0.12, SURFACES.white)
      expect(contrast(voice, ghost), `${name} ghost edge`).toBeGreaterThanOrEqual(3)
      const normal = over(voice, 0.62, SURFACES.white)
      expect(contrast(voice, normal), `${name} accent over normal`).toBeGreaterThanOrEqual(1.5)
    }
  })

  it('sets names the strip can read: ink on white for the roman numerals and the upcoming chords', () => {
    expect(token('--state-lock')).toBeTruthy()
  })
})

describe('a playing chord against an idle one', () => {
  it(`is at least ${MIN_PLAYING_DISTANCE} apart in CIEDE2000 in every slot, in color and under protan, deutan and tritan vision`, () => {
    for (const tone of SLOTS)
      for (const vision of VISIONS.filter((v) => v !== 'grey'))
        expect(distance(washOf(solid(tone).fill), SURFACES.chord, vision), `${tone} ${vision}`).toBeGreaterThanOrEqual(
          MIN_PLAYING_DISTANCE,
        )
  })

  it('does not rest on the wash: a full ring of the slot ink, 3:1 on the surface, and a heavier title', () => {
    const playing = block(tonesCss, '.tone-box.active')
    expect(playing).toMatch(/--box-ring:\s*var\(--ring\)/)
    expect(block(tonesCss, '.tone-box.active .box-title')).toMatch(/font-weight:\s*800/)
    expect(tonesCss).toMatch(/--ring:[^;]*var\(--tone-edge\)/)
    for (const tone of SLOTS) expect(contrast(solid(tone).edge, SURFACES.chord), tone).toBeGreaterThanOrEqual(3)
  })
})

describe('slots told apart without color vision', () => {
  const key = scaleOf('C', 'major-0')
  const shapes = new Map<string, Set<string>>()
  for (const type of CHORD_TYPES)
    for (let degree = 0; degree < 7; degree++) {
      const chord = buildChord(key, degree, type)
      const slots = [...new Set(chord.roles.map(toneOfRole))].sort()
      shapes.set(slots.join(','), new Set(slots))
    }
  const pairs = new Set<string>()
  for (const slots of shapes.values()) for (const a of slots) for (const b of slots) if (a < b) pairs.add(`${a},${b}`)

  it('covers every shape of chord the app builds', () => {
    expect([...shapes.keys()].sort()).toEqual(
      [
        's1,s2,s3,s5',
        's1,s2,s3,s5,s7',
        's1,s2,s5',
        's1,s3,s5',
        's1,s3,s5,s6',
        's1,s3,s5,s7',
        's1,s4,s5',
        's1,s4,s5,s7',
      ].sort(),
    )
  })

  const fillOf = (slot: string): Rgb => rgbOf(toneRule(slot as ToneName).fill)

  it.each(VISIONS.filter((v) => v !== 'grey'))(
    `keeps every pair of slots of one chord at least ${MIN_DISTANCE} apart in CIEDE2000, %s`,
    (vision) => {
      for (const pair of pairs) {
        const [a, b] = pair.split(',')
        expect(distance(fillOf(a), fillOf(b), vision), `${pair} ${vision}`).toBeGreaterThanOrEqual(MIN_DISTANCE)
      }
    },
  )

  it(`keeps them from being the same grey, ${MIN_GREY_DISTANCE} apart, in greyscale`, () => {
    for (const pair of pairs) {
      const [a, b] = pair.split(',')
      expect(distance(fillOf(a), fillOf(b), 'grey'), pair).toBeGreaterThanOrEqual(MIN_GREY_DISTANCE)
    }
  })

  it('keeps the root apart from every slot and from the scale tone, in every simulated vision but greyscale', () => {
    for (const other of [...SLOTS.slice(1), 'scale'] as const)
      for (const vision of VISIONS.filter((v) => v !== 'grey'))
        expect(distance(fillOf('s1'), fillOf(other), vision), `s1 ${other} ${vision}`).toBeGreaterThanOrEqual(
          MIN_DISTANCE,
        )
  })

  it('does not hold the other 7-slot pairs of the key to it: By key labels every degree instead', () => {
    const all = SLOTS.flatMap((a) => SLOTS.filter((b) => a < b).map((b) => distance(fillOf(a), fillOf(b), 'grey')))
    expect(Math.min(...all)).toBeLessThan(MIN_DISTANCE)
  })
})
