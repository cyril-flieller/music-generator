import { demoSong, line, type FxEntry, type SceneSpec, type TrackSpec } from './build'

// Mozart, Symphony No. 40 in G minor K. 550, first movement, Molto allegro. The notes are those of a sequenced MIDI of
// the full orchestral score (midiworld.com), as no engraved edition could be fetched (Mutopia has no K. 550, IMSLP
// asks for a human check):
// https://www.midiworld.com/midis/other/mozart/sym40-1.mid
// Parts are bars 1 to 8, 9 to 15, 16 to 27, 28 to 41 and 44 to 51 of the movement. The violas play the pulse in two
// voices, the oboes, clarinets and bassoons in two. Staccato quarters are written as full quarters, the ornaments and
// the dynamics are not kept. The chords are read off the cello and bass line with the other voices, the score has none.
// The song tempo is capped at 180, the sequence is near 200.
// The markings are read from the Neue Mozart-Ausgabe score (IV/11/9, Internationale Stiftung Mozarteum), pages 125 to
// 128 of the edition, as scanned at https://dme.mozarteum.at/DME/objs/ed/ucb12_111_125.jpg and the three after it.
// Kept: p and f, the sf of bars 34 to 37 as an accent, the slurs of the strings and the staccato of the wind chords
// of bar 19 and of the string strokes of bars 30 to 33. Not kept: the strokes after bar 33, the slurs of the winds and
// of the violas and basses, the dots of bars 46 and 47.
// The chords carry the same p and f, one chord to a bar of the score from the rise on. The p of bar 20 is the first
// written in that bar (the bassoons), the strings take it on the last beat. The sf of bars 34 to 37 is played at full
// level, the f lifted by the accent.

const THEME = {
  violinOne: line(`
  p r:12 ( Eb5:2 D5:2 )
  D5:4 ( Eb5:2 D5:2 ) D5:4 ( Eb5:2 D5:2 )
  ( D5:4 Bb5:3 ) r:5 Bb5:2 A5:2
  G5:4 ( G5:2 F5:2 ) Eb5:4 ( Eb5:2 D5:2 )
  C5:4 C5:3 r:5 ( D5:2 C5:2 )
  C5:4 ( D5:2 C5:2 ) C5:4 ( D5:2 C5:2 )
  ( C5:4 A5:3 ) r:5 ( A5:2 G5:2 )
  F#5:4 ( F#5:2 Eb5:2 ) D5:4 ( D5:2 C5:2 )
`),
  violinTwo: line(`
  p r:12 ( Eb4:2 D4:2 )
  D4:4 ( Eb4:2 D4:2 ) D4:4 ( Eb4:2 D4:2 )
  ( D4:4 Bb4:3 ) r:5 ( Bb4:2 A4:2 )
  G4:4 ( G4:2 F4:2 ) Eb4:4 ( Eb4:2 D4:2 )
  C4:4 C4:3 r:5 ( D4:2 C4:2 )
  C4:4 ( D4:2 C4:2 ) C4:4 ( D4:2 C4:2 )
  ( C4:4 A4:3 ) r:5 ( A4:2 G4:2 )
  F#4:4 ( F#4:2 Eb4:2 ) D4:4 ( D4:2 C4:2 )
`),
  viola: line(`
  p Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 D4:1 r:1 D4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Eb4:1
  r:1 Eb4:1 r:1 A4:1 r:1 A4:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A4:1 r:1 A4:1 r:1 Eb4:1
  r:1 Eb4:1 r:1 A4:1 r:1 A4:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A4:1 r:1 A4:1 r:1 D4:1
  r:1 D4:1 r:1 C5:1 r:1 C5:1 r:1 D4:1 r:1 D4:1 r:1 C5:1 r:1 C5:1 r:1 C4:1
  r:1 C4:1 r:1 A4:1 r:1 A4:1 r:1 F#4:1 r:1 F#4:1 r:1 A4:1 r:1 A4:1
`),
  violaLow: line(`
  p G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1
  r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1
  r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1 r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1
  r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 A3:1
  r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1
  r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1
  r:1 A3:1 r:1 D4:1 r:1 D4:1 r:1 A3:1 r:1 A3:1 r:1 D4:1 r:1 D4:1 r:1 A3:1
  r:1 A3:1 r:1 C4:1 r:1 C4:1 r:1 A3:1 r:1 A3:1 r:1 F#4:1 r:1 F#4:1
`),
  cello: line(`
  p G2:4 r:12 G3:4
  r:12 G2:4
  r:12 G3:4
  r:12 G2:4
  r:12 G3:4
  r:12 F#2:4
  r:12 D3:4
`),
}

