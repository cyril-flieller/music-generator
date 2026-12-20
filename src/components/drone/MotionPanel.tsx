import { SegmentedControl, VisuallyHidden } from '@mantine/core'
import { useRef, useState } from 'react'
import { usePhone } from '../../hooks/usePhone'
import {
  BAR_STEPS,
  FOLLOW_SOURCES,
  MAX_FALL_MS,
  MAX_RISE_MS,
  MAX_SECONDS,
  MIN_FALL_MS,
  MIN_RISE_MS,
  MIN_SECONDS,
  WAVE_SHAPES,
  type DroneDrift,
  type DroneFollowMod,
  type DroneMods,
  type DroneWave,
  type FollowSource,
  type WaveShape,
} from '../../theory/droneTypes'
import { OptionSelect } from '../OptionSelect'
import { drawMod } from './canvas'
import { useDrone } from './context'
import { LockButton } from './LockButton'
import { ModBadge } from './ModBadge'
import { MOD_INDEXES, MOD_KINDS, MOD_NAMES, routeCount, type ModIndex } from './motion'
import { RouteList } from './RouteList'
import { RouteMatrix } from './RouteMatrix'
import { discreteScale, formatBars, formatMs, formatPercent, formatSeconds, ratioScale, unitScale } from './scales'
import { useLoopCanvas } from './useLoop'
import { ValueSlider } from './ValueSlider'

const SHAPE_NAMES: Record<WaveShape, string> = { sine: 'Sine', triangle: 'Triangle', square: 'Square' }
const SOURCE_NAMES: Record<FollowSource, string> = { kick: 'Kick', drums: 'Drums', bass: 'Bass', chords: 'Chords' }
const SOURCE_OPTIONS = FOLLOW_SOURCES.map((s) => ({ value: s, label: SOURCE_NAMES[s] }))

const barsScale = discreteScale(BAR_STEPS)
const secondsScale = ratioScale(MIN_SECONDS, MAX_SECONDS)
const riseScale = ratioScale(MIN_RISE_MS, MAX_RISE_MS)
const fallScale = ratioScale(MIN_FALL_MS, MAX_FALL_MS)

// The picture of a modulator over time. The loop draws it, a render only asks for a still frame.
function Curve({ index }: { index: ModIndex }) {
  const { drone, clock, canvases } = useDrone()
  const canvas = useRef<HTMLCanvasElement>(null)
  useLoopCanvas(canvases, canvas, (ctx, w, h, time) =>
    drawMod(ctx, w, h, time, { drone, index, clock: clock(), palette: canvases.palette() }),
  )
  return <canvas ref={canvas} className="drone-mod-canvas" role="img" aria-label={`${MOD_NAMES[index]} over time`} />
}

type Change = Partial<DroneWave> | Partial<DroneDrift> | Partial<DroneFollowMod>

// The modulators with one of them changed.
function modsWith(mods: DroneMods, index: ModIndex, change: Change): DroneMods {
  if (index === 3) return { ...mods, follow: { ...mods.follow, ...change } }
  if (index === 2) return { ...mods, drift: { ...mods.drift, ...change } }
  return { ...mods, waves: mods.waves.map((w, i) => (i === index ? { ...w, ...change } : w)) as DroneMods['waves'] }
}

