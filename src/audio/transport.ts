import type { BassNote } from '../theory/bass'
import type { Chord } from '../theory/chords'
import { CHORD_RHYTHMS, compHits, compNotes, fitToLength, type ChordSpan, type Stroke } from '../theory/comping'
import { DRUM_VOICES, velocity, type DrumVoice, type Hit } from '../theory/drums'
import {
  DEFAULT_IMPROV_RHYTHM,
  rhythmLength,
  type Direction,
  type ImprovRhythm,
  type LineNote,
} from '../theory/improvLine'
import { noteGate, STEPS_PER_BEAT, untilSamePitch, type MelodyNote, type NextNote } from '../theory/melody'
import { EPS, LEGATO_IMPROV, LEGATO_WRITTEN, barBeats, type Meter } from '../theory/time'
import { isOnBeat, isStrongOnset, timelineOf, type ChordTimeline } from '../theory/timeline'
import type { SceneDrone } from '../theory/droneTypes'
import type { Bus } from './fx'

export const TICK_MS = 25
export const SCHEDULE_AHEAD = 0.3
export const START_DELAY = 0.08
// How far past its time an event may still be played, when a late tick finds it already due.
export const LATE_TOLERANCE = 0.05
// The longest a drone keeps ringing past the end of its scene when its fade out could not be planned before: enough to
// avoid a click, well under a bar.
const DRONE_TAIL = 0.25
// The fade in of a drone that comes back after a pause, whatever the fade in of its patch: the pad was already there.
const DRONE_RESUME_FADE = 0.3

// A note as the scheduler decided it: which pass over the progression it belongs to (a new id at every wrap and every
// start), where it starts in that pass and how long it lasts, both in beats.
export interface HeardNote {
  midi: number
  loop: number
  beat: number
  beats: number
  // How far the note has to itself, in beats: up to the next note of the line, or the end of its chord. Longer than the
  // note when a rest follows. Without it, the note's own length.
  room?: number
  // How the note is played when it is not a plain one: a quiet ghost note, or a passing approach note.
  articulation?: 'ghost' | 'approach'
}

export type ImprovNote = LineNote & HeardNote

export interface ImprovLayer {
  sound: string
  rhythm: ImprovRhythm
  next: NextNote
}

// How a track is drawn in its collapsed module while it plays: a mini piano roll, or its notes named on the chords' columns.
export const COMPACT_VIEWS = ['roll', 'notes'] as const
export type CompactView = (typeof COMPACT_VIEWS)[number]

// Tracks added on top of the progression. Only piano rolls exist for now.
export interface MelodyTrack {
  kind: 'pianoRoll'
  id: number
  name: string
  notes: MelodyNote[]
  sound: string
  on: boolean
  transpose: number
  // Absent follows the display preference.
  compactView?: CompactView
}

// The drone patch of a scene and the notes of its four voices on every chord, voice 1 first.
export interface DroneInputs {
  patch: SceneDrone
  voicings: number[][]
}

// What the transport tells the drone, at the time given by the delay. Fades and glides are in seconds.
export type DroneEvent =
  | { type: 'patch'; patch: SceneDrone; fade: number }
  | { type: 'notes'; voices: number[]; glide: number }
  | { type: 'clock'; bars: number; bpm: number; beats: number }
  | { type: 'release'; fade: number }
  // A note the other modules play, for the Follow modulator. Only sent while a drone sounds.
  | { type: 'hit'; kind: 'drum' | 'bass' | 'chord'; kick: boolean; velocity: number }

export interface PlaybackInputs {
  chordRhythm: string
  chordRhythms?: string[]
  // The level of each chord, a factor on the velocity of its hits. Absent plays at full level.
  chordLevels?: (number | undefined)[]
  // Whether each chord is tied into the next one. Absent, or false, re-strikes every chord.
  chordTies?: (boolean | undefined)[]
  changes?: string
  meter?: Meter
  chords: Chord[]
  bass: BassNote[][]
  bpm: number
  withBass: boolean
  chordSound: string
  bassSound: string
  voicingFor: (i: number) => { midi: number[] }
  loop: boolean
  drumRows: Record<DrumVoice, Hit[]>
  drumKit: string
  withDrums: boolean
  mainOn?: boolean
  improvOn?: boolean
  onEnd?: () => void
  onMainEnd?: () => void
  melodies?: MelodyTrack[]
  drone?: DroneInputs | null
  improvLayer?: { current: ImprovLayer | null }
  onImprovNote?: (note: ImprovNote | null) => void
  onBassNote?: (note: HeardNote) => void
}

export interface Segment {
  partId: string
  inputs: PlaybackInputs
  repeat: number
}

// startAt is a beat of the progression: the run begins at the chord that starts there, or the last one before it. A run
// that continues after a pause (see Transport.resume) is the only one that starts mid-chord.
export type PlayOptions = Partial<PlaybackInputs> & { segments?: () => Segment[]; startAt?: number }

export interface SongPosition {
  partId: string
  rep: number
  chordIndex: number
  localBeat: number
}

