import { playBass, type BassSpec } from './bassVoice'
import { playFm, type FmSpec } from './fm'
import { playModal, type ModalSpec } from './modal'
import { playOrgan, type OrganSpec } from './organ'
import { playReed, type ReedSpec } from './reed'
import type { Instrument } from './instruments'
import type { Voice } from './voiceKit'

export type EngineSpec = FmSpec | ModalSpec | OrganSpec | ReedSpec | BassSpec

// The engines whose modes decay by themselves, so the envelope of the note leaves the level where it is.
export const ownsDecay = (spec: EngineSpec) => spec.kind === 'fm' || spec.kind === 'modal'

export function playEngine(spec: EngineSpec, inst: Instrument, voice: Voice): AudioScheduledSourceNode[] {
  switch (spec.kind) {
    case 'fm':
      return playFm(spec, voice)
    case 'modal':
      return playModal(spec, voice)
    case 'organ':
      return playOrgan(spec, voice)
    case 'reed':
      return playReed(spec, voice)
    case 'bass':
      return playBass(spec, inst, voice)
  }
}
