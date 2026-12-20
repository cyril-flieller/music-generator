import tonesCss from '../styles/tones.css?raw'
import toolsCss from '../styles/tools.css?raw'
import { over, parseHex, type Rgb } from './color'

const rulesOf = (css: string, selector: string) => {
  const found: string[] = []
  for (let at = css.indexOf(`${selector} {`); at >= 0; at = css.indexOf(`${selector} {`, at + 1)) {
    found.push(css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)))
  }
  return found
}

export const block = (css: string, selector: string) => {
  const [first] = rulesOf(css, selector)
  if (first === undefined) throw new Error(`No rule for ${selector}`)
  return first
}

const declarations = (body: string) =>
  new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]))

const sheets = import.meta.glob<string>(
  ['../styles/*.css', '../components/mixer/*.css', '!../styles/tones.css', '!../styles/index.css'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
)
const appCss = Object.values(sheets).join('\n')

export const SCHEMES = ['light', 'dark'] as const
export type Scheme = (typeof SCHEMES)[number]
export type Scope = Map<string, string>

const DARK = ":root[data-mantine-color-scheme='dark']"
const tokenSheets = [tonesCss, toolsCss]
const merge = (...maps: Map<string, string>[]) => new Map(maps.flatMap((m) => [...m]))

// What every custom property is at the root of the page, under one color scheme: the light values, and over them the ones
// the dark scheme redefines.
const lightScope = merge(
  ...tokenSheets.flatMap((css) =>
    [':root', ':root,\n[data-tone]'].flatMap((sel) => rulesOf(css, sel).map(declarations)),
  ),
)
const darkScope = merge(lightScope, ...tokenSheets.flatMap((css) => rulesOf(css, DARK).map(declarations)))
export const SCOPES: Record<Scheme, Scope> = { light: lightScope, dark: darkScope }

export const TONES = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'scale', 'out'] as const
export type ToneName = (typeof TONES)[number]

// The scope of an element that carries a tone: the root's, and over it what `[data-tone='x']` sets.
export const toneScope = (tone: ToneName, scope: Scope): Scope =>
  merge(scope, declarations(block(tonesCss, `[data-tone='${tone}']`)))

// A value of a stylesheet as a color: a hex, transparent, var() followed to its value, or color-mix in srgb of two of those.
export function resolve(value: string, scope: Scope): Rgb | 'transparent' {
  const text = value.trim()
  if (text === 'transparent') return 'transparent'
  const ref = text.match(/^var\((--[\w-]+)\)$/)
  if (ref) {
    const next = scope.get(ref[1])
    if (next === undefined) throw new Error(`Unknown token ${ref[1]}`)
    return resolve(next, scope)
  }
  const mix = text.match(/^color-mix\(in srgb,(.*)\)$/s)
  if (mix) {
    const [a, b] = splitTop(mix[1])
    const [colorA, shareA] = withShare(a, scope)
    const [colorB] = withShare(b, scope)
    const top = colorA === 'transparent' ? ([0, 0, 0] as Rgb) : colorA
    const under = colorB === 'transparent' ? ([0, 0, 0] as Rgb) : colorB
    return over(top, shareA, under)
  }
  if (/^#[0-9a-f]{3,6}$/i.test(text)) return parseHex(text)
  throw new Error(`Not a color: ${value}`)
}

function splitTop(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') depth--
    else if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(from, i))
      from = i + 1
    }
  }
  parts.push(text.slice(from))
  return parts.map((p) => p.trim())
}

function withShare(part: string, scope: Scope): [Rgb | 'transparent', number] {
  const m = part.match(/^(.*?)\s+(\d+(?:\.\d+)?%|var\(--[\w-]+\))$/s)
  if (!m) return [resolve(part, scope), 0.5]
  const raw = m[2].startsWith('var(') ? scope.get(m[2].slice(4, -1)) : m[2]
  if (raw === undefined) throw new Error(`Unknown token ${m[2]}`)
  return [resolve(m[1], scope), Number.parseFloat(raw) / 100]
}

// A custom property of the token sheets, with its var() chain and its color-mix followed down to a color.
export function token(name: string, scope: Scope = lightScope): string {
  const value = scope.get(name)
  if (value === undefined) throw new Error(`Unknown token ${name}`)
  const ref = value.match(/^var\((--[\w-]+)\)$/)
  return ref ? token(ref[1], scope) : value
}

export const hexToken = (name: string, scope: Scope = lightScope): Rgb => {
  const color = resolve(`var(${name})`, scope)
  if (color === 'transparent') throw new Error(`${name} is transparent`)
  return color
}

// What `[data-tone='x']` makes of the tokens, under a scheme, as colors (or transparent).
export function toneRule(tone: ToneName, scope: Scope = lightScope) {
  const own = toneScope(tone, scope)
  const pick = (key: string) => resolve(`var(--tone-${key})`, own)
  return { fill: pick('fill'), ink: pick('ink'), tint: pick('tint'), on: pick('on'), edge: pick('edge') }
}

export const rgbOf = (value: string): Rgb => parseHex(value)

// The surfaces notes are drawn on, under a scheme.
export const surfacesOf = (scope: Scope) => ({
  base: hexToken('--surface', scope),
  chord: hexToken('--surface-chord', scope),
  page: hexToken('--page', scope),
  wood: hexToken('--neck-wood', scope),
})

export { tonesCss, toolsCss, appCss }