function Settings({ index }: { index: ModIndex }) {
  const { drone, send } = useDrone()
  const { mods } = drone
  const name = MOD_NAMES[index]
  const store = (change: Change) => send({ type: 'drone/patch', patch: { mods: modsWith(mods, index, change) } })
  const heard = (change: Change) => ({ ...drone, mods: modsWith(mods, index, change) })

  if (index === 3) {
    const { follow } = mods
    return (
      <>
        <OptionSelect
          size="xs"
          aria-label={`${name} source`}
          classNames={{ input: 'drone-select' }}
          data={SOURCE_OPTIONS}
          value={follow.source}
          onChange={(source) => store({ source: source as FollowSource })}
        />
        <ValueSlider
          label="Rise"
          name={`${name} rise`}
          scale={riseScale}
          value={follow.rise}
          format={formatMs}
          toPatch={(rise) => heard({ rise })}
          onCommit={(rise) => store({ rise })}
        />
        <ValueSlider
          label="Fall"
          name={`${name} fall`}
          scale={fallScale}
          value={follow.fall}
          format={formatMs}
          toPatch={(fall) => heard({ fall })}
          onCommit={(fall) => store({ fall })}
        />
      </>
    )
  }

  const wave = index === 0 || index === 1 ? mods.waves[index] : null
  const cycle = wave ?? mods.drift
  return (
    <>
      {wave && (
        <SegmentedControl
          size="xs"
          fullWidth
          aria-label={`${name} shape`}
          className="drone-segments"
          value={wave.shape}
          onChange={(shape) => store({ shape: shape as WaveShape })}
          data={WAVE_SHAPES.map((s) => ({ value: s, label: SHAPE_NAMES[s] }))}
        />
      )}
      <SegmentedControl
        size="xs"
        fullWidth
        aria-label={`${name} timing`}
        className="drone-segments"
        value={cycle.sync ? 'bars' : 'seconds'}
        onChange={(v) => store({ sync: v === 'bars' })}
        data={[
          { value: 'bars', label: 'Bars' },
          { value: 'seconds', label: 'Seconds' },
        ]}
      />
      {cycle.sync ? (
        <ValueSlider
          key="bars"
          label="Cycle"
          name={`${name} cycle`}
          scale={barsScale}
          value={cycle.bars}
          format={(v) => formatBars(v)}
          toPatch={(bars) => heard({ bars })}
          onCommit={(bars) => store({ bars })}
        />
      ) : (
        <ValueSlider
          key="seconds"
          label="Cycle"
          name={`${name} cycle`}
          scale={secondsScale}
          value={cycle.seconds}
          format={formatSeconds}
          toPatch={(seconds) => heard({ seconds })}
          onCommit={(seconds) => store({ seconds })}
        />
      )}
      {index === 2 ? (
        <ValueSlider
          label="Smooth"
          name={`${name} smooth`}
          scale={unitScale}
          value={mods.drift.smooth}
          format={formatPercent}
          toPatch={(smooth) => heard({ smooth })}
          onCommit={(smooth) => store({ smooth })}
        />
      ) : (
        <ValueSlider
          label="Skew"
          name={`${name} skew`}
          scale={unitScale}
          value={wave?.skew ?? 0}
          format={formatPercent}
          toPatch={(skew) => heard({ skew })}
          onCommit={(skew) => store({ skew })}
        />
      )}
    </>
  )
}

function ModulatorCard({ index }: { index: ModIndex }) {
  const { drone } = useDrone()
  const count = routeCount(drone.routes, index)
  return (
    <div className="drone-mod" role="group" aria-label={MOD_NAMES[index]} data-mod={index + 1}>
      <div className="drone-mod-head">
        <ModBadge index={index} />
        <span className="drone-mod-name">{MOD_KINDS[index]}</span>
        <span className="drone-mod-count">
          {count} {count === 1 ? 'route' : 'routes'}
        </span>
      </div>
      <Curve index={index} />
      <div className="drone-sliders drone-mod-settings">
        <Settings index={index} />
      </div>
      <RouteList index={index} />
    </div>
  )
}

export function MotionPanel({ title }: { title?: string }) {
  const { drone } = useDrone()
  const phone = usePhone()
  const [shown, setShown] = useState<ModIndex>(0)
  return (
    <div className="drone-zone drone-motion" role="group" aria-label="Motion">
      <div className="drone-zone-head">
        {title && <h4 className="drone-zone-title">{title}</h4>}
        <p className="drone-motion-hint">Each route moves one control. Left pulls it down, right pushes it up.</p>
        <LockButton lock="motion" />
      </div>
      {phone ? (
        <>
          <SegmentedControl
            size="xs"
            fullWidth
            aria-label="Modulator"
            className="drone-segments drone-mod-chips"
            value={String(shown)}
            onChange={(v) => setShown(Number(v) as ModIndex)}
            data={MOD_INDEXES.map((i) => ({
              value: String(i),
              label: (
                <span className="drone-modchip">
                  <VisuallyHidden>
                    {MOD_NAMES[i]}, {routeCount(drone.routes, i)} routes
                  </VisuallyHidden>
                  <span className="drone-modchip-top" aria-hidden>
                    <ModBadge index={i} />
                    <span className="drone-modchip-count">{routeCount(drone.routes, i)}</span>
                  </span>
                  <span className="drone-modchip-name" aria-hidden>
                    {MOD_KINDS[i]}
                  </span>
                </span>
              ),
            }))}
          />
          <ModulatorCard key={shown} index={shown} />
        </>
      ) : (
        <>
          <div className="drone-mods">
            {MOD_INDEXES.map((i) => (
              <ModulatorCard key={i} index={i} />
            ))}
          </div>
          <RouteMatrix />
        </>
      )}
    </div>
  )
}
