import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>('/src/**/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true })
const files = Object.entries(sources).filter(([path]) => !/\.test\.tsx?$|\/src\/test\//.test(path))

const hits = (pattern: RegExp, only = (_path: string) => true) =>
  files.flatMap(([path, text]) =>
    only(path)
      ? text
          .split('\n')
          .flatMap((line, i) => (pattern.test(line) ? [`${path.replace('/src/', '')}:${i + 1}: ${line.trim()}`] : []))
      : [],
  )

describe('note colors live in the token sheet', () => {
  it('has no hard-coded color in code', () => {
    expect(hits(/#[0-9a-fA-F]{3,8}\b/, (path) => /\.tsx?$/.test(path))).toEqual([])
    expect(hits(/color-mix\(/, (path) => /\.tsx?$/.test(path))).toEqual([])
  })

  it('has no color of its own in the sheets: every surface, border and text takes its color from the tokens', () => {
    const own =
      /#[0-9a-fA-F]{3,8}\b|\brgba?\(|(?<![\w.-])(?:white|black)(?![\w-])|--mantine-color-(?:gray|dark|white|black)(?:-\d)?\)/
    const offenders = files
      .filter(([path]) => /\.css$/.test(path) && !/\/styles\/(?:tones|tools)\.css$/.test(path))
      .flatMap(([path, text]) =>
        text
          .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
          .split('\n')
          .flatMap((line, i) => (own.test(line) ? [`${path.replace('/src/', '')}:${i + 1}: ${line.trim()}`] : [])),
      )
    expect(offenders).toEqual([])
  })

  it('defines the note hues only in the token sheet', () => {
    const hues = ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#cc79a7']
    const elsewhere = files
      .filter(([path]) => !path.endsWith('/styles/tones.css'))
      .flatMap(([path, text]) => hues.filter((hue) => text.toLowerCase().includes(hue)).map((hue) => `${path} ${hue}`))
    expect(elsewhere).toEqual([])
  })

  it('colors the piano roll only through the tones, in the grid, the notes and the collapsed bars', () => {
    const css = Object.entries(sources)
      .filter(([path]) => /^\/src\/styles\/(?!tones|index)[^/]+\.css$/.test(path))
      .map(([, text]) => text)
      .join('\n')
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) => /\.(?:cs-)?roll-/.test(selector))
    expect(rules.length).toBeGreaterThan(10)
    const hues =
      /--mantine-color-(?:violet|teal|orange|blue|cyan|grape|pink|red|lime|green|yellow|indigo)-\d|#(?!fff\b)[0-9a-f]{3,8}\b|rgb\(/i
    const offenders = rules.filter(([, , body]) => hues.test(body)).map(([, selector]) => selector.trim())
    expect(offenders).toEqual([])
  })

  it('reads the files it claims to check', () => {
    const names = files.map(([path]) => path)
    expect(names).toContain('/src/styles/roll.css')
    expect(names).toContain('/src/styles/tones.css')
    expect(names).toContain('/src/components/compact/NoteStrip.tsx')
  })
})
