import tonesCss from '../styles/tones.css?raw'
import { parseHex, type Rgb } from './color'

export const block = (css: string, selector: string) => {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`No rule for ${selector}`)
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
}

const declarations = (body: string) =>
  new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]))

const sheets = import.meta.glob<string>(['../styles/*.css', '!../styles/tones.css', '!../styles/index.css'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const appCss = Object.values(sheets).join('\n')

const root = declarations(block(tonesCss, ':root'))

// A custom property of the token sheet, with its var() chain followed down to the value.
export function token(name: string, scope: Map<string, string> = root): string {
  const value = scope.get(name)
  if (value === undefined) throw new Error(`Unknown token ${name}`)
  const ref = value.match(/^var\((--[\w-]+)\)$/)
  return ref ? token(ref[1], scope.has(ref[1]) ? scope : root) : value
}

export const hexToken = (name: string): Rgb => parseHex(token(name))

export const TONES = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'scale', 'out'] as const
export type ToneName = (typeof TONES)[number]

// What `[data-tone='x']` makes of the tokens: fill, ink, tint, on and edge, as written in the sheet.
export function toneRule(tone: ToneName) {
  const own = declarations(block(tonesCss, `[data-tone='${tone}']`))
  const pick = (key: string) => token(`--tone-${key}`, own)
  return { fill: pick('fill'), ink: pick('ink'), tint: pick('tint'), on: pick('on'), edge: pick('edge') }
}

export const rgbOf = (value: string): Rgb => parseHex(value)

// The surfaces notes are drawn on, read from the stylesheet.
export const SURFACES = {
  white: parseHex('#ffffff'),
  chord: hexToken('--surface-chord'),
  page: parseHex(appCss.match(/#f7f7fb/)![0]),
  wood: parseHex(block(appCss, '.neck-wood').match(/fill:\s*(#[0-9a-f]{6})/i)![1]),
}

export const allTokens = () => new Map(root)
export { tonesCss, appCss }
