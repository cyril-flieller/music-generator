import { describe, expect, it } from 'vitest'
import { toneLook } from '../components/toolTones'
import { buildChord, CHORD_TYPES } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { contrast, deltaE2000, distance, over, simulate, toLab, VISIONS, type Rgb } from '../test/color'
import {
  SCHEMES,
  SCOPES,
  TONES,
  appCss,
  block,
  hexToken,
  resolve,
  rgbOf,
  surfacesOf,
  toneRule,
  toneScope,
  tonesCss,
  toolsCss,
  token,
  type Scheme,
  type ToneName,
} from '../test/tokens'
import songCss from '../styles/song.css?raw'
import neckCss from '../styles/neck.css?raw'
import guitarCss from '../styles/guitar.css?raw'
import { SLOTS, toneOfRole } from './tones'

const OKABE_ITO = ['#d55e00', '#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#cc79a7']
const VERMILION = '#d55e00'
// The distance, in CIEDE2000, that two slots of one chord keep from each other under the simulated color deficiencies.
const MIN_DISTANCE = 10
// Without any color at all the hues of the root and of the 3rd, 4th and 5th sit on the same grey. Labels and the root
// marker carry them there, so greyscale only has to keep them from being the same grey.
const MIN_GREY_DISTANCE = 3
// How far a playing container sits from an idle one, in CIEDE2000, under every simulated color vision.
const MIN_PLAYING_DISTANCE = 8
// How far, in Lab hue, a dark fill may drift from the Okabe-Ito hue it keeps the identity of.
const MAX_HUE_DRIFT = 12

const labHue = (rgb: Rgb) => {
  const [, a, b] = toLab(rgb)
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
}
const hueGap = (a: Rgb, b: Rgb) => {
  const d = Math.abs(labHue(a) - labHue(b))
  return Math.min(d, 360 - d)
}