const RISE = {
  violinOne: line(`
  p Bb4:4 Bb4:3 r:5 Bb5:2 A5:2
  ( A5:4 C6:4 F#5:4 A5:4 )
  ( G5:4 D5:3 ) r:5 Bb5:2 A5:2
  ( A5:4 C6:4 F#5:4 A5:4 )
  ( G5:4 Bb5:4 A5:2 G5:2 F5:2 Eb5:2 )
  D5:16~
  C#5:16~
`),
  violinTwo: line(`
  p Bb3:4 Bb3:3 r:5 ( Bb4:2 A4:2 )
  ( A4:4 C5:4 F#4:4 A4:4 )
  ( G4:4 D4:3 ) r:5 ( Bb4:2 A4:2 )
  ( A4:4 C5:4 F#4:4 A4:4 )
  ( G4:4 Bb4:4 A4:2 G4:2 F4:2 Eb4:2 )
  D4:16~
  C#4:16~
`),
  viola: line(`
  p D4:1 r:1 D4:1 r:1 G4:1 r:1 G4:1 r:1 D4:1 r:1 D4:1 r:1 G4:1 r:1 G4:1 r:1 Eb4:1
  r:1 Eb4:1 r:1 F#4:1 r:1 F#4:1 r:1 Eb4:1 r:1 Eb4:1 r:1 F#4:1 r:1 F#4:1 r:1 D4:1
  r:1 D4:1 r:1 G4:1 r:1 G4:1 r:1 D4:1 r:1 D4:1 r:1 G4:1 r:1 G4:1 r:1 Eb4:1
  r:1 Eb4:1 r:1 F#4:1 r:1 F#4:1 r:1 Eb4:1 r:1 Eb4:1 r:1 F#4:1 r:1 F#4:1 r:1 D4:16
  
  Bb3:12 A3:4
  G3:8 F#3:4 G3:4
`),
  violaLow: line(`
  p G3:1 r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1 r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 A3:1
  r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 G3:1
  r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1 r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 A3:1
  r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 G3:16
  
`),
  cello: line(`
  p G2:4 r:12 C3:16
  
  Bb2:16
  C3:16
  Bb2:16
  E3:16
  Eb3:16
`),
  flute: line(`
  p r:84 F#5:4
  
  
  
  
  G5:4 A5:4
  Bb5:4 C6:2 Bb5:2 A5:4 G5:4
`),
  clarinet: line(`
  p r:84 F#4:4
  
  
  
  
  G4:4 A4:4
  Bb4:4 C5:2 Bb4:2 A4:4 G4:4
`),
  bassoon: line(`
  p r:84 F#3:4
  
  
  
  
  G3:4 A3:4
  Bb3:4 C4:2 Bb3:2 A3:4 G3:4
`),
}

