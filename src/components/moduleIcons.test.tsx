// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderUi } from '../test/dom'
import { trackBus } from '../audio/fx'
import { ModuleMark } from './moduleIcons'
import { MODULE_ICONS, kindOfBus, kindOfModule } from './moduleKinds'
import { ChannelName } from './mixer/controls'

describe('module icons', () => {
  it('gives each kind of module its own icon, tracks included', () => {
    expect(Object.keys(MODULE_ICONS).sort()).toEqual(['bass', 'chords', 'drone', 'drums', 'melody', 'track'])
    expect(new Set(Object.values(MODULE_ICONS)).size).toBe(6)
  })

  it('maps channels and scene modules to their kind, every track to the track one', () => {
    expect(['chords', 'bass', 'drums', 'melody'].map((b) => kindOfBus(b as 'bass'))).toEqual([
      'chords',
      'bass',
      'drums',
      'melody',
    ])
    expect(kindOfBus(trackBus(4))).toBe('track')
    expect(kindOfModule('bass')).toBe('bass')
    expect(kindOfModule('track:2')).toBe('track')
  })

  it('shows an icon alone, with the name as its label and no text', () => {
    renderUi(
      <>
        <ModuleMark kind="bass" name="Bass" />
        <ModuleMark kind="track" name="Lead" />
        <ModuleMark kind="track" name="Pad" />
      </>,
    )
    for (const name of ['Bass', 'Lead', 'Pad']) {
      const mark = screen.getByRole('img', { name })
      expect(mark.textContent).toBe('')
      expect(mark.querySelector('svg')).not.toBeNull()
    }
  })

  it('keeps the name written out next to the icon in the mixer', () => {
    renderUi(<ChannelName bus={trackBus(2)} label="Piano roll 2" playing={false} />)
    expect(screen.getByText('Piano roll 2')).toBeTruthy()
    expect(document.querySelector('.mx-name svg')).not.toBeNull()
  })
})