export interface AudioSink {
  latency: number
  playChord(midis: number[], duration: number, delay: number, sound: string, velocity: number, stroke?: Stroke): void
  playBass(midi: number, duration: number, delay: number, sound: string, velocity: number): void
  playMelody(midi: number, duration: number, delay: number, sound: string, velocity: number, bus?: Bus): void
  playDrum(voice: DrumVoice, kit: string, delay: number, velocity: number): void
  // Never dropped when late: a drone holds its state, so the latest one is applied at once.
  drone(event: DroneEvent, delay: number): void
  stopAll(buses?: Bus[]): void
  trackBus(id: number): Bus
}

type Player = Pick<AudioSink, 'playChord' | 'playBass' | 'playMelody' | 'playDrum' | 'trackBus'>

export interface Timers {
  setTimeout(action: () => void, ms: number): number
  clearTimeout(id: number): void
  setInterval(action: () => void, ms: number): number
  clearInterval(id: number): void
}

export interface BassLink {
  // The chord's first bass note is held over from the previous chord: do not strike it again.
  tiedIn: boolean
  // The next chord starts on a tied note: let this chord's last note ring over the bar line.
  tieOut: boolean
}

interface Carrier {
  beat: number
  midi: number
  hold: number
}

// The note of a chord that already rings into the next bar by design (an anticipation), if the chord
// is long enough to play it in full.
function carrier(notes: BassNote[], length: number, cycle: number): Carrier | undefined {
  for (let offset = 0; offset < length; offset += cycle) {
    for (const e of notes) {
      const beat = offset + e.beat
      if (beat >= length) continue
      if (e.hold !== undefined && beat + e.beats >= length - EPS && beat + e.hold > length + EPS)
        return { beat, midi: e.midi, hold: e.hold }
    }
  }
}

// A note a tie keeps ringing across a chord change: how long, in beats from the start of the chord it rings from, to
// the end of the first hit of the next chord (or of the chord after it, when that one holds the note on as well).
export interface HeldNote {
  midi: number
  through: number
}

// How far into a note that started at `at` the run starts, in beats: zero for a note that has not started yet.
const cutOf = (at: number, from: number) => (from - at > EPS ? from - at : 0)

const compOf = (inputs: PlaybackInputs, index: number) =>
  CHORD_RHYTHMS[inputs.chordRhythms?.[index] ?? inputs.chordRhythm] ?? CHORD_RHYTHMS.sustain

function hitsOf(inputs: PlaybackInputs, index: number, span: ChordSpan) {
  const comp = compOf(inputs, index)
  const hits = compHits(comp, span.start, span.length, barBeats(inputs.meter))
  return { hits, voiced: compNotes(hits, inputs.voicingFor(index).midi, comp.arpeggio) }
}

// The notes the last hit of a tied chord shares with the chord after it. Those the next chord holds on as well, because
// it is tied too and strikes once, ring through its own tie.
export function chordTie(inputs: PlaybackInputs, index: number, spans: ChordSpan[]): HeldNote[] {
  if (inputs.chordTies?.[index] !== true || !spans[index] || !spans[index + 1] || index + 1 >= inputs.chords.length)
    return []
  const { hits, voiced } = hitsOf(inputs, index, spans[index])
  const next = hitsOf(inputs, index + 1, spans[index + 1])
  if (hits.length === 0 || next.hits.length === 0) return []
  const nextMidi = inputs.voicingFor(index + 1).midi
  const shift = spans[index + 1].start - spans[index].start
  const onward = next.hits.length === 1 ? chordTie(inputs, index + 1, spans) : []
  return voiced[hits.length - 1]
    .filter((n) => nextMidi.includes(n))
    .map((midi) => ({
      midi,
      through: shift + (onward.find((o) => o.midi === midi)?.through ?? next.hits[0].beat + next.hits[0].beats),
    }))
}

export const tiesIntoNext = (inputs: PlaybackInputs, index: number, length: number) =>
  inputs.withBass &&
  index + 1 < inputs.chords.length &&
  inputs.bass[index + 1]?.[0]?.tied === true &&
  carrier(inputs.bass[index] ?? [], length, barBeats(inputs.meter)) !== undefined