const TUTTI = {
  violinOne: line(`
  f D5:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:4 D4:2 D4:2 D4:4 D4:2 D4:2
  D4:6 r:6 p ( Eb5:2 D5:2 )
  D5:4 ( Eb5:2 D5:2 ) D5:4 ( Eb5:2 D5:2 )
  ( D5:4 Bb5:3 ) r:5 Bb5:2 A5:2
  G5:4 ( G5:2 F5:2 ) Eb5:4 ( Eb5:2 D5:2 )
  ( C5:4 C5:3 ) r:5 ( F5:2 Eb5:2 )
  Eb5:4 ( F5:2 Eb5:2 ) Eb5:4 ( F5:2 Eb5:2 )
  ( Eb5:4 C6:3 ) r:5 ( C6:2 Bb5:2 )
  A5:4 ( A5:2 G5:2 ) F5:4 ( F5:2 Eb5:2 )
`),
  violinTwo: line(`
  f D4:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:4 D4:2 D4:2 D4:4 D4:2 D4:2
  D4:6 r:6 p ( Eb4:2 D4:2 )
  D4:4 ( Eb4:2 D4:2 ) D4:4 ( Eb4:2 D4:2 )
  ( D4:4 Bb4:3 ) r:5 ( Bb4:2 A4:2 )
  G4:4 ( G4:2 F4:2 ) Eb4:4 ( Eb4:2 D4:2 )
  ( C4:4 C4:3 ) r:5 ( F4:2 Eb4:2 )
  Eb4:4 ( F4:2 Eb4:2 ) Eb4:4 ( F4:2 Eb4:2 )
  ( Eb4:4 C5:3 ) r:5 ( C5:2 Bb4:2 )
  A4:4 ( A4:2 G4:2 ) F4:4 ( F4:2 Eb4:2 )
`),
  viola: line(`
  f A3:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:6 r:6 D4:2 D4:2
  D4:4 D4:2 D4:2 D4:4 D4:2 D4:2
  D4:6 r:26 p Bb3:1
  
  r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 D4:1 r:1 D4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1
  r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G4:1 r:1 G4:1 r:1 C4:1
  r:1 C4:1 r:1 A4:1 r:1 A4:1 r:1 C4:1 r:1 C4:1 r:1 A4:1 r:1 A4:1 r:1 Eb4:1
  r:1 Eb4:1 r:1 C5:1 r:1 C5:1 r:1 C4:1 r:1 C4:1 r:1 A4:1 r:1 A4:1
`),
  violaLow: line(`
  r:96 p G3:1
  
  
  
  
  
  r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1 r:1 G3:1 r:1 D4:1 r:1 D4:1 r:1 G3:1
  r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1
  r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1
  r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 G3:1 r:1 G3:1 r:1 Bb3:1 r:1 Bb3:1 r:1 A3:1
  r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1 r:1 C4:1
  r:1 C4:1 r:1 Eb4:1 r:1 Eb4:1 r:1 A3:1 r:1 A3:1 r:1 Eb4:1 r:1 Eb4:1
`),
  cello: line(`
  f D3:6 r:6 D3:2 D3:2
  D3:6 r:6 D3:2 D3:2
  D3:6 r:6 D3:2 D3:2
  D3:4 D3:2 D3:2 D3:4 D3:2 D3:2
  D3:6 r:26 p G2:4
  
  r:12 G3:4
  r:12 Eb2:4
  r:12 C3:4
  r:12 F2:4
  r:12 F3:4
`),
  flute: line(`
  f F#5:3 r:5 C#6:8
  D6:4 r:4 C#6:8
  D6:4 r:4 C#6:8
  D6:4.  C#6:4.  D6:4.  C#6:4.  D6:6
`),
  oboe: line(`
  f r:8 Bb5:8
  A5:4 r:4 Bb5:8
  A5:4 r:4 Bb5:8
  A5:4.  Bb5:4.  A5:4.  Bb5:4.  A5:6
  r:26 p Bb5:32
  
  
  
  C5:32
  
  A5:32
  
`),
  oboeLow: line(`
  f r:8 G5:8
  F#5:4 r:4 G5:8
  F#5:4 r:4 G5:8
  F#5:4.  G5:4.  F#5:4.  G5:4.  F#5:6
  r:26 p D5:32
  
  
  
  r:32 C5:32
  
  
  
`),
  clarinet: line(`
  f F#4:3 r:5 E5:8
  F#5:4 r:4 E5:8
  F#5:4 r:4 E5:8
  F#5:4.  E5:4.  F#5:4.  E5:4.  F#5:6
`),
  clarinetLow: line(`
  f r:8 C#5:8
  D5:4 r:4 C#5:8
  D5:4 r:4 C#5:8
  D5:4.  C#5:4.  D5:4.  C#5:4.  D5:6
`),
  bassoon: line(`
  f F#3:3 r:5 E4:8
  F#4:4 r:4 E4:8
  F#4:4 r:4 E4:8
  F#4:4.  E4:4.  F#4:4.  E4:4.  p F#4:8
  C4:8
  Bb3:8 A3:8
  Bb3:4 r:28 G4:32
  
  
  
  F4:32
  
`),
  bassoonLow: line(`
  f r:8 Bb3:8
  A3:4 r:4 Bb3:8
  A3:4 r:4 Bb3:8
  A3:4.  Bb3:4.  A3:4.  Bb3:4.  p A3:16
  
  G3:8 F#3:8
  G3:4 r:28 Eb4:32
  
  
  
  Eb4:32
  
`),
  hornB: line(`
  f r:8 Bb4:8
  D5:4 r:4 Bb4:8
  D5:4 r:4 Bb4:8
  D5:4.  Bb4:4.  D5:4.  Bb4:4.  D5:6
`),
  hornG: line(`
  f r:8 G4:8
  A4:4 r:4 G4:8
  A4:4 r:4 G4:8
  A4:4.  G4:4.  A4:4.  G4:4.  A4:6
`),
}

