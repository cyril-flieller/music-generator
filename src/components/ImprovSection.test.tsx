// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { defaultMelody } from '../song/scene'
import { createSignal } from '../util/signal'
import type { ImprovLayer, ImprovNote } from '../hooks/usePlayback'
import { ImprovSection } from './ImprovSection'
import { ModuleLayoutContext } from './moduleLayout'
import { SceneContext, useScene, type SceneContext as Scene } from './sceneContext'

const scale = scaleOf('C', 'major-0')
const chords = [0, 3, 4, 0].map((d) => diatonicChords('C', 'major-0')[d])

const scene = (playing: number | null, selected: number | null, onSelect: (i: number | null) => void): Scene =>
  ({
    chords,
    scale,
    chordLengths: [4, 4, 4, 4],
    chordSpans: [],
    view: 'both',
    showTab: false,
    showRhythm: false,
    playing,
    mainPlaying: playing,
    position: { bar: 0, beat: 0 },
    selected,
    onSelect,
  }) as unknown as Scene

// Stands for any other module: it reads the shared selection, and the Chords module writes it by clicking a card.
function Neighbour() {
  const { selected, onSelect } = useScene()
  return (
    <>
      <output aria-label="neighbour">{String(selected)}</output>
      <button onClick={() => onSelect(3)}>chord 4</button>
      <button onClick={() => onSelect(selected === 2 ? null : 2)}>chord 3</button>
    </>
  )
}

function Melody({ playing, first = null }: { playing: number | null; first?: number | null }) {
  const [layer] = useState<{ current: ImprovLayer | null }>({ current: null })
  const [sounding] = useState(() => createSignal<ImprovNote | null>(null))
  const [selected, select] = useState<number | null>(first)
  return (
    <ModuleLayoutContext
      value={{ focus: null, setFocus: () => {}, expanded: new Set(['melody']), toggle: () => {}, remove: () => {} }}
    >
      <SceneContext value={scene(playing, selected, select)}>
        <Neighbour />
        <ImprovSection
          options={defaultMelody()}
          onOptions={vi.fn()}
          onMelody={vi.fn()}
          mode="major-0"
          tuning={[40, 45, 50, 55, 59, 64]}
          active={false}
          sounding={sounding}
          layerRef={layer}
          onToggle={vi.fn()}
        />
      </SceneContext>
    </ModuleLayoutContext>
  )
}

const inputs = () => [...document.querySelectorAll<HTMLInputElement>('.chord-inspect input')]
const inspected = () => inputs().findIndex((i) => i.checked)
const inspect = (symbol: string) =>
  userEvent.click(inputs().find((i) => i.value === symbol || i.labels?.[0]?.textContent === symbol)!.labels![0])
const neighbour = () => screen.getByLabelText('neighbour').textContent

describe('the chord the melody looks at', () => {
  it('is the first chord while nothing is selected', () => {
    renderUi(<Melody playing={null} />)
    expect(inspected()).toBe(0)
    expect(neighbour()).toBe('null')
  })

  it('follows the chord selected in the Chords module', async () => {
    renderUi(<Melody playing={null} />)
    await userEvent.click(screen.getByRole('button', { name: 'chord 4' }))
    expect(inspected()).toBe(3)
    await userEvent.click(screen.getByRole('button', { name: 'chord 3' }))
    expect(inspected()).toBe(2)
  })

  it('goes back to the first chord when the selection is cleared by a second click', async () => {
    renderUi(<Melody playing={null} />)
    await userEvent.click(screen.getByRole('button', { name: 'chord 3' }))
    expect(inspected()).toBe(2)
    await userEvent.click(screen.getByRole('button', { name: 'chord 3' }))
    expect(neighbour()).toBe('null')
    expect(inspected()).toBe(0)
  })

  it('writes the same selection the other modules read, so there is one source of truth', async () => {
    renderUi(<Melody playing={null} />)
    await inspect('G')
    expect(inspected()).toBe(2)
    expect(neighbour()).toBe('2')
  })

  it('shows the chord under the playhead while playing, cannot be moved then, and keeps the selection', async () => {
    const view = renderUi(<Melody playing={1} first={3} />)
    expect(inspected()).toBe(1)
    await inspect('G')
    expect(inspected()).toBe(1)
    expect(neighbour()).toBe('3')
    view.rerender(
      <MantineProvider env="test">
        <Melody playing={3} first={3} />
      </MantineProvider>,
    )
    expect(inspected()).toBe(3)
  })

  it('shows the selection again when the playing stops', () => {
    const view = renderUi(<Melody playing={1} first={2} />)
    expect(inspected()).toBe(1)
    act(() =>
      view.rerender(
        <MantineProvider env="test">
          <Melody playing={null} first={2} />
        </MantineProvider>,
      ),
    )
    expect(inspected()).toBe(2)
  })
})