export function scheduleChord(
  sink: Player,
  inputs: PlaybackInputs,
  index: number,
  delay: number,
  beat: number,
  length = barBeats(inputs.meter),
  offset = index * barBeats(inputs.meter),
  link: BassLink = { tiedIn: true, tieOut: false },
  heard?: (note: Omit<HeardNote, 'loop'> & { delay: number }) => void,
  tie: { held?: HeldNote[]; out?: HeldNote[] } = {},
  from = 0,
) {
  const comp = compOf(inputs, index)
  const hits = compHits(comp, offset, length, barBeats(inputs.meter))
  const voiced = compNotes(hits, inputs.voicingFor(index).midi, comp.arpeggio)
  const level = inputs.chordLevels?.[index] ?? 1
  hits.forEach((h, k) => {
    const stroke = h.kind === 'down' || h.kind === 'up' ? h.kind : undefined
    const play = (midis: number[], beats: number) => {
      const cut = cutOf(h.beat, from)
      if (midis.length > 0 && (cut === 0 || beats - cut > EPS))
        sink.playChord(
          midis,
          (beats - cut) * beat,
          delay + (h.beat + cut) * beat,
          inputs.chordSound,
          h.velocity * level,
          stroke,
        )
    }
    const struck = k === 0 ? voiced[k].filter((n) => !tie.held?.some((t) => t.midi === n)) : voiced[k]
    const out = k === hits.length - 1 ? (tie.out ?? []) : []
    play(
      struck.filter((n) => !out.some((t) => t.midi === n)),
      h.beats,
    )
    for (const through of new Set(out.map((t) => t.through))) {
      play(
        struck.filter((n) => out.some((t) => t.midi === n && t.through === through)),
        Math.max(h.beats, through - h.beat),
      )
    }
  })
  if (inputs.withBass) {
    const bass = inputs.bass[index] ?? []
    const bar = barBeats(inputs.meter)
    const carry = link.tieOut ? carrier(bass, length, bar) : undefined
    const line = fitToLength(bass, length, bar)
    for (const n of line) {
      if (n.tied && link.tiedIn) continue
      const hold = carry && n.beat === carry.beat && n.midi === carry.midi ? carry.hold : n.hold
      const cut = cutOf(n.beat, from)
      if (cut > 0 && (hold ?? n.beats) - cut <= EPS) continue
      sink.playBass(
        n.midi,
        ((hold ?? n.beats) - cut) * beat * LEGATO_WRITTEN,
        delay + (n.beat + cut) * beat,
        inputs.bassSound,
        n.velocity,
      )
      if (cut === 0)
        heard?.({
          midi: n.midi,
          delay: delay + n.beat * beat,
          beat: offset + n.beat,
          beats: hold ?? n.beats,
          room: Math.min(...line.filter((m) => m.beat > n.beat + EPS).map((m) => m.beat), length) - n.beat,
          articulation: n.role === 'ghost' || n.role === 'approach' ? n.role : undefined,
        })
    }
  }
}

function scheduleMelodies(
  sink: Player,
  inputs: PlaybackInputs,
  delay: number,
  beat: number,
  offset: number,
  window: number,
  end: number,
  from?: number,
) {
  for (const track of inputs.melodies ?? []) {
    if (!track.on) continue
    for (const n of track.notes) {
      const onset = n.step / STEPS_PER_BEAT
      const at = onset - offset
      // A run that continues after a pause also takes the notes that began in an earlier chord and still ring.
      if ((at < -EPS && from === undefined) || at >= window - EPS) continue
      const beats = Math.min(n.length / STEPS_PER_BEAT, end - onset)
      const cut = from === undefined ? 0 : cutOf(at, from)
      const until = n.articulation === 'legato' ? untilSamePitch(track.notes, n) : Infinity
      if (cut > 0 && (beats - cut <= EPS || until - cut <= EPS)) continue
      sink.playMelody(
        n.midi + track.transpose,
        noteGate(n, beats - cut, beat, LEGATO_WRITTEN, until - cut),
        delay + (at + cut) * beat,
        track.sound,
        n.velocity ?? 1,
        sink.trackBus(track.id),
      )
    }
  }
}

export function scheduleDrums(
  sink: Player,
  inputs: PlaybackInputs,
  delay: number,
  bar: number,
  until = Infinity,
  from = 0,
) {
  if (!inputs.withDrums) return
  const steps = inputs.drumRows.kick.length
  for (const voice of DRUM_VOICES) {
    inputs.drumRows[voice].forEach((hit, k) => {
      const at = (k * bar) / steps
      if (hit !== '.' && at < until - EPS && at >= from - EPS)
        sink.playDrum(voice, inputs.drumKit, delay + at, velocity(hit))
    })
  }
}

export interface TransportOptions {
  live: { current: PlaybackInputs }
  now: () => number
  timers: Timers
  sink: AudioSink
  onPlaying: (index: number | null) => void
  onBarStart: (time: number) => void
  onSegment?: (partId: string | null, rep: number) => void
  // The tempo of a song segment, called when that segment becomes audible.
  onTempo?: (bpm: number) => void
  // Called whenever the transport enters or leaves the paused state.
  onPaused?: (paused: boolean) => void
}

export interface Transport {
  play: (overrides?: PlayOptions) => void
  stop: () => void
  // Silences everything and keeps the place that was heard: position(), songPosition() and the chord reported by
  // onPlaying stay there until resume() or stop(). Does nothing unless a run is playing.
  pause: () => void
  // Carries on from the paused place, in the same part and repeat of a song, with what the inputs hold now.
  resume: () => void
  paused: () => boolean
  running: () => boolean
  resumeMain: () => void
  // Where playback is in the progression, in beats from the first chord, as heard right now.
  position: () => number | null
  songPosition: () => SongPosition | null
  // How many bars the drone clock has counted, as heard right now. Null when no drone plays.
  droneBars: () => number | null
  pendingTimers: () => number
}

interface Head {
  time: number
  offset: number
  beat: number
  end: number
  index: number
  pass: number
  partId?: string
  rep?: number
}