const STORM = {
  violinOne: line(`
  f Bb5:16
  F5:14 F5:2
  Eb5:4.  G5:4.  Bb5:4. r:4 D5:4.
   F5:4.  Bb5:4. r:2 D5:2
  C5:4.  Eb5:4.  G5:4.  C5:4.  Bb4:4.
   D5:4.  F5:4. r:2 F5:2
  E5:2 F5:2 G5:2 A5:2 Bb5:2 C6:2 C#6:2 F5:2
  E5:2 F5:2 G5:2 A5:2 Bb5:2 C6:2 C#6:2 F5:2
  E5:2 F5:2 G5:2 A5:2 Bb5:2 C6:2 C#6:2 F5:2
  E5:2 F5:2 G5:2 A5:2 Bb5:2 C6:2 C#6:2 E5:2
  F5:6 r:2 C6:2 r:2 A5:2 r:2 C#6:6
  r:2 E5:2 r:2 G5:2 r:2 F5:6
  r:2 C6:2 A5:2 C6:2 A5:2
  C#6:2 Bb5:2 C#6:2 Bb5:2 E5:2 G5:2 E5:2 G5:1
`),
  violinTwo: line(`
  f Bb4:16
  F5:14 F5:2
  Eb5:4.  G5:4.  Bb5:4. r:4 D5:4.
   F5:4.  Bb5:4. r:2 D5:2
  C5:4.  Eb5:4.  G5:4.  C5:4.  Bb4:4.
   D5:4.  F5:4. r:2 F4:2
  E4:1 r:1 F4:1 r:1 G4:1 r:1 A4:1 r:1 Bb4:1 r:1 C5:1 r:1 C#5:1 r:1 F4:1 r:1 E4:1
  r:1 F4:1 r:1 G4:1 r:1 A4:1 r:1 Bb4:1 r:1 C5:1 r:1 C#5:1 r:1 F4:1 r:1 E4:1
  r:1 F4:1 r:1 G4:1 r:1 A4:1 r:1 Bb4:1 r:1 C5:1 r:1 C#5:1 r:1 F4:1 r:1 E4:1
  r:1 F4:1 r:1 G4:1 r:1 A4:1 r:1 Bb4:1 r:1 C5:1 r:1 C#5:1 r:1 E4:1 r:1 F4:1
  r:1 F5:1 r:1 F5:1 r:1 F5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 C#5:1
  r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C5:1
  r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 C#5:1
  r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1
`),
  viola: line(`
  f Bb4:1 r:1 Bb4:1 r:1 D5:1 r:1 Bb4:1 r:1 D5:1 r:1 Bb4:1 r:1 D5:1 r:1 Bb4:1 r:1 C5:1
  r:1 A4:1 r:1 C5:1 r:1 A4:1 r:1 C5:1 r:1 A4:1 r:1 C5:1 r:1 A4:1 r:1 Bb4:1
  r:1 G4:1 r:1 Bb4:1 r:1 G4:1 r:1 Bb4:1 r:1 G4:1 r:1 Bb4:1 r:1 G4:1 r:1 Bb4:1
  r:1 F4:1 r:1 Bb4:1 r:1 F4:1 r:1 Bb4:1 r:1 F4:1 r:1 Bb4:1 r:1 F4:1 r:1 G4:1
  r:1 Eb4:1 r:1 G4:1 r:1 Eb4:1 r:1 G4:1 r:1 Eb4:1 r:1 G4:1 r:1 Eb4:1 r:1 F4:1
  r:1 D4:1 r:1 F4:1 r:1 D4:1 r:1 F4:1 r:1 D4:1 r:1 F4:1 r:1 D4:1 r:1 C4:16^
  
  C4:6^ r:2 C#4:6^ r:2 C4:6^
  r:2 C#4:6^ r:2 C4:6^
  r:8 C4:1 r:1 F4:1
  r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 A4:1 r:1 A4:1 r:1 C5:1 r:1 C5:1 r:1 Bb4:1
  r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 A4:1
  r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 C5:1 r:1 A4:1 r:1 C5:1 r:1 Bb4:1
  r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 G4:1 r:1 E4:1 r:1 G4:1 r:1 E4:1
`),
  violaLow: line(`
  f D4:1
`),
  cello: line(`
  f Bb3:1 r:1 D4:1 r:1 Bb3:1 r:1 D4:1 r:1 Bb3:1 r:1 D4:1 r:1 Bb3:1 r:1 D4:1 r:1 A3:1
  r:1 C4:1 r:1 A3:1 r:1 C4:1 r:1 A3:1 r:1 C4:1 r:1 A3:1 r:1 C4:1 r:1 G3:1
  r:1 Bb3:1 r:1 G3:1 r:1 Bb3:1 r:1 G3:1 r:1 Bb3:1 r:1 G3:1 r:1 Bb3:1 r:1 F3:1
  r:1 Bb3:1 r:1 F3:1 r:1 Bb3:1 r:1 F3:1 r:1 Bb3:1 r:1 F3:1 r:1 Bb3:1 r:1 Eb3:1
  r:1 G3:1 r:1 Eb3:1 r:1 G3:1 r:1 Eb3:1 r:1 G3:1 r:1 Eb3:1 r:1 G3:1 r:1 D3:1
  r:1 F3:1 r:1 D3:1 r:1 F3:1 r:1 D3:1 r:1 F3:1 r:1 D3:1 r:1 F3:1 r:1 C3:16^
  
  C3:6^ r:2 C#3:6^ r:2 C3:6^
  r:2 C#3:6^ r:2 C3:6^
  r:8 C3:2
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1
  r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1
  r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1
  r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1
`),
  flute: line(`
  f Bb5:16
  F6:16
  Eb6:16
  D6:16
  C6:16
  Bb5:16
  E6:14^ F6:2
  E6:14^ F6:2
  E6:14^ F6:2
  E6:16^
  F6:8 Eb6:8
  C#6:8 E6:8
  F6:8 Eb6:8
  C#6:8 E6:8
`),
  oboe: line(`
  f Bb5:16
  F5:16
  Eb5:16
  D5:16
  C5:16
  Bb4:16
  Bb5:16^
  Bb5:16^
  Bb5:16^
  Bb5:16^
  A5:16
  Bb5:8 G5:8
  A5:16
  Bb5:8 G5:8
`),
  oboeLow: line(`
  f D5:16
  r:80 G5:16^
  
  
  
  
  
  G5:16^
  G5:16^
  G5:16^
  F5:24
  E5:8
  F5:16
  F5:8
`),
  clarinet: line(`
  f Bb4:16
  F4:16
  Eb5:16
  D5:16
  C5:16
  Bb4:16
  E5:14^ F5:2
  E5:14^ F5:2
  E5:14^ F5:2
  E5:16^
  F5:8 Eb5:8
  C#5:16
  C5:8 Eb5:8
  C#5:8 E5:8
`),
  clarinetLow: line(`
  f r:96 Bb4:14^
  
  
  
  
  
  r:2 Bb4:14^
  r:2 Bb4:14^
  r:2 Bb4:16^
  
  A4:8 C5:8
  Bb4:16
  A4:8 C5:8
  Bb4:8 C#5:8
`),
  bassoon: line(`
  f F4:4 Bb3:2 D4:2 Bb3:2 D4:2 Bb3:2 D4:2
  A3:2 C4:2 A3:2 C4:2 A3:2 C4:2 A3:2 C4:2
  G3:2 Bb3:2 G3:2 Bb3:2 G3:2 Bb3:2 G3:2 Bb3:2
  F3:2 Bb3:2 F3:2 Bb3:2 F3:2 Bb3:2 F3:2 Bb3:2
  Eb3:2 G3:2 Eb3:2 G3:2 Eb3:2 G3:2 Eb3:2 G3:2
  D3:2 F3:2 D3:2 F3:2 D3:2 F3:2 D3:2 F3:2
  E4:14^ F4:2
  E4:14^ F4:2
  E4:14^ F4:2
  E4:16^
  F4:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2
  F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2
  F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2
  F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2 F3:2
`),
  bassoonLow: line(`
  f D4:4 r:92 G3:14^
  
  
  
  
  
  r:2 G3:14^
  r:2 G3:14^
  r:2 G3:16^
  
  F3:2
`),
  hornB: line(`
  f Bb4:16
  F4:16
  Bb3:8 Bb3:6 Bb3:2
  Bb3:16
  r:32 Bb3:16^
  
  
  Bb3:6^ r:2 Bb3:6^ r:2 Bb3:6^
  r:2 Bb3:6^ r:2 Bb3:16^
  
  F4:16
  F4:8 F4:8
  F4:8 F4:4 F4:4
  F4:4 F4:4 F4:4 F4:4
`),
  hornG: line(`
  f r:96 G4:16^
  
  
  
  
  
  
  G4:6^ r:2 G4:6^ r:2 G4:6^
  r:2 G4:6^ r:2 G4:16^
  
`),
}

