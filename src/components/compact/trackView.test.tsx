// @vitest-environment jsdom
import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { prefsStore } from '../../display/prefs'
import { renderUi } from '../../test/dom'
import { useTrackView, viewOf } from './trackView'

describe('the view of a track', () => {
  it('is its own choice when it has one, else the display preference', () => {
    expect(viewOf({}, 'roll')).toBe('roll')
    expect(viewOf({}, 'notes')).toBe('notes')
    expect(viewOf({ compactView: 'roll' }, 'notes')).toBe('roll')
    expect(viewOf({ compactView: 'notes' }, 'roll')).toBe('notes')
  })

  describe('as read by a component', () => {
    afterEach(() => prefsStore().set({ rollView: 'roll' }))

    function Reader({ own }: { own?: 'roll' | 'notes' }) {
      return <p>{useTrackView({ compactView: own })}</p>
    }

    it('follows the preference of a track without a choice and not that of a track with one', () => {
      renderUi(
        <>
          <Reader />
          <Reader own="roll" />
        </>,
      )
      expect(screen.getAllByText('roll')).toHaveLength(2)
      act(() => prefsStore().set({ rollView: 'notes' }))
      expect(screen.getAllByText('notes')).toHaveLength(1)
      expect(screen.getAllByText('roll')).toHaveLength(1)
    })
  })
})