// Where a run starts: the beat of the progression (or of the part, in a song), exactly when it continues after a pause.
interface Start {
  beat: number
  resumed: boolean
  partId?: string
  rep?: number
  // The bars the drone clock had counted, so that it carries on from there.
  droneBars?: number | null
}

interface Origin {
  beat: number
  chordIndex: number
  partId?: string
  rep?: number
}

interface Pause extends Origin {
  droneBars: number | null
  // Set for a song: how to get its parts again.
  segments?: () => Segment[]
}

interface SegmentStart {
  time: number
  inputs: PlaybackInputs
}

interface Layout extends ChordTimeline {
  beat: number
}

const layoutOf = (inputs: PlaybackInputs): Layout => ({
  ...timelineOf(inputs.chords.length, inputs.changes, inputs.meter),
  beat: 60 / inputs.bpm,
})

const repeatsOf = (segment: Segment) => Math.max(1, Math.floor(segment.repeat))

// The part and the repeat that come after the one playing, wrapping when the song loops. Null when the song is over.
const following = (seg: SongCursor, fresh: Segment[], loop: boolean) => {
  let index = 0
  let rep = 0
  if (seg.active) {
    const at = fresh.findIndex((s) => s.partId === seg.active?.partId)
    if (at < 0) index = seg.index
    else if (seg.rep + 1 < repeatsOf(fresh[at])) {
      index = at
      rep = seg.rep + 1
    } else index = at + 1
  }
  if (index >= fresh.length) {
    if (!loop || fresh.length === 0) return null
    index = 0
    rep = 0
  }
  return { index, rep }
}

const headAt = (heads: Head[], time: number) => heads.findLast((h) => h.time <= time)

const late = (delay: number) => delay < -LATE_TOLERANCE

// Sounds that are already past (after a frozen tab) are dropped rather than all played at the next tick.
const upcoming = (sink: AudioSink): Player => ({
  playChord: (midis, duration, delay, ...rest) => {
    if (!late(delay)) sink.playChord(midis, duration, Math.max(0, delay), ...rest)
  },
  playBass: (midi, duration, delay, ...rest) => {
    if (!late(delay)) sink.playBass(midi, duration, Math.max(0, delay), ...rest)
  },
  playMelody: (midi, duration, delay, ...rest) => {
    if (!late(delay)) sink.playMelody(midi, duration, Math.max(0, delay), ...rest)
  },
  playDrum: (voice, kit, delay, level) => {
    if (!late(delay)) sink.playDrum(voice, kit, Math.max(0, delay), level)
  },
  trackBus: (id) => sink.trackBus(id),
})

interface ImprovCursor {
  bar: number
  index: number
  step: number
  entry: number
  prev: LineNote | null
  dir: Direction
}

interface SongCursor {
  active: Segment | null
  rep: number
  index: number
  starts: SegmentStart[]
}

// Everything one call to play() schedules from: where each pass has got to and what has been heard so far.
interface Run {
  song: boolean
  segments: () => Segment[]
  current: PlaybackInputs
  lay: Layout
  chordIndex: number
  // The chord the first pass began at, whose tie from the one before it was never heard.
  firstIndex: number
  chordTime: number
  drumTime: number
  endTime: number
  mainDone: boolean
  mainEnd: number
  finished: boolean
  heads: Head[]
  // The drone patch sounding, and the bars played since the start of the run, which clock the drone paths.
  drone: SceneDrone | null
  // The fade out of the scene is under way: the drone is not restarted by the chords left in it.
  droneEnding: boolean
  // When the scene began, and when the fade in or glide of the patch ends.
  sceneStart: number
  droneReady: number
  droneBars: number
  droneClock: { time: number; bars: number; bpm: number; beats: number }[]
  improv: ImprovCursor
  seg: SongCursor
  // When the first sound is due, and how far into its chord that is: more than zero for a run that continues after a pause.
  t0: number
  skip: number
  resumed: boolean
  origin: Origin
}