const SECOND = {
  violinOne: line(`
  p ( F5:12 E5:4
  Eb5:6 ) r:14 Bb4:2
  r:2 Bb4:4 C5:4
  D5:6 Eb5:2 C5:5 r:3 ( G5:12
  F#5:4
  F5:4 E5:4 Eb5:4 D5:4 )
  ( C5:4 Eb5:8 A4:4 )
  Bb4:6
`),
  violinTwo: line(`
  p ( F4:12 E4:4
  Eb4:6 ) r:14 Bb3:2
  r:2 Bb3:4 Bb3:4
  Bb3:6 C4:2 A3:5 r:3 ( G4:12
  F#4:4
  F4:4 E4:4 Eb4:4 D4:4 )
  ( C4:4 Eb4:8 A3:4 )
  Bb3:6
`),
  viola: line(`
  p ( D4:12 C4:4
  A3:6 ) r:14 D4:2
  r:2 D4:4 G4:4
  F4:6 r:10 ( G3:12
  A3:4
  B3:4 C4:4 A3:4 Bb3:4 )
  G3:4 r:4 C3:4 r:4 D3:6
`),
  cello: line(`
  p ( D4:12 C4:4
  F3:6 ) r:14 G3:2
  r:2 G3:4 E3:4
  F3:6 r:10 ( Eb3:12
  D3:4
  G3:4 C3:4 F3:4 Bb2:4 )
  Eb3:4 r:4 F3:4 r:4 Bb2:6
`),
  clarinet: line(`
  p r:16 Eb5:12
  F5:1 Eb5:1 D5:1 C5:1
  Bb4:4 r:76 Bb4:2
  
  
  
  
  A4:2 C5:2 Bb4:2 D5:2 C5:2 Eb5:2 D5:2
`),
  bassoon: line(`
  p r:16 Eb4:12
  F4:1 Eb4:1 D4:1 C4:1
  Bb3:4 r:76 Bb3:2
  
  
  
  
  A3:2 C4:2 Bb3:2 D4:2 C4:2 Eb4:2 D4:2
`),
}