// Every contrast and CVD check below runs once per color scheme, on the tokens of that scheme.
describe.each(SCHEMES)('%s scheme', (scheme: Scheme) => {
  const scope = SCOPES[scheme]
  const S = surfacesOf(scope)
  const hex = (name: string) => hexToken(name, scope)
  const color = (value: Rgb | 'transparent'): Rgb => (value === 'transparent' ? S.base : value)

  const solid = (tone: ToneName) => {
    const rule = toneRule(tone, scope)
    return {
      fill: color(rule.fill),
      ink: color(rule.ink),
      tint: color(rule.tint),
      on: color(rule.on),
      edge: color(rule.edge),
    }
  }
  const toneColor = (tone: ToneName, name: string) => color(resolve(`var(${name})`, toneScope(tone, scope)))
  // What a chord container is painted with: its wash while it plays, its tint eased toward the surface at rest.
  const washOf = (tone: ToneName): Rgb => toneColor(tone, '--tone-wash')
  const surfaceOf = (tone: ToneName): Rgb => toneColor(tone, '--tone-surface')
  const keyIdle = (tone: ToneName): Rgb => toneColor(tone, '--tone-key-idle')
  const surfaces = Object.entries(S)
  const TEXT = hex('--text-strong')
  const PIANO = { white: hex('--key-white'), black: hex('--key-black') }

  describe('the palette', () => {
    it.runIf(scheme === 'light')('is Okabe-Ito, with vermilion for the root', () => {
      const fills = SLOTS.map((s) => resolve(`var(--${s}-fill)`, scope) as Rgb)
      expect(fills.map(([r, g, b]) => rgbHex(r, g, b)).sort()).toEqual([...OKABE_ITO].sort())
    })

    it.runIf(scheme === 'dark')('keeps the Okabe-Ito hue of every slot, tuned to hold on the dark surfaces', () => {
      const light = SCOPES.light
      for (const slot of SLOTS) {
        const was = resolve(`var(--${slot}-fill)`, light) as Rgb
        const now = resolve(`var(--${slot}-fill)`, scope) as Rgb
        expect(hueGap(was, now), slot).toBeLessThanOrEqual(MAX_HUE_DRIFT)
      }
    })

    it('keeps vermilion for the root', () => {
      expect(rgbHex(...solid('s1').fill)).toBe(VERMILION)
    })

    it('keeps the dark scheme from changing which tones exist: the same names, only other values', () => {
      for (const name of SCOPES.light.keys()) expect(scope.has(name), name).toBe(true)
    })

    it('reads dark text on the root, which white text does not at 4.5:1', () => {
      const root = solid('s1')
      expect(contrast(root.on, root.fill)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(rgbOf('#ffffff'), root.fill)).toBeLessThan(4.5)
    })

    it('keeps red for destructive actions and clipping, away from every state and drum voice', () => {
      const reds = ['#ff6b6b', '#fa5252', '#f03e3e', '#e03131'].map((hexa) => toLab(rgbOf(hexa)))
      const away = (c: Rgb) => Math.min(...reds.map((red) => deltaE2000(toLab(c), red)))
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
        expect(away(hex(name)), name).toBeGreaterThan(20)
      for (const tone of SLOTS.slice(1)) expect(away(solid(tone).fill), tone).toBeGreaterThan(20)
      expect(away(solid('s1').fill), 'the vermilion of the root').toBeGreaterThan(15)
    })

    it('defines every tone once, with its fill, ink, tint, on and edge resolving to a color', () => {
      for (const tone of TONES) for (const value of Object.values(toneRule(tone, scope))) expect(value).toBeTruthy()
    })
  })

  const rgbHex = (r: number, g: number, b: number) =>
    '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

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
        expect(contrast(edge, S.wood)).toBeGreaterThanOrEqual(3)
        expect(contrast(ink, tint)).toBeGreaterThanOrEqual(4.5)
      })
    })

    describe('out', () => {
      const { ink, edge } = solid('out')
      it('is hollow: ink and a dashed edge on the surfaces', () => {
        expect(toneRule('out', scope).fill).toBe('transparent')
        for (const [name, surface] of surfaces) {
          expect(contrast(ink, surface), name).toBeGreaterThanOrEqual(4.5)
          expect(contrast(edge, surface), name).toBeGreaterThanOrEqual(3)
        }
      })
    })

    it('shares one surface between the chord chip and the chord card: the tint at rest, the wash when active, no accent', () => {
      expect(block(tonesCss, '.tone-box,\n.chord-chip')).toMatch(/--box-bg:\s*var\(--tone-surface\)/)
      expect(block(tonesCss, '.tone-box.active,\n.chord-chip.active')).toMatch(
        /--box-bg:\s*var\(--tone-surface-active\)/,
      )
      expect(tonesCss).toMatch(/--tone-surface:\s*color-mix\(in srgb,\s*var\(--tone-tint\)/)
      expect(tonesCss).toMatch(/--tone-surface-active:\s*var\(--tone-wash\)/)
      expect(tonesCss).not.toMatch(/--accent-w|\.accent\b|\.flush\b/)
    })

    it('draws the lock ring of a chord container, 3:1, in every slot, over its tint and its wash', () => {
      expect(block(tonesCss, '.tone-box.locked,\n.chord-chip.locked')).toMatch(
        /--box-lock:\s*inset[^;]*var\(--tone-edge\)/,
      )
      for (const tone of SLOTS) {
        const { edge } = solid(tone)
        expect(contrast(edge, surfaceOf(tone)), `${tone} on its tint`).toBeGreaterThanOrEqual(3)
        expect(contrast(edge, washOf(tone)), `${tone} on its wash`).toBeGreaterThanOrEqual(3)
      }
    })

    it('keeps the text of a chord at 4.5:1 on its tint and on its wash', () => {
      for (const tone of SLOTS) {
        expect(contrast(TEXT, surfaceOf(tone)), `${tone} tint`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(TEXT, washOf(tone)), `${tone} wash`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('keeps the dimmed text of a chord container at 4.5:1: the muted text on every tint, the body text on every wash', () => {
      const muted = hex('--text-muted')
      const body = hex('--text-body')
      expect(block(tonesCss, '.tone-box,\n.chord-chip')).toMatch(/--box-dim:\s*var\(--text-muted\)/)
      expect(block(tonesCss, '.tone-box.active,\n.chord-chip.active')).toMatch(/--box-dim:\s*var\(--text-body\)/)
      expect(contrast(muted, S.base)).toBeGreaterThanOrEqual(4.5)
      for (const tone of SLOTS) expect(contrast(muted, surfaceOf(tone)), `${tone} tint`).toBeGreaterThanOrEqual(4.5)
      for (const tone of SLOTS) expect(contrast(body, washOf(tone)), `${tone} wash`).toBeGreaterThanOrEqual(4.5)
    })

    it('keeps the dimmed text at 4.5:1 on every surface it sits on, and the Mantine dimmed color follows it', () => {
      const dimmed = hex('--text-dimmed')
      expect(block(tonesCss, ':root[data-mantine-color-scheme]')).toMatch(
        /--mantine-color-dimmed:\s*var\(--text-dimmed\)/,
      )
      const names = [
        '--page',
        '--surface',
        '--surface-raised',
        '--surface-subtle',
        '--surface-sunken',
        '--surface-chord',
        '--state-playing-tint',
      ]
      for (const name of names) {
        expect(contrast(dimmed, color(resolve(`var(${name})`, scope))), name).toBeGreaterThanOrEqual(4.5)
      }
      expect(block(songCss, '.part-card.playing')).toMatch(/--mantine-color-dimmed:\s*var\(--text-muted\)/)
      expect(contrast(hex('--text-muted'), color(resolve('var(--state-playing-wash)', scope)))).toBeGreaterThanOrEqual(
        4.5,
      )
    })

    describe('a dot of a neck or a chord diagram, drawn without an outline', () => {
      const soft = Number.parseFloat(token('--dot-soft', scope))

      it('keeps the name of a quiet dot, 4.5:1, on the wash of its ink over every surface', () => {
        const body = hex('--text-body')
        for (const tone of TONES)
          for (const [name, surface] of surfaces) {
            const { ink } = solid(tone)
            expect(contrast(body, over(ink, soft, surface)), `${tone} on ${name}`).toBeGreaterThanOrEqual(4.5)
          }
      })

      it('keeps the name on the full fill of a dot, 4.5:1, for the tones that are filled', () => {
        for (const tone of [...SLOTS, 'scale' as const])
          expect(contrast(solid(tone).on, solid(tone).fill), tone).toBeGreaterThanOrEqual(4.5)
      })

      it('draws no stroke on a dot, a halo or a slice, in the neck and in the diagram', () => {
        for (const sel of ['.neck-dot', '.neck-root', '.neck-playing', '.neck-ring'])
          expect(block(neckCss, sel), sel).not.toMatch(/stroke/)
        for (const sel of ['.dot', '.dot-root', '.open-string'])
          expect(block(guitarCss, sel), sel).not.toMatch(/stroke/)
      })
    })

    describe('the outline of a piano key', () => {
      const border = hex('--key-border')

      it('is one neutral color for every key, and the tone only fills it', () => {
        expect(block(appCss, '.key')).toMatch(/stroke:\s*var\(--key-border\)/)
        expect(block(appCss, 'svg.piano g[data-tone] > .key')).not.toMatch(/stroke/)
        expect(block(appCss, '.key.black')).not.toMatch(/stroke/)
        expect(block(appCss, '.key.white')).not.toMatch(/stroke/)
      })

      const idle = (tone: ToneName) => (tone === 'scale' ? solid(tone).fill : keyIdle(tone))

      it('stays visible on the white keys and the black ones, and on the surface around the piano', () => {
        expect(contrast(border, PIANO.white)).toBeGreaterThanOrEqual(3)
        if (scheme === 'dark') expect(contrast(border, PIANO.black)).toBeGreaterThanOrEqual(3)
        expect(contrast(border, S.base)).toBeGreaterThanOrEqual(3)
      })

      it('keeps the white keys light and the black keys near black, in both schemes', () => {
        const [l] = toLab(PIANO.white)
        const [k] = toLab(PIANO.black)
        expect(l).toBeGreaterThan(75)
        expect(k).toBeLessThan(15)
      })

      it('separates a marked key from its unmarked neighbours: no tint is the white key', () => {
        for (const tone of [...SLOTS, 'scale' as const])
          expect(deltaE2000(toLab(idle(tone)), toLab(PIANO.white)), tone).toBeGreaterThanOrEqual(4)
      })
    })

    describe('a sounding piano key', () => {
      const idle = (tone: ToneName) => (tone === 'scale' ? solid(tone).fill : keyIdle(tone))
      const lit = (tone: ToneName) => (tone === 'scale' ? solid(tone).ink : solid(tone).fill)
      const litName = (tone: ToneName) => (tone === 'scale' ? hex('--key-lit-on') : solid(tone).on)
      const idleName = (tone: ToneName) => (tone === 'scale' ? solid('scale').on : hex('--key-idle-on'))

      it('is the full fill of its tone against the tint of an idle key, at least as far as a playing chord, in every vision', () => {
        for (const tone of [...SLOTS, 'scale' as const])
          for (const vision of VISIONS.filter((v) => v !== 'grey'))
            expect(distance(lit(tone), idle(tone), vision), `${tone} ${vision}`).toBeGreaterThanOrEqual(
              MIN_PLAYING_DISTANCE,
            )
      })

      it('keeps its name readable both idle and sounding, on the full fill', () => {
        for (const tone of [...SLOTS, 'scale' as const]) {
          expect(contrast(idleName(tone), idle(tone)), `${tone} idle`).toBeGreaterThanOrEqual(4.5)
          expect(contrast(litName(tone), lit(tone)), `${tone} sounding`).toBeGreaterThanOrEqual(4.5)
        }
      })
    })

    describe('the selected root or type in the options of a chord card', () => {
      const rule = block(appCss, '.opt-pick[data-active],\n.opt-pick[data-active]:hover')
      // The idle buttons are Mantine's gray light variant: gray 6 at 10% over the options surface.
      const options = hex('--surface-raised')
      const idle = over(rgbOf('#868e96'), scheme === 'light' ? 0.1 : 0.15, options)

      it('is the ink of the chord tone with the text that reads on it', () => {
        expect(rule).toMatch(/background:\s*var\(--tone-ink\)/)
        expect(rule).toMatch(/color:\s*var\(--on-ink\)/)
      })

      it('is the same for the quality of the chord', () => {
        const quality = block(appCss, '.opt-choice[data-active],\n.opt-choice[data-active]:hover')
        expect(quality).toMatch(/background:\s*var\(--tone-ink\)/)
        expect(quality).toMatch(/color:\s*var\(--on-ink\)/)
      })

      it.each(SLOTS)('reads its text at 4.5:1 and stands out from the idle grey button in %s', (tone) => {
        const { ink } = solid(tone)
        expect(contrast(hex('--on-ink'), ink)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(ink, idle)).toBeGreaterThanOrEqual(scheme === 'light' ? 4.5 : 3)
        expect(deltaE2000(toLab(ink), toLab(idle)), 'ink against the idle grey').toBeGreaterThanOrEqual(30)
      })
    })

    it('draws the progress bar of the playing chord in its accent, 3:1 on its wash, and its track in the same hue', () => {
      const rule = block(appCss, '.np-fill')
      expect(rule).toMatch(/background:\s*var\(--tone-edge\)/)
      expect(block(appCss, '.np-track')).toMatch(/var\(--tone-edge\)/)
      for (const tone of SLOTS) expect(contrast(solid(tone).edge, washOf(tone)), tone).toBeGreaterThanOrEqual(3)
    })

    it('draws a marked piano key, 3:1, against the black key it sits on, in the fill of every slot', () => {
      for (const tone of SLOTS)
        expect(contrast(solid(tone).fill, PIANO.black), `${tone} fill`).toBeGreaterThanOrEqual(3)
    })

    it.runIf(scheme === 'light')(
      'draws a marked piano key, 3:1, against a white key, in the root and in the edge of every slot',
      () => {
        expect(contrast(solid('s1').fill, PIANO.white)).toBeGreaterThanOrEqual(3)
        for (const tone of SLOTS)
          expect(contrast(solid(tone).edge, PIANO.white), `${tone} edge`).toBeGreaterThanOrEqual(3)
      },
    )

    it('draws the states, 3:1, against every surface', () => {
      for (const name of ['--state-playing', '--state-lock', '--state-focus', '--state-target']) {
        for (const [surface, rgb] of surfaces)
          expect(contrast(hex(name), rgb), `${name} on ${surface}`).toBeGreaterThanOrEqual(3)
      }
      expect(contrast(hex('--state-playing'), hex('--state-playing-tint'))).toBeGreaterThanOrEqual(3)
    })

    it('draws the ring of the playing note, with the surface line inside, 3:1 against every surface', () => {
      const ring = hex('--state-playing')
      for (const [name, surface] of surfaces) expect(contrast(ring, surface), name).toBeGreaterThanOrEqual(3)
    })

    it('draws the drum hits so the loudest and the softest stay visible on the grid', () => {
      const cell = hex('--surface-sunken')
      for (const name of ['--drum-kick', '--drum-snare', '--drum-metal', '--drum-other']) {
        const voice = hex(name)
        expect(contrast(voice, cell), `${name} accent`).toBeGreaterThanOrEqual(3)
        const ghost = over(voice, 0.12, S.base)
        expect(contrast(voice, ghost), `${name} ghost edge`).toBeGreaterThanOrEqual(3)
        const normal = over(voice, 0.62, S.base)
        expect(contrast(voice, normal), `${name} accent over normal`).toBeGreaterThanOrEqual(1.5)
      }
    })

    describe('the four drone modulators', () => {
      const MODS = ['--mod-1', '--mod-2', '--mod-3', '--mod-4']
      const colors = MODS.map(hex)
      const taken = [
        '--state-playing',
        '--state-lock',
        '--tool-action-on-bg',
        '--drum-kick',
        '--drum-snare',
        '--drum-metal',
        '--drum-other',
      ]

      it('stay away from the playing violet, the action blue and every drum voice', () => {
        for (const [i, mod] of colors.entries())
          for (const name of taken)
            expect(distance(mod, hex(name), 'normal'), `${MODS[i]} against ${name}`).toBeGreaterThanOrEqual(15)
      })

      it('stay away from the reds kept for danger and clipping', () => {
        const reds = ['#ff6b6b', '#fa5252', '#f03e3e', '#e03131'].map((hexa) => toLab(rgbOf(hexa)))
        for (const [i, mod] of colors.entries())
          expect(Math.min(...reds.map((red) => deltaE2000(toLab(mod), red))), MODS[i]).toBeGreaterThan(15)
      })

      it('are told apart from each other in color, and their number does the rest for the other visions', () => {
        for (let a = 0; a < 4; a++)
          for (let b = a + 1; b < 4; b++)
            expect(distance(colors[a], colors[b], 'normal'), `${MODS[a]} and ${MODS[b]}`).toBeGreaterThanOrEqual(20)
      })

      it('read as a line or a range, 3:1, on the page surface and on the sunken one of a curve', () => {
        for (const [i, mod] of colors.entries()) {
          expect(contrast(mod, S.base), `${MODS[i]} on the surface`).toBeGreaterThanOrEqual(3)
          expect(contrast(mod, hex('--surface-sunken')), `${MODS[i]} on the sunken surface`).toBeGreaterThanOrEqual(3)
        }
      })

      it('carry the number of the modulator at 4.5:1', () => {
        for (const [i, mod] of colors.entries())
          expect(contrast(hex('--mod-on'), mod), `${MODS[i]} badge`).toBeGreaterThanOrEqual(4.5)
      })
    })

    it('sets names the strip can read: a lock color for the roman numerals and the upcoming chords', () => {
      expect(hex('--state-lock')).toBeTruthy()
    })
  })

  describe('a playing chord against an idle one', () => {
    it(`is at least ${MIN_PLAYING_DISTANCE} apart in CIEDE2000 in every slot, in color and under protan, deutan and tritan vision`, () => {
      for (const tone of SLOTS)
        for (const vision of VISIONS.filter((v) => v !== 'grey'))
          expect(distance(washOf(tone), surfaceOf(tone), vision), `${tone} ${vision}`).toBeGreaterThanOrEqual(
            MIN_PLAYING_DISTANCE,
          )
    })

    it('does not rest on the wash alone: the title and the symbol are heavier', () => {
      expect(block(tonesCss, '.tone-box.active .box-title')).toMatch(/font-weight:\s*800/)
      expect(block(appCss, '.chord-chip.active')).toMatch(/font-weight:\s*800/)
    })
  })

  describe('what is current: playing, or selected while nothing plays', () => {
    // A part card is the translucent surface over the page at rest, and its wash while it plays.
    const idle = over(S.base, 0.8, S.page)
    const wash = hex('--state-playing-wash')
    const tint = hex('--state-playing-tint')

    it(`keeps a playing part card ${MIN_PLAYING_DISTANCE} apart in CIEDE2000 from an idle one, in color and under protan, deutan and tritan vision`, () => {
      for (const vision of VISIONS.filter((v) => v !== 'grey'))
        expect(distance(wash, idle, vision), vision).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
    })

    it('has no outline or ring on the part card: a flat wash and a bar in the playing hue, 3:1 on it', () => {
      const rule = block(songCss, '.part-card.playing')
      expect(rule).toMatch(/background:\s*var\(--state-playing-wash\)/)
      expect(rule).not.toMatch(/outline|box-shadow/)
      expect(block(songCss, '.part-progress-fill')).toMatch(/background:\s*var\(--state-playing\)/)
      expect(contrast(hex('--state-playing'), wash)).toBeGreaterThanOrEqual(3)
    })

    it('keeps its text at 4.5:1: the strong text for the names, the muted text for the dimmed text', () => {
      for (const surface of [wash, tint]) {
        expect(contrast(TEXT, surface)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(hex('--text-muted'), surface)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('shares one token for both: a selected strip and a selected card are the playing tint, fill only, no outline', () => {
      const strip = block(appCss, '.mx-strip.selected')
      expect(strip).toMatch(/background:\s*var\(--state-playing-tint\)/)
      expect(strip).toMatch(/border-color:\s*transparent/)
      expect(strip).not.toMatch(/outline|box-shadow|tool-action-bg/)
      const card = block(appCss, '.pp-card.active')
      expect(card).toMatch(/background:\s*var\(--state-playing-tint\)/)
      expect(card).not.toMatch(/outline|box-shadow|border-color|tool-action/)
      expect(appCss).not.toMatch(/--selection-/)
    })

    it('tells the tint, for what is selected, from the wash, for what plays', () => {
      for (const vision of VISIONS.filter((v) => v !== 'grey'))
        expect(distance(wash, tint, vision), vision).toBeGreaterThanOrEqual(3)
    })
  })

  describe('the action buttons', () => {
    const tool = (name: string) => hex(name)
    const idle = tool('--tool-action-bg')
    const idleHover = tool('--tool-action-bg-hover')
    const ink = tool('--tool-action-ink')
    const on = tool('--tool-action-on-bg')
    const onHover = tool('--tool-action-on-bg-hover')
    const onInk = tool('--tool-action-on-ink')
    const edge = tool('--tool-action-edge')
    const playingWash = hex('--state-playing-wash')
    const playingTint = hex('--state-playing-tint')
    // Every surface a chord chip or card of the two blue slots wears, at rest, active and as a bare tint.
    const blueChips = (['s2', 's5'] as const).flatMap((tone) => [surfaceOf(tone), washOf(tone), solid(tone).tint])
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
      expect(distance(idle, on, 'normal')).toBeGreaterThanOrEqual(scheme === 'light' ? 30 : 22)
    })

    it('read at 4.5:1: the blue ink on the light tile, hovered or not, and its text on the stronger blue', () => {
      expect(contrast(ink, idle)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(ink, idleHover)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(onInk, on)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(onInk, onHover)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(on, S.base), 'the focus ring of a filled tool on the page').toBeGreaterThanOrEqual(3)
    })

    it('stay apart from the playing violet and from the sky blue and blue chips', () => {
      const others = [
        ['the playing wash', playingWash],
        ...blueChips.map((c, i) => [`chip surface ${i}`, c] as const),
      ] as const
      for (const [name, surface] of others) {
        expect(distance(idle, surface, 'normal'), name).toBeGreaterThanOrEqual(scheme === 'light' ? 7 : 5)
        // A pastel blue cannot stay far from a pastel sky blue under protan, deutan or tritan vision: the floor only keeps it
        // from vanishing into one, and the shape (an icon tile, never a chip with a name) does the rest.
        for (const vision of visions)
          expect(distance(idle, surface, vision), `${name} ${vision}`).toBeGreaterThanOrEqual(1.5)
      }
      expect(distance(on, playingWash, 'normal')).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
      for (const vision of visions)
        expect(distance(on, playingWash, vision), `on ${vision}`).toBeGreaterThanOrEqual(MIN_PLAYING_DISTANCE)
    })

    it('stay distinct on a selected surface, the pale violet of what is current: a 3:1 edge, ink at 4.5:1', () => {
      expect(block(appCss, '.mx-strip.selected')).toMatch(/--tool-edge:\s*var\(--tool-action-edge\)/)
      expect(block(appCss, '.part-card.playing')).toMatch(/--tool-edge:\s*var\(--tool-action-edge\)/)
      expect(block(toolsCss, '.tool-action')).toMatch(/inset 0 0 0 1px var\(--tool-edge,\s*transparent\)/)
      for (const [name, surface] of [
        ['the selected tint', playingTint],
        ['the playing wash', playingWash],
      ] as const) {
        for (const vision of VISIONS)
          expect(
            contrast(simulate(edge, vision), simulate(surface, vision)),
            `edge on ${name} ${vision}`,
          ).toBeGreaterThanOrEqual(3)
        expect(contrast(ink, idle), 'ink on the tile').toBeGreaterThanOrEqual(4.5)
        expect(distance(idle, surface, 'normal'), `tile on ${name}`).toBeGreaterThanOrEqual(3)
      }
    })
  })

  describe('the notes of the piano roll', () => {
    // The steps behind a note: the surface of a row out of the scale, the row of the scale, the tonic row (which a hovered row
    // takes too). The collapsed strip draws on the surface of its module, with no box.
    const steps: [string, Rgb][] = [
      ['row out of the scale', S.base],
      ['row of the scale', hex('--roll-bg-scale')],
      ['tonic row', hex('--roll-bg-tonic')],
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
      for (const [name, step] of steps) expect(worst(hex('--state-playing'), step), name).toBeGreaterThanOrEqual(3)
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

    const fillOf = (slot: string): Rgb => solid(slot as ToneName).fill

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
})
