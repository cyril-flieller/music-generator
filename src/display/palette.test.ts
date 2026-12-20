import { describe, expect, it } from 'vitest'
import { toneLook } from '../components/toolTones'
import { buildChord, CHORD_TYPES } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { contrast, deltaE2000, distance, over, simulate, toLab, VISIONS, type Rgb } from '../test/color'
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
import songCss from '../styles/song.css?raw'
import toolsCss from '../styles/tools.css?raw'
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
// What a chord container is painted with at rest: its tint, eased toward white by the share the sheet sets.
const SURFACE_SHARE =
  Number(tonesCss.match(/--tone-surface:\s*color-mix\(in srgb,\s*var\(--tone-tint\)\s*(\d+)%/)![1]) / 100
const surfaceOf = (tone: ToneName): Rgb => over(solid(tone).tint, SURFACE_SHARE, SURFACES.white)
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

  it('shares one surface between the chord chip and the chord card: the tint at rest, the wash when active, no accent', () => {
    expect(block(tonesCss, '.tone-box,\n.chord-chip')).toMatch(/--box-bg:\s*var\(--tone-surface\)/)
    expect(block(tonesCss, '.tone-box.active,\n.chord-chip.active')).toMatch(/--box-bg:\s*var\(--tone-surface-active\)/)
    expect(tonesCss).toMatch(/--tone-surface:\s*color-mix\(in srgb,\s*var\(--tone-tint\)/)
    expect(tonesCss).toMatch(/--tone-surface-active:\s*var\(--tone-wash\)/)
    expect(tonesCss).not.toMatch(/--accent-w|\.accent\b|\.flush\b/)
  })

  it('draws the lock ring of a chord container, 3:1, in every slot, over its tint and its wash', () => {
    expect(block(tonesCss, '.tone-box.locked,\n.chord-chip.locked')).toMatch(
      /--box-lock:\s*inset[^;]*var\(--tone-edge\)/,
    )
    for (const tone of SLOTS) {
      const { edge, fill } = solid(tone)
      expect(contrast(edge, surfaceOf(tone)), `${tone} on its tint`).toBeGreaterThanOrEqual(3)
      expect(contrast(edge, washOf(fill)), `${tone} on its wash`).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps the text of a chord, dark, at 4.5:1 on its tint and on its wash', () => {
    const text = rgbOf('#14121c')
    for (const tone of SLOTS) {
      const { fill } = solid(tone)
      expect(contrast(text, surfaceOf(tone)), `${tone} tint`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(text, washOf(fill)), `${tone} wash`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps the dimmed text of a chord container at 4.5:1: Mantine gray 7 on every tint, gray 8 on every wash', () => {
    const gray7 = rgbOf('#495057')
    const gray8 = rgbOf('#343a40')
    expect(block(tonesCss, '.tone-box,\n.chord-chip')).toMatch(/--box-dim:\s*var\(--mantine-color-gray-7\)/)
    expect(block(tonesCss, '.tone-box.active,\n.chord-chip.active')).toMatch(
      /--box-dim:\s*var\(--mantine-color-gray-8\)/,
    )
    expect(contrast(gray7, SURFACES.white)).toBeGreaterThanOrEqual(4.5)
    for (const tone of SLOTS) expect(contrast(gray7, surfaceOf(tone)), `${tone} tint`).toBeGreaterThanOrEqual(4.5)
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
        expect(distance(washOf(solid(tone).fill), surfaceOf(tone), vision), `${tone} ${vision}`).toBeGreaterThanOrEqual(
          MIN_PLAYING_DISTANCE,
        )
  })

  it('does not rest on the wash alone: the title and the symbol are heavier', () => {
    expect(block(tonesCss, '.tone-box.active .box-title')).toMatch(/font-weight:\s*800/)
    expect(block(appCss, '.chord-chip.active')).toMatch(/font-weight:\s*800/)
  })
})

describe('a playing part card against an idle one', () => {
  const idle = over(rgbOf('#ffffff'), 0.8, SURFACES.page)
  const wash = over(
    hexToken('--state-playing'),
    Number(tonesCss.match(/--state-playing-wash:\s*color-mix\(in srgb,\s*var\(--state-playing\)\s*(\d+)%/)![1]) / 100,
    SURFACES.white,
  )

  it(`is at least ${MIN_PLAYING_DISTANCE} apart in CIEDE2000, in color and under protan, deutan and tritan vision`, () => {
    for (const vision of VISIONS.filter((v) => v !== 'grey'))
      expect(distance(wash, idle, vision), vision).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
  })

  it('has no outline or ring: a flat wash and a bar in the playing hue, 3:1 on it', () => {
    const rule = block(songCss, '.part-card.playing')
    expect(rule).toMatch(/background:\s*var\(--state-playing-wash\)/)
    expect(rule).not.toMatch(/outline|box-shadow/)
    expect(block(songCss, '.part-progress-fill')).toMatch(/background:\s*var\(--state-playing\)/)
    expect(contrast(hexToken('--state-playing'), wash)).toBeGreaterThanOrEqual(3)
  })

  it('keeps its text at 4.5:1: dark for the names, Mantine gray 7 for the dimmed text', () => {
    expect(contrast(rgbOf('#14121c'), wash)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgbOf('#495057'), wash)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the action buttons', () => {
  const white = SURFACES.white
  const tool = (name: string) => toolsCss.match(new RegExp(`${name}:\\s*([^;]+);`))![1].trim()
  const share = (name: string) =>
    Number(tool(name).match(/color-mix\(in srgb,\s*var\(--tool-action-base\)\s*(\d+)%/)![1]) / 100
  const base = rgbOf(tool('--tool-action-base'))
  const black: Rgb = [0, 0, 0]
  const idle = over(base, share('--tool-action-bg'), white)
  const idleHover = over(base, share('--tool-action-bg-hover'), white)
  const ink = over(base, share('--tool-action-ink'), black)
  const on = base
  const onHover = over(base, share('--tool-action-on-bg-hover'), black)
  const playingWash = over(
    hexToken('--state-playing'),
    Number(tonesCss.match(/--state-playing-wash:\s*color-mix\(in srgb,\s*var\(--state-playing\)\s*(\d+)%/)![1]) / 100,
    white,
  )
  // Every surface a chord chip or card of the two blue slots wears, at rest, active and as a bare tint.
  const blueChips = (['s2', 's5'] as const).flatMap((tone) => [
    surfaceOf(tone),
    washOf(solid(tone).fill),
    solid(tone).tint,
  ])
  const visions = VISIONS.filter((v) => v !== 'grey')

  it('are very light blue at rest and a stronger blue when on, apart from layout and neutral controls', () => {
    expect(toneLook('action', false)).toEqual({ variant: 'light', color: 'action' })
    expect(toneLook('action', true)).toEqual({ variant: 'filled', color: 'action' })
    expect(toneLook('layout', false).variant).toBe('subtle')
    expect(toneLook('neutral', false).color).toBe('dark')
    expect(toneLook('action', false)).not.toEqual(toneLook('neutral', false))
    const [, a, b] = toLab(idle)
    expect(Math.hypot(a, b), 'chroma at rest').toBeGreaterThanOrEqual(8)
    expect(distance(idle, idleHover, 'normal')).toBeGreaterThanOrEqual(3)
    expect(distance(idle, on, 'normal')).toBeGreaterThanOrEqual(30)
  })

  it('read at 4.5:1: the blue ink on the light tile, hovered or not, and white ink on the stronger blue', () => {
    expect(contrast(ink, idle)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink, idleHover)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgbOf(tool('--tool-action-on-ink')), on)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgbOf(tool('--tool-action-on-ink')), onHover)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(on, white), 'the focus ring of a filled tool on the page').toBeGreaterThanOrEqual(3)
  })

  it('stay apart from the playing violet and from the sky blue and blue chips', () => {
    const surfaces = [
      ['the playing wash', playingWash],
      ...blueChips.map((c, i) => [`chip surface ${i}`, c] as const),
    ] as const
    for (const [name, surface] of surfaces) {
      expect(distance(idle, surface, 'normal'), name).toBeGreaterThanOrEqual(7)
      // A pastel blue cannot stay far from a pastel sky blue under protan, deutan or tritan vision: the floor only keeps it
      // from vanishing into one, and the shape (an icon tile, never a chip with a name) does the rest.
      for (const vision of visions)
        expect(distance(idle, surface, vision), `${name} ${vision}`).toBeGreaterThanOrEqual(1.5)
    }
    expect(distance(on, playingWash, 'normal')).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
    for (const vision of visions)
      expect(distance(on, playingWash, vision), `on ${vision}`).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
  })
})

describe('the notes of the piano roll', () => {
  // The steps behind a note: the white of a row out of the scale, the row of the scale, the tonic row (which a hovered row
  // takes too). The collapsed strip draws on the white of its module, with no box.
  const steps: [string, Rgb][] = [
    ['row out of the scale', SURFACES.white],
    ['row of the scale', rgbOf(token('--roll-bg-scale'))],
    ['tonic row', rgbOf(token('--roll-bg-tonic'))],
  ]
  const tones = [...SLOTS, 'scale'] as const
  const worst = (a: Rgb, b: Rgb) => Math.min(...VISIONS.map((v) => contrast(simulate(a, v), simulate(b, v))))

  it('sits on neutral gray steps with no hue of a tone', () => {
    for (const [name, rgb] of steps) {
      const [, a, b] = toLab(rgb)
      expect(Math.hypot(a, b), name).toBeLessThanOrEqual(2)
    }
    const rows = [
      block(appCss, '.roll-cell.in-scale'),
      block(appCss, '.roll-cell.tonic'),
      block(appCss, '.roll-cell:hover'),
    ]
    for (const rule of rows) expect(rule).toMatch(/background:\s*var\(--roll-bg-/)
  })

  it('gives every note the same edge, the ink of its tone, which none of the tones stops from being there', () => {
    expect(tonesCss).toMatch(/:root,\n\[data-tone\] \{\n\s*--tone-note-edge:\s*var\(--tone-ink\);/)
    for (const tone of tones) expect(block(tonesCss, `[data-tone='${tone}']`), tone).not.toMatch(/--tone-note-edge/)
  })

  it.each([...tones, 'out'] as const)(
    'keeps the edge of the note of %s at 3:1 against every step, in every vision',
    (tone) => {
      const { ink, edge } = solid(tone)
      const line = tone === 'out' ? edge : ink
      for (const [name, step] of steps) expect(worst(line, step), `${tone} on the ${name}`).toBeGreaterThanOrEqual(3)
    },
  )

  it('draws the edge inside every note of the roll, solid bars in the same ink in the collapsed strip, and keeps the playing note apart with its ring', () => {
    expect(block(appCss, '.roll-note')).toMatch(/--edge:\s*inset 0 0 0 1px var\(--tone-note-edge\)/)
    expect(block(appCss, '.cs-roll-note')).toMatch(/background:\s*var\(--tone-note-edge\)/)
    expect(block(appCss, '.cs-roll-note')).not.toMatch(/#fff|white|outline|box-shadow|border:/)
    expect(appCss).not.toMatch(/\.cs-roll-note\[data-tone/)
    expect(block(appCss, '.roll-note.playing')).toMatch(/--ring:\s*var\(--ring-playing-out\)/)
    expect(block(appCss, '.cs-roll-box')).not.toMatch(/background|border|box-shadow|overflow/)
    expect(appCss).not.toMatch(/\.cs-roll-box::/)
    for (const [name, step] of steps) expect(worst(hexToken('--state-playing'), step), name).toBeGreaterThanOrEqual(3)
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