export function createTransport({
  live,
  now: audioNow,
  timers,
  sink,
  onPlaying,
  onBarStart,
  onSegment,
  onTempo,
  onPaused,
}: TransportOptions): Transport {
  const player = upcoming(sink)
  let scheduler: number | null = null
  let run: Run | null = null
  let pass = 0
  const pending = new Set<number>()
  let improvEnabled = false
  let improvGeneration = 0
  let segmentShown = false
  let suspended: Pause | null = null

  const hold = (next: Pause | null) => {
    const changed = (suspended !== null) !== (next !== null)
    suspended = next
    if (changed) onPaused?.(next !== null)
  }

  const stopScheduler = () => {
    if (scheduler !== null) timers.clearInterval(scheduler)
    scheduler = null
  }

  const later = (delay: number, action: () => void) => {
    const id = timers.setTimeout(
      () => {
        pending.delete(id)
        action()
      },
      Math.max(0, delay) * 1000,
    )
    pending.add(id)
  }

  // The player, with every note it lets through also reported to the drone while one sounds.
  const followed = (r: Run): Player =>
    !r.drone
      ? player
      : {
          ...player,
          playChord: (midis, duration, delay, sound, velocity, stroke) => {
            player.playChord(midis, duration, delay, sound, velocity, stroke)
            if (!late(delay)) sink.drone({ type: 'hit', kind: 'chord', kick: false, velocity }, Math.max(0, delay))
          },
          playBass: (midi, duration, delay, sound, velocity) => {
            player.playBass(midi, duration, delay, sound, velocity)
            if (!late(delay)) sink.drone({ type: 'hit', kind: 'bass', kick: false, velocity }, Math.max(0, delay))
          },
          playDrum: (voice, kit, delay, velocity) => {
            player.playDrum(voice, kit, delay, velocity)
            if (!late(delay))
              sink.drone({ type: 'hit', kind: 'drum', kick: voice === 'kick', velocity }, Math.max(0, delay))
          },
        }

  const barSeconds = (inputs: PlaybackInputs) => (60 / inputs.bpm) * barBeats(inputs.meter)

  const droneRelease = (r: Run, delay: number, fade = r.drone ? r.drone.notes.fadeOut * barSeconds(r.current) : 0) => {
    if (!r.drone) return
    sink.drone({ type: 'release', fade }, Math.max(0, delay))
    r.drone = null
  }

  // The drone is still sounding where its scene ends, which the fade out planned in advance did not catch.
  const droneStop = (r: Run, delay: number) =>
    droneRelease(r, delay, r.drone ? Math.min(r.drone.notes.fadeOut * barSeconds(r.current), DRONE_TAIL) : 0)

  // A new patch starts with its fade in, or takes over from the one sounding with the glide time.
  const dronePatch = (r: Run, patch: SceneDrone, delay: number, back = false) => {
    const bars = r.drone ? Math.max(patch.notes.glide, 0.25) : patch.notes.fadeIn
    const fade = back ? Math.min(bars * barSeconds(r.current), DRONE_RESUME_FADE) : bars * barSeconds(r.current)
    sink.drone({ type: 'patch', patch, fade }, Math.max(0, delay))
    r.drone = patch
    r.droneReady = audioNow() + Math.max(0, delay) + fade
  }

  // Whether the drone stops where the scene ends, rather than carrying on into the next loop or the next part.
  const droneLast = (r: Run) => {
    if (!r.song) return !r.current.loop
    const fresh = r.segments().filter((s) => s.inputs.chords.length > 0)
    const next = following(r.seg, fresh, live.current.loop === true)
    if (!next) return true
    const { inputs } = fresh[next.index]
    return inputs.mainOn === false || !inputs.drone
  }

  // The fade out ends with the scene: it starts `fadeOut` bars before the end, no earlier than the scene itself, and
  // once the fade in or glide is done (or halfway through the scene when that takes longer), so a short scene still
  // swells before it dies. It goes out with the first chord whose span holds its start.
  const droneFade = (r: Run, i: number, now: number) => {
    if (!r.drone || r.droneEnding || !droneLast(r)) return
    const { beat, lengths, starts, total } = r.lay
    const reps = r.song && r.seg.active ? Math.max(0, repeatsOf(r.seg.active) - r.seg.rep - 1) : 0
    const end = r.chordTime + (total - starts[i] + reps * total) * beat
    const mid = (r.sceneStart + end) / 2
    const first = Math.max(r.sceneStart, Math.min(r.droneReady, mid))
    const begin = Math.max(first, end - r.drone.notes.fadeOut * barSeconds(r.current))
    if (begin >= r.chordTime + lengths[i] * beat - EPS) return
    const at = Math.max(begin, r.chordTime, r.t0)
    droneRelease(r, at - now, end - at)
    r.droneEnding = true
  }

  // At the start of every chord: the notes of the chord, the clock, and a patch or a release when the drone changes.
  const droneChord = (r: Run, i: number, now: number) => {
    const delay = Math.max(r.chordTime, r.t0) - now
    const d = r.current.mainOn !== false && !r.mainDone ? r.current.drone : null
    if (!d) return droneStop(r, delay)
    const first = i === r.firstIndex
    if (d.patch !== r.drone && !r.droneEnding) dronePatch(r, d.patch, delay, r.resumed && first)
    const at = Math.max(0, delay)
    const { bpm } = r.current
    const beats = r.lay.bar
    const bars = r.droneBars + (first ? r.skip / beats : 0)
    sink.drone({ type: 'clock', bars, bpm, beats }, at)
    r.droneClock.push({ time: audioNow() + at, bars, bpm, beats })
    sink.drone({ type: 'notes', voices: d.voicings[i] ?? [], glide: d.patch.notes.glide * barSeconds(r.current) }, at)
    droneFade(r, i, now)
  }

  // Bumped each time the improv layer switches on or off, so callbacks queued for an older run can tell they are stale.
  const improvRun = () => {
    const enabled = live.current.improvOn === true && !!live.current.improvLayer?.current
    if (enabled !== improvEnabled) {
      improvEnabled = enabled
      improvGeneration++
    }
    return improvGeneration
  }

  const clearSegment = () => {
    if (!segmentShown) return
    segmentShown = false
    onSegment?.(null, 0)
  }

  const halt = () => {
    stopScheduler()
    pending.forEach((id) => timers.clearTimeout(id))
    pending.clear()
    sink.stopAll()
  }

  const stop = () => {
    halt()
    hold(null)
    onPlaying(null)
    clearSegment()
    live.current.onImprovNote?.(null)
  }

  const enter = (r: Run, time: number, now: number, to?: { index: number; rep: number }): boolean => {
    const { seg } = r
    const fresh = r.segments().filter((s) => s.inputs.chords.length > 0)
    const up = to ?? following(seg, fresh, live.current.loop === true)
    if (!up) {
      droneStop(r, time - now)
      return false
    }
    const { index: next, rep: nextRep } = up
    seg.active = fresh[next]
    seg.index = next
    seg.rep = nextRep
    r.current = seg.active.inputs
    r.lay = layoutOf(r.current)
    seg.starts.push({ time, inputs: r.current })
    r.sceneStart = time
    r.droneEnding = false
    const { partId } = seg.active
    segmentShown = true
    later(time - now, () => onSegment?.(partId, nextRep))
    const { bpm } = r.current
    later(time - now + sink.latency, () => onTempo?.(bpm))
    return true
  }

  const endSong = (r: Run, time: number, now: number) => {
    r.endTime = time
    later(time - now, () => {
      onPlaying(null)
      clearSegment()
    })
  }

  // Past the last chord: enters the next segment of a song, wraps a loop, or ends the run. False when nothing more is queued.
  const wrap = (r: Run, now: number): boolean => {
    if (r.song) {
      if (r.chordTime - now >= SCHEDULE_AHEAD) return false
      if (!enter(r, r.chordTime, now)) {
        endSong(r, r.chordTime, now)
        return false
      }
    } else {
      const { loop, improvOn } = r.current
      if (!loop && !improvOn) {
        droneStop(r, r.chordTime - now)
        r.endTime = r.chordTime
        later(r.chordTime - now, () => onPlaying(null))
        return false
      }
      if (!loop && !r.mainDone) {
        droneStop(r, r.chordTime - now)
        r.mainDone = true
        r.mainEnd = r.chordTime
        later(r.chordTime - now, () => live.current.onMainEnd?.())
      }
    }
    pass++
    r.chordIndex = 0
    r.firstIndex = -1
    if (!r.song) r.droneEnding = false
    return true
  }

  const chordPass = (r: Run, now: number) => {
    while (r.endTime === Infinity) {
      if (r.chordIndex >= r.current.chords.length && !wrap(r, now)) break
      const { current, lay } = r
      const { beat, lengths, starts, spans, total } = lay
      const i = r.chordIndex
      const span = spans[i]
      const nominal = lengths[i]
      const start = r.chordTime - (span.length - nominal) * beat
      if (start >= now + SCHEDULE_AHEAD) break
      droneChord(r, i, now)
      if (current.mainOn !== false && !r.mainDone) {
        const link: BassLink = {
          tiedIn: i > 0 && i !== r.firstIndex && tiesIntoNext(current, i - 1, spans[i - 1].length),
          tieOut: tiesIntoNext(current, i, span.length),
        }
        const loop = pass
        const held = i > 0 && i !== r.firstIndex ? chordTie(current, i - 1, spans) : undefined
        const first = r.resumed && i === r.firstIndex
        const heard = (n: Omit<HeardNote, 'loop'> & { delay: number }) => {
          if (late(n.delay)) return
          later(n.delay, () =>
            live.current.onBassNote?.({
              midi: n.midi,
              loop,
              beat: n.beat,
              beats: n.beats,
              room: n.room,
              articulation: n.articulation,
            }),
          )
        }
        scheduleChord(
          followed(r),
          current,
          i,
          start - now,
          beat,
          span.length,
          span.start,
          link,
          heard,
          { held, out: chordTie(current, i, spans) },
          first ? r.skip + span.length - nominal : 0,
        )
        scheduleMelodies(
          player,
          current,
          r.chordTime - now,
          beat,
          starts[i],
          nominal,
          total,
          first ? r.skip : undefined,
        )
      }
      r.droneBars += nominal / lay.bar
      r.heads.push({
        time: r.chordTime,
        offset: starts[i],
        beat,
        end: starts[i] + nominal,
        index: i,
        pass,
        partId: r.seg.active?.partId,
        rep: r.song ? r.seg.rep : undefined,
      })
      r.chordTime += nominal * beat
      if (r.chordTime > now) later(start - now, () => onPlaying(i))
      r.chordIndex++
    }
  }

  const drumPass = (r: Run, now: number) => {
    const { seg } = r
    while (r.drumTime < now + SCHEDULE_AHEAD && r.drumTime < r.endTime - EPS) {
      let source = r.current
      let cap = Infinity
      if (r.song) {
        const at = seg.starts.findLastIndex((s) => s.time <= r.drumTime + EPS)
        if (at < 0) break
        r.drumTime = Math.max(r.drumTime, seg.starts[at].time)
        source = seg.starts[at].inputs
        cap = seg.starts[at + 1]?.time ?? Infinity
      }
      const bar = (60 / source.bpm) * barBeats(source.meter)
      const until = Math.min(r.endTime, cap, r.mainDone ? r.mainEnd : Infinity) - r.drumTime
      const from = r.resumed ? Math.max(0, r.t0 - r.drumTime) : 0
      if (source.mainOn !== false && until > EPS) scheduleDrums(followed(r), source, r.drumTime - now, bar, until, from)
      const begin = r.drumTime + sink.latency
      if (r.drumTime + bar > now) later(r.drumTime - now, () => onBarStart(begin))
      r.drumTime = Math.min(r.drumTime + bar, cap)
    }
    while (seg.starts.length > 1 && seg.starts[1].time <= r.drumTime + EPS) seg.starts.shift()
  }

  const improvPass = (r: Run, now: number, generation: number) => {
    const c = r.improv
    const { beat, bar } = r.lay
    for (;;) {
      const layer = r.current.improvOn ? r.current.improvLayer?.current : null
      const rhythm = layer?.rhythm ?? DEFAULT_IMPROV_RHYTHM
      if (c.index >= rhythm.onsets.length || rhythm.onsets[c.index] >= bar - EPS) {
        c.index = 0
        c.bar += bar * beat
      }
      const onset = rhythm.onsets[c.index]
      const time = c.bar + onset * beat
      if (time >= now + SCHEDULE_AHEAD || time >= r.endTime) break
      if (r.resumed && time < r.t0 - EPS) {
        c.index++
        continue
      }
      const head = headAt(r.heads, time + EPS)
      const entry = head ?? r.heads[0]
      if (!layer || !entry) c.prev = null
      else {
        if (entry.time !== c.entry) {
          c.entry = entry.time
          c.step = 0
        }
        const result = layer.next(entry.index, c.step, c.prev, c.dir, isStrongOnset(onset) || c.step === 0)
        if (result) {
          const n = result.note
          const beats = rhythmLength(rhythm, c.index, bar)
          c.prev = n
          c.dir = result.dir
          player.playMelody(n.midi, beats * beat * LEGATO_IMPROV, time - now, layer.sound, isOnBeat(onset) ? 1 : 0.8)
          if (head && !late(time - now)) {
            const signalled: ImprovNote = {
              ...n,
              loop: head.pass,
              beat: head.offset + (time - head.time) / head.beat,
              beats,
            }
            later(time - now, () => {
              if (improvRun() === generation) live.current.onImprovNote?.(signalled)
            })
          }
        }
        c.step++
      }
      c.index++
    }
  }

  // The playhead and the improv line only look back to the head that is sounding, anything older is no use.
  const trimHeads = (r: Run, now: number) => {
    const sounding = r.heads.findLastIndex((h) => h.time <= now - sink.latency)
    if (sounding > 0) r.heads.splice(0, sounding)
    const clock = r.droneClock.findLastIndex((c) => c.time <= now - sink.latency)
    if (clock > 0) r.droneClock.splice(0, clock)
  }

  const settle = (r: Run, now: number) => {
    if (r.endTime !== Infinity && r.drumTime >= r.endTime - EPS && !r.finished) {
      r.finished = true
      later(r.endTime - now, () => {
        live.current.onImprovNote?.(null)
        live.current.onEnd?.()
      })
    }
    if (r.finished && now - sink.latency >= r.endTime) stopScheduler()
  }

  const tick = (r: Run) => {
    const now = audioNow()
    if (!r.song) {
      r.current = live.current
      r.lay = layoutOf(r.current)
      // An edit while the scene plays reaches the drone now, a new or removed drone waits for the next chord.
      const d = r.current.mainOn !== false && !r.mainDone ? r.current.drone : null
      if (r.drone && !d) droneRelease(r, 0)
      else if (r.drone && d && d.patch !== r.drone) {
        sink.drone({ type: 'patch', patch: d.patch, fade: 0.1 }, 0)
        r.drone = d.patch
      }
    }
    const generation = r.song ? 0 : improvRun()
    chordPass(r, now)
    drumPass(r, now)
    if (!r.song) improvPass(r, now, generation)
    trimHeads(r, now)
    settle(r, now)
  }

  // Where a song continues after a pause: the part and repeat it was in, if the song still has that part.
  const aimAt = (r: Run, at: Start) => {
    const fresh = r.segments().filter((s) => s.inputs.chords.length > 0)
    const index = fresh.findIndex((s) => s.partId === at.partId)
    if (index < 0) return null
    const lay = layoutOf(fresh[index].inputs)
    return {
      index,
      rep: Math.min(at.rep ?? 0, repeatsOf(fresh[index]) - 1),
      beat: at.beat < lay.total - EPS ? Math.max(0, at.beat) : 0,
      seconds: lay.beat,
    }
  }

  const begin = (segments: (() => Segment[]) | undefined, at: Start) => {
    const now = audioNow()
    const t0 = now + START_DELAY
    const lay = layoutOf(live.current)
    const r: Run = {
      song: segments !== undefined,
      segments: segments ?? (() => []),
      current: live.current,
      lay,
      chordIndex: 0,
      firstIndex: 0,
      chordTime: t0,
      drumTime: t0,
      endTime: Infinity,
      mainDone: false,
      mainEnd: Infinity,
      finished: false,
      heads: [],
      drone: null,
      droneEnding: false,
      sceneStart: t0,
      droneReady: 0,
      droneBars: 0,
      droneClock: [],
      improv: { bar: t0, index: 0, step: 0, entry: -1, prev: null, dir: 1 },
      seg: { active: null, rep: 0, index: 0, starts: [] },
      t0,
      skip: 0,
      resumed: at.resumed,
      origin: { beat: 0, chordIndex: 0 },
    }
    run = r
    let beat = at.beat
    if (r.song) {
      const aim = at.partId === undefined ? null : aimAt(r, at)
      beat = aim?.beat ?? 0
      // The part is entered at the time it would have started, had it played without the pause.
      const started = t0 - beat * (aim?.seconds ?? 0)
      if (!enter(r, started, now, aim ?? undefined)) r.endTime = t0
    }
    // startAt snaps to the chord, a continuation keeps the exact beat, falling back to the start when the part got shorter.
    const wanted = at.resumed && beat >= r.lay.total - EPS ? 0 : Math.max(0, beat)
    const index = Math.max(
      0,
      r.lay.starts.findLastIndex((s) => s <= wanted + EPS),
    )
    const place = at.resumed ? wanted : r.lay.starts[index]
    // The bars of the drums and of the melody keep their place in the progression: a chord that starts mid-bar starts
    // the first one part of the way through.
    const bars = t0 - (place % r.lay.bar) * r.lay.beat
    r.chordIndex = index
    r.firstIndex = index
    r.skip = place - r.lay.starts[index]
    r.chordTime = t0 - r.skip * r.lay.beat
    r.drumTime = bars
    r.improv.bar = bars
    r.droneBars = at.droneBars != null ? at.droneBars - r.skip / r.lay.bar : r.lay.starts[index] / r.lay.bar
    if (!r.song && at.resumed) r.sceneStart = t0 - place * r.lay.beat
    r.origin = { beat: place, chordIndex: index, partId: r.seg.active?.partId, rep: r.song ? r.seg.rep : undefined }
    tick(r)
    scheduler = timers.setInterval(() => tick(r), TICK_MS)
  }

  const play = ({ segments, startAt = 0, ...overrides }: PlayOptions = {}) => {
    stop()
    pass++
    live.current = { ...live.current, ...overrides }
    begin(segments, { beat: startAt, resumed: false })
  }

  const sounding = () => {
    if (scheduler === null || !run) return null
    const now = audioNow() - sink.latency
    const head = headAt(run.heads, now)
    if (!head) return null
    // A run that continues after a pause has its first chord in the past: until it is heard, it is still at the pause.
    if (run.resumed && now < run.t0) return { head, localBeat: run.origin.beat }
    return { head, localBeat: Math.min(head.offset + (now - head.time) / head.beat, head.end - EPS) }
  }

  const position = () => (suspended ? suspended.beat : (sounding()?.localBeat ?? null))

  const songPosition = (): SongPosition | null => {
    if (suspended) {
      const { partId, rep, chordIndex, beat: localBeat } = suspended
      return partId !== undefined && rep !== undefined ? { partId, rep, chordIndex, localBeat } : null
    }
    const heard = sounding()
    if (!run?.song || !heard) return null
    const { head, localBeat } = heard
    if (head.partId === undefined || head.rep === undefined) return null
    return { partId: head.partId, rep: head.rep, chordIndex: head.index, localBeat }
  }

  const droneBars = () => {
    if (suspended) return suspended.droneBars
    if (scheduler === null || !run?.drone) return null
    const now = audioNow() - sink.latency
    const c = run.droneClock.findLast((a) => a.time <= now)
    return c ? c.bars + ((now - c.time) * c.bpm) / (60 * c.beats) : null
  }

  const pause = () => {
    const r = run
    if (!r || scheduler === null || suspended) return
    const heard = sounding()
    const at: Origin = heard
      ? { beat: heard.localBeat, chordIndex: heard.head.index, partId: heard.head.partId, rep: heard.head.rep }
      : r.origin
    const bars = droneBars()
    halt()
    hold({ ...at, droneBars: bars, segments: r.song ? r.segments : undefined })
    onPlaying(at.chordIndex)
    if (at.partId !== undefined && at.rep !== undefined) onSegment?.(at.partId, at.rep)
  }

  const resume = () => {
    const from = suspended
    if (!from) return
    hold(null)
    begin(from.segments, {
      beat: from.beat,
      resumed: true,
      partId: from.partId,
      rep: from.rep,
      droneBars: from.droneBars,
    })
  }

  return {
    play,
    stop,
    pause,
    resume,
    paused: () => suspended !== null,
    running: () => scheduler !== null && run !== null && !run.finished,
    resumeMain: () => {
      if (!run) return
      run.mainDone = false
      run.mainEnd = Infinity
    },
    position,
    songPosition,
    droneBars,
    pendingTimers: () => pending.size,
  }
}
