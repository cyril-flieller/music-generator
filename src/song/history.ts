import type { Action } from './actions'
import { describeAction } from './describe'
import { reducer, type EditorState } from './reducer'
import { deepEqual } from '../util/deepEqual'

export const HISTORY_LIMIT = 100
export const COALESCE_MS = 500

// A step keeps the state on the far side of the transition: the state before the action in the past, the
// state after it in the future.
export interface Step {
  state: EditorState
  label: string
}

export interface Notice {
  seq: number
  text: string
}

export interface History {
  past: Step[]
  present: EditorState
  future: Step[]
  // The key and the time of the last coalescable edit. A new edit with the same key inside the window joins it.
  last: { key: string; at: number } | null
  // Set by a destructive action, so the view can offer to take it back.
  notice: Notice | null
}

export type HistoryAction = { type: 'act'; action: Action; at: number } | { type: 'undo' } | { type: 'redo' }

export const initHistory = (present: EditorState): History => ({
  past: [],
  present,
  future: [],
  last: null,
  notice: null,
})

function act(h: History, action: Action, at: number): History {
  const next = reducer(h.present, action)
  if (deepEqual(next, h.present)) return h
  const treatment = describeAction(action, h.present)
  if (treatment.kind === 'reset') return { ...initHistory(next), notice: h.notice }
  if (treatment.kind === 'skip') return { ...h, present: next }
  const { key, label, notice } = treatment
  if (key && h.last?.key === key && at - h.last.at < COALESCE_MS && h.past.length > 0) {
    return { ...h, present: next, future: [], last: { key, at } }
  }
  const past = [...h.past, { state: h.present, label }].slice(-HISTORY_LIMIT)
  return {
    past,
    present: next,
    future: [],
    last: key ? { key, at } : null,
    notice: notice ? { seq: (h.notice?.seq ?? 0) + 1, text: notice } : h.notice,
  }
}

function undo(h: History): History {
  const step = h.past.at(-1)
  if (!step) return h
  return {
    ...h,
    past: h.past.slice(0, -1),
    present: step.state,
    future: [{ state: h.present, label: step.label }, ...h.future],
    last: null,
  }
}

function redo(h: History): History {
  const [step, ...future] = h.future
  if (!step) return h
  return {
    ...h,
    past: [...h.past, { state: h.present, label: step.label }].slice(-HISTORY_LIMIT),
    present: step.state,
    future,
    last: null,
  }
}

export function historyReducer(h: History, a: HistoryAction): History {
  switch (a.type) {
    case 'act':
      return act(h, a.action, a.at)
    case 'undo':
      return undo(h)
    case 'redo':
      return redo(h)
  }
}

export const undoLabel = (h: History) => h.past.at(-1)?.label ?? null
export const redoLabel = (h: History) => h.future[0]?.label ?? null