interface Voice {
  name: string
  sound: string
  volume: number
  pan: number
  space: number
}

const VOICES: Record<string, Voice> = {
  violinOne: { name: 'Violin I', sound: 'violin', volume: 0.85, pan: -0.55, space: 0.28 },
  violinTwo: { name: 'Violin II', sound: 'tuttiStrings', volume: 0.7, pan: -0.35, space: 0.28 },
  viola: { name: 'Viola', sound: 'spiccato', volume: 0.6, pan: 0.25, space: 0.28 },
  violaLow: { name: 'Viola low', sound: 'spiccato', volume: 0.5, pan: 0.3, space: 0.28 },
  cello: { name: 'Cello', sound: 'cello', volume: 0.85, pan: 0.5, space: 0.28 },
  flute: { name: 'Flute', sound: 'flute', volume: 0.6, pan: -0.2, space: 0.24 },
  oboe: { name: 'Oboe', sound: 'oboe', volume: 0.6, pan: -0.08, space: 0.24 },
  oboeLow: { name: 'Oboe II', sound: 'oboe', volume: 0.5, pan: -0.04, space: 0.24 },
  clarinet: { name: 'Clarinet', sound: 'clarinet', volume: 0.6, pan: 0.08, space: 0.24 },
  clarinetLow: { name: 'Clarinet II', sound: 'clarinet', volume: 0.5, pan: 0.12, space: 0.24 },
  bassoon: { name: 'Bassoon', sound: 'bassoon', volume: 0.65, pan: 0.25, space: 0.24 },
  bassoonLow: { name: 'Bassoon II', sound: 'bassoon', volume: 0.55, pan: 0.3, space: 0.24 },
  hornB: { name: 'Horn in Bb', sound: 'horn', volume: 0.6, pan: 0.4, space: 0.32 },
  hornG: { name: 'Horn in G', sound: 'horn', volume: 0.55, pan: 0.45, space: 0.32 },
}

