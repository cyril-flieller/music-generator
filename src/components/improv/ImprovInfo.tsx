import { Text, Tooltip } from '@mantine/core'
import type { ReactNode } from 'react'
import { IconArrowsExchange, IconPalette, IconRoute, IconTarget, IconTriangle, IconWaveSine } from '@tabler/icons-react'
import type { ArpPattern } from '../../theory/arpeggio'
import { roleOfPc, type Chord } from '../../theory/chords'
import { STRING_SET_LABELS, type Follow, type ImprovView, type NeckMode } from '../../theory/improvNeck'
import { noteName, type SpelledNote } from '../../theory/notes'
import { toneOfDegree } from '../../display/tones'
import { clsx } from '../../util/clsx'

function Info({ icon, hint, title, children }: { icon: ReactNode; hint: string; title?: string; children: ReactNode }) {
  return (
    <div className="info-item">
      <Tooltip label={hint} openDelay={200} withArrow>
        <span className="info-icon">{icon}</span>
      </Tooltip>
      <Text fz="xs" c="dimmed" span title={title}>
        {children}
      </Text>
    </div>
  )
}

function Notes({ notes, chord }: { notes: SpelledNote[]; chord: Chord }) {
  return (
    <span className="info-notes">
      {notes.map((n, i) => {
        const role = roleOfPc(chord, n.pc)
        return (
          <span key={i}>
            {i > 0 && ' · '}
            <span className={clsx('info-note', role && 'tone')}>
              {noteName(n)}
              {role && <sub className="info-role">{role}</sub>}
            </span>
          </span>
        )
      })}
    </span>
  )
}

interface Props {
  improv: ImprovView
  neckMode: NeckMode
  follow: Follow
  piano: boolean
  stringSets: number[]
  pattern: ArpPattern
  randomName: string | null
}

export function ImprovInfo({ improv, neckMode, follow, piano, stringSets, pattern, randomName }: Props) {
  const { chord, triad, tones, scaleName, showAll, triadGroups, ringed, noPentaOnChord, pentaFallback } = improv
  const playing = pattern.kind === 'random' ? `Random, now: ${randomName ?? 'picked on the next chord'}` : undefined
  return (
    <div className="info-box improv-info">
      {neckMode === 'triads' ? (
        <>
          <Info icon={<IconTriangle size={14} />} hint="Triad of the current chord">
            <span className="info-name">{triad.symbol} triad</span> <Notes notes={triad.tones} chord={triad} />
          </Info>
          <Info icon={<IconTarget size={14} />} hint="Where the triads are shown">
            {piano
              ? 'Tinted keys: rest of the scale'
              : `Every inversion on ${stringSets.map((k) => STRING_SET_LABELS[k]).join(', ')}`}
          </Info>
          {showAll ? (
            <Info icon={<IconPalette size={14} />} hint="One color per chord, the one of its chord card">
              {triadGroups.map((g) => (
                <span key={g.index} className="path-key" data-tone={toneOfDegree(g.triad.degree)}>
                  <span className="path-dot" aria-hidden />
                  <span className="chord-swatch">{g.triad.symbol}</span>
                </span>
              ))}
            </Info>
          ) : (
            <Info icon={<IconPalette size={14} />} hint="Labels on the neck">
              Root, 3rd and 5th labeled, lines join each inversion
            </Info>
          )}
          <Info icon={<IconRoute size={14} />} hint="What Play does">
            {playing ?? `${pattern.name} on each chord`}
          </Info>
        </>
      ) : (
        <>
          <Info
            icon={<IconWaveSine size={14} />}
            hint="Scale shown and played"
            title={`${scaleName} ${tones.map(noteName).join(' · ')}`}
          >
            <span className="info-name">{scaleName}</span>{' '}
            <span className="info-notes">{tones.map(noteName).join(' · ')}</span>
          </Info>
          <Info icon={<IconTarget size={14} />} hint="Notes of the current chord">
            {ringed ? `Ringed: ${chord.symbol} chord tones` : `Colored: ${chord.symbol} chord tones`}
          </Info>
          <Info icon={<IconRoute size={14} />} hint="What Play does">
            {playing ??
              (pattern.kind === 'line'
                ? 'Scale line, chord tones on beats 1 and 3'
                : `${pattern.name} on ${neckMode === 'positions' ? 'each chord in the position' : 'each chord'}`)}
          </Info>
          {pentaFallback ? (
            <Info icon={<IconArrowsExchange size={14} />} hint="Scale over the chords">
              No pentatonic in {scaleName}, full scale used
            </Info>
          ) : noPentaOnChord ? (
            <Info icon={<IconArrowsExchange size={14} />} hint="Scale over the chords">
              * No pentatonic on {chord.symbol}, full scale used
            </Info>
          ) : (
            <Info icon={<IconArrowsExchange size={14} />} hint="Scale over the chords">
              {follow === 'chord' ? 'Scale changes with each chord' : 'Same scale over every chord'}
            </Info>
          )}
        </>
      )}
    </div>
  )
}
