// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { channelOf, resetMix } from '../../audio'
import { renderUi } from '../../test/dom'
import { ChannelFader, ChannelPan } from './controls'

beforeEach(() => {
  resetMix()
})

const fader = () => screen.getByRole('slider', { name: 'Bass volume' })

describe('channel fader', () => {
  it('shows the level in dB with the unity position at 0.0 dB', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    expect(fader().getAttribute('aria-valuetext')).toBe('0.0 dB')
    expect(fader().getAttribute('aria-orientation')).toBe('vertical')
  })

  it('moves by 1 dB with the arrow keys and writes the gain to the mix', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    fireEvent.keyDown(fader(), { key: 'ArrowDown' })
    expect(fader().getAttribute('aria-valuetext')).toBe('−1.0 dB')
    expect(channelOf('bass').volume).toBeCloseTo(10 ** (-1 / 20), 10)
    fireEvent.keyDown(fader(), { key: 'ArrowUp' })
    fireEvent.keyDown(fader(), { key: 'ArrowUp' })
    expect(fader().getAttribute('aria-valuetext')).toBe('+1.0 dB')
  })

  it('moves by 0.1 dB with shift and by 6 dB with the page keys', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    fireEvent.keyDown(fader(), { key: 'ArrowUp', shiftKey: true })
    expect(fader().getAttribute('aria-valuetext')).toBe('+0.1 dB')
    fireEvent.keyDown(fader(), { key: 'PageDown' })
    expect(fader().getAttribute('aria-valuetext')).toBe('−5.9 dB')
  })

  it('goes to silence on Home and to the maximum on End', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    fireEvent.keyDown(fader(), { key: 'Home' })
    expect(fader().getAttribute('aria-valuetext')).toBe('−∞ dB')
    expect(channelOf('bass').volume).toBe(0)
    fireEvent.keyDown(fader(), { key: 'End' })
    expect(fader().getAttribute('aria-valuetext')).toBe('+3.5 dB')
    expect(channelOf('bass').volume).toBe(1.5)
  })

  it('goes back to unity on a double click and on Delete', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    fireEvent.keyDown(fader(), { key: 'PageDown' })
    expect(channelOf('bass').volume).not.toBe(1)
    fireEvent.doubleClick(fader())
    expect(channelOf('bass').volume).toBe(1)
    fireEvent.keyDown(fader(), { key: 'PageDown' })
    fireEvent.keyDown(fader(), { key: 'Delete' })
    expect(channelOf('bass').volume).toBe(1)
  })

  it('goes back to unity on a double tap', () => {
    renderUi(<ChannelFader bus="bass" label="Bass" />)
    fireEvent.keyDown(fader(), { key: 'PageDown' })
    fireEvent.pointerDown(fader(), { pointerType: 'touch', button: 0, pointerId: 1, timeStamp: 100 })
    fireEvent.pointerDown(fader(), { pointerType: 'touch', button: 0, pointerId: 1, timeStamp: 250 })
    expect(channelOf('bass').volume).toBe(1)
  })
})

describe('channel pan', () => {
  it('starts centered, steps by 5% and resets to the center', () => {
    renderUi(<ChannelPan bus="bass" label="Bass" />)
    const pan = screen.getByRole('slider', { name: 'Bass pan' })
    expect(pan.getAttribute('aria-valuetext')).toBe('C')
    fireEvent.keyDown(pan, { key: 'ArrowRight' })
    fireEvent.keyDown(pan, { key: 'ArrowRight' })
    expect(pan.getAttribute('aria-valuetext')).toBe('R 10')
    expect(channelOf('bass').pan).toBe(0.1)
    fireEvent.doubleClick(pan)
    expect(channelOf('bass').pan).toBe(0)
  })
})