const orchestra = (
  notes: Record<string, ReturnType<typeof line>>,
  sounds: Record<string, string> = {},
  gain = 1,
): TrackSpec[] =>
  Object.entries(notes).map(([key, lines]) => {
    const { name, sound, volume, pan, space } = VOICES[key]
    const fx: FxEntry[] = [{ type: 'reverb', space: 'hall', level: space }]
    return { name, sound: sounds[key] ?? sound, notes: lines, channel: { volume: volume * gain, pan, fx } }
  })

const key = { key: 'G', mode: 'major-5' }

// A G minor ground: F# and E diminished, D7 and Eb7 are borrowed from outside the natural minor.
const theme: SceneSpec = {
  ...key,
  chords: 'p 1 1 1 1 1 1 1 1 4 4 4 4 #7:dim 5:maj:7 5:maj:7 5:maj:7',
  changes: 'half',
  rhythm: 'quarters',
  sound: 'tuttiStrings',
  tracks: orchestra(THEME, {}, 1.35),
}

const rise: SceneSpec = {
  ...key,
  chords: 'p 1 4:dim 3 4:dim 3 #6:dim 6:maj:7',
  rhythm: 'sustain',
  sound: 'tuttiStrings',
  tracks: orchestra(RISE, {}, 1.2),
}

const tutti: SceneSpec = {
  ...key,
  chords: 'f 5:maj 5:maj 5:maj 5:maj p 5:maj:7 1 1 1 4 4 7:7 7:7',
  rhythm: 'sustain',
  sound: 'brass',
  tracks: orchestra(TUTTI, {}, 0.8),
}

const storm: SceneSpec = {
  ...key,
  chords: 'f 3 7 6 3 4 3 ff 4:maj:7 4:maj:7 4:maj:7 4:maj:7 f 7:7 3:min 7:7 3:min',
  rhythm: 'sustain',
  sound: 'brass',
  tracks: orchestra(STORM, { cello: 'spiccato' }, 0.45),
}

const second: SceneSpec = {
  ...key,
  chords: 'p 5:7 7:7 1 7 6 1:7 7:7 3',
  rhythm: 'sustain',
  sound: 'tuttiStrings',
  tracks: orchestra(SECOND, {}, 1.3),
}

export const symphony40 = () =>
  demoSong(
    'Symphony No. 40',
    180,
    [
      { name: 'Theme', scene: theme },
      { name: 'Rise', scene: rise },
      { name: 'Tutti', scene: tutti },
      { name: 'Storm', scene: storm },
      { name: 'Second theme', scene: second },
    ],
    {
      mix: { channels: { chords: { volume: 0.5, fx: [{ type: 'reverb', space: 'hall', level: 0.2 }] } } },
    },
  )
