import { demoSong, line, type FxEntry, type SceneSpec, type TrackSpec } from './build'

// Vivaldi, The Four Seasons (Op. 8). Two parts for each season, from the Mutopia editions, one score for each concerto:
// https://www.mutopiaproject.org/ftp/VivaldiA/O8/spring/ https://www.mutopiaproject.org/ftp/VivaldiA/O8/summer/
// https://www.mutopiaproject.org/ftp/VivaldiA/O8/autumn/ https://www.mutopiaproject.org/ftp/VivaldiA/O8/winter/
// Spring I bars 1 to 8 and the birds (bars 14 to 27), Summer III bars 1 to 16 and 17 to 32, Autumn I bars 1 to 8 and
// the drunkards (bars 31 to 38), Winter I bars 1 to 11 and the Largo of Winter II (bars 1 to 8).
// The solo violin, the other violins, the viola and the cello are the score's. The chords are read off the cello line,
// which is also the continuo, and a harpsichord plays them; where the cello is silent (the birds) they come from the
// other voices. Notes shorter than a 16th are dropped, the trills of the birds and the 32nd runs of the drunkard
// become held notes and every other note of a run. Each part takes the tempo of its movement, the Largo at 50 for 46.
// A scene holds 16 chords at most.
// The edition writes its dynamics as words, read here as Piano p, Pianissimo pp, Forte f and Più piano one marking
// softer, and marks no hairpin in these bars. Its staccato dots and dashes are written as notes of half the length
// followed by a rest. Its slurs are not kept, a slurred note is a plain note of its full length.
// The chords carry the words of the cello, which is the continuo, at the chord they fall in: from the solo violin and the
// second violin where the cello is silent (the birds). Summer, the storm and Winter I have none.

const SPRING = {
  lead: line(`
  E5:2 Ab5:2 Ab5:2 Ab5:2 F#5:1 E5:1 B5:6
  B5:1 A5:1 Ab5:2 Ab5:2 Ab5:2 F#5:1 E5:1 B5:6
  B5:1 A5:1 Ab5:2 A5:1 B5:1 A5:2 Ab5:2 F#5:2 Eb5:2 B4:2
  p E5:2 Ab5:2 Ab5:2 Ab5:2 F#5:1 E5:1 B5:6
  B5:1 A5:1 Ab5:2 Ab5:2 Ab5:2 F#5:1 E5:1 B5:6
  B5:1 A5:1 Ab5:2 A5:1 B5:1 A5:2 Ab5:2 F#5:4 r:2 f E5:2
  B5:2 A5:1 Ab5:1 A5:2 B5:2 C#6:2 B5:4
  E5:2 B5:2 A5:1 Ab5:1 A5:2 B5:2 C#6:2 B5:4
`),
  violinTwo: line(`
  B4:2 E5:2 E5:2 E5:2 E5:2 Ab5:6
  Ab5:1 F#5:1 E5:2 E5:2 E5:2 E5:2 Ab5:6
  Ab5:1 F#5:1 E5:2 F#5:1 Ab5:1 F#5:2 E5:2 Eb5:4 r:2 p B4:2
  E5:2 E5:2 E5:2 E5:2 Ab5:6
  Ab5:1 F#5:1 E5:2 E5:2 E5:2 E5:2 Ab5:6
  Ab5:1 F#5:1 E5:2 F#5:1 Ab5:1 F#5:2 E5:2 Eb5:4 r:2 f Ab5:2
  Ab5:2 F#5:1 E5:1 F#5:2 Ab5:2 A5:2 Ab5:4
  Ab5:2 Ab5:2 F#5:1 E5:1 F#5:2 Ab5:2 A5:2 Ab5:4
`),
  viola: line(`
  Ab4:2 B4:2 B4:2 B4:2 B4:2 E4:6
  Ab4:1 A4:1 B4:2 B4:2 B4:2 B4:2 E4:6
  Ab4:1 A4:1 B4:2 B4:2 C#5:2 C#5:2 F#4:4 r:2 p Ab4:2
  B4:2 B4:2 B4:2 B4:2 E4:6
  Ab4:1 A4:1 B4:2 B4:2 B4:2 B4:2 E4:6
  Ab4:1 A4:1 B4:2 B4:2 C#5:2 C#5:2 F#4:4 r:2 f Ab4:2
  E4:4 E4:4 A4:2 E4:4
  E4:2 E4:4 E4:4 A4:2 E4:4
`),
  cello: line(`
  E3:2 E3:4 E3:4 E3:4 E3:4
  E3:4 E3:4 E3:4 E3:4
  E3:2 E3:2 A2:2 Bb2:2 B2:4 r:2 p E3:2
  E3:4 E3:4 E3:4 E3:4
  E3:4 E3:4 E3:4 E3:4
  E3:2 E3:2 A2:2 Bb2:2 B2:4 r:2 f E3:2
  E3:4 E3:4 E3:4 E3:4
  E3:4 E3:4 E3:4 E3:2
`),
}

const SUMMER = {
  lead: line(`
  G4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  F4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  Eb4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  D4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:2 r:14 D5:1
  
  D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  C5:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  Bb4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  A4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:2 r:3 D5:1
  C5:1 Bb4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 C4:1 Bb3:1 A3:1
  G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  G3:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 A4:1 G4:1 F4:1 Eb4:1 D4:1
  C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1
  C4:1 Bb5:1 A5:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 A4:1 G4:1 F4:1
  Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1
  Eb4:1 D6:1 C6:1 Bb5:1 A5:1 G5:1 F#5:1 E5:1 D5:1 C5:1 Bb4:1 A4:1
`),
  violinTwo: line(`
  G4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  F4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  Eb4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  D4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:2 r:14 D5:1
  
  D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  C5:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  Bb4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  A4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:2 r:15 D5:1
  
  C5:1 Bb4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 C4:1 Bb3:1 A3:1
  G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  G3:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 A4:1 G4:1 F4:1 Eb4:1 D4:1
  C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1
  C4:1 Bb5:1 A5:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 A4:1 G4:1 F4:1
  Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1
`),
  viola: line(`
  G4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  F4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  Eb4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  D4:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:2 r:14 D5:1
  
  D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  C5:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  Bb4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1
  A4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:1 D4:2 r:14 G3:1
  
  G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1 G3:1
  C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1
  C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1 C4:1
  Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1
  Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1 Eb4:1
`),
  cello: line(`
  G3:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1
  F3:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1
  Eb3:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1
  D3:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:1 G2:2 r:14 D4:1
  
  D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1
  C4:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1
  Bb3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1
  A3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:1 D3:2 r:14 G2:2
  
  G2:2 G2:2 G2:2 G2:2 G2:2
  G2:2 G2:2 G2:2 G2:2 G2:2 G2:2
  C3:2 C3:2 C3:2 C3:2 C3:2 C3:2
  C3:2 C3:2 C3:2 C3:2 C3:2 C3:2
  Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2
  Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2
`),
}

const AUTUMN = {
  lead: line(`
  A5:2 A5:2 A5:2 Bb5:2 A5:4 A5:2 Bb5:2
  A5:2 A5:2 A5:2 A5:2 Bb5:4 A5:2 Bb5:2
  A5:2 G5:1 A5:1 Bb5:2 A5:2 G5:4 r:4 p A4:2
  A4:2 A4:2 Bb4:2 A4:4 A4:2 Bb4:2
  A4:2 A4:2 A4:2 Bb4:2 A4:4 A4:2 Bb4:2
  A4:2 G4:1 A4:1 Bb4:2 A4:2 G4:4 r:4 f A5:2
  A5:2 A5:2 C6:2 D5:4 D5:2 D5:2
  G5:2 G5:2 G5:2 Bb5:2 C5:4 C5:2 F5:2
`),
  violinTwo: line(`
  F5:2 F5:2 F5:2 G5:2 F5:4 F5:2 G5:2
  F5:2 F5:2 F5:2 F5:2 G5:4 F5:2 G5:2
  F5:2 E5:1 F5:1 G5:2 F5:2 E5:4 r:4 p F4:2
  F4:2 F4:2 G4:2 F4:4 F4:2 G4:2
  F4:2 F4:2 F4:2 G4:2 F4:4 F4:2 G4:2
  F4:2 E4:1 F4:1 G4:2 F4:2 E4:4 r:4 f F5:2
  F5:2 F5:2 A5:2 Bb4:4 Bb4:2 Bb4:2
  E5:2 E5:2 E5:2 G5:2 A4:4 A4:2 C5:2
`),
  viola: line(`
  A4:2 A4:2 A4:2 E4:2 A4:4 A4:2 E4:2
  A4:2 A4:2 A4:2 E4:2 A4:4 A4:2 E4:2
  A4:2 A4:2 D4:2 D4:2 E4:4 r:4 p A3:2
  A3:2 A3:2 E3:2 A3:4 A3:2 E3:2
  A3:2 A3:2 A3:2 E3:2 A3:4 A3:2 E3:2
  A3:2 A3:2 D4:2 D4:2 E4:4 r:4 f C5:2
  C5:2 C5:2 C5:2 Bb4:4 Bb4:2 Bb4:2
  Bb4:2 Bb4:2 Bb4:2 Bb4:2 A4:4 A4:2 A4:2
`),
  cello: line(`
  F3:2 F3:2 F3:2 C3:2 F3:4 F3:2 C3:2
  F3:2 F3:2 F3:2 C3:2 F3:4 F3:2 C3:2
  F3:2 F3:2 Bb2:2 B2:2 C3:4 r:4 p F3:2
  F3:2 F3:2 C3:2 F3:4 F3:2 C3:2
  F3:2 F3:2 F3:2 C3:2 F3:4 F3:2 C3:2
  F3:2 F3:2 Bb2:2 B2:2 C3:4 r:4 f F3:2
  A3:2 A3:2 F3:2 G3:4 G3:2 G3:2
  G3:2 C4:2 C4:2 C3:2 F3:4 F3:2 F3:2
`),
}

const WINTER = {
  lead: line(`
  r:48 Bb5:1 r:1
  
  
  Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1
  Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1 Bb5:1 r:1
  Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1 Ab5:1 r:1
  C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1
  Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1
  D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1
  Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1 Eb5:1 r:1
  D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1 D5:1 r:1
`),
  violinTwo: line(`
  r:32 C#5:1 r:1
  
  C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1
  C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1
  C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1 C#5:1 r:1
  C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1
  Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1 Bb4:1 r:1
  C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1
  B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1
  C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1
  C5:1 r:1 C5:1 r:1 C5:1 r:1 C5:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1 B4:1 r:1
`),
  viola: line(`
  r:16 G4:1 r:1
  G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1
  G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1
  G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1
  G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1
  Ab4:1 r:1 Ab4:1 r:1 Ab4:1 r:1 Ab4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1
  F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1 F4:1 r:1
  A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1
  B4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 B4:1 r:1 B4:1 r:1
  A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1 A4:1 r:1
  G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1 G4:1 r:1
`),
  cello: line(`
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  E3:1 r:1 E3:1 r:1 E3:1 r:1 E3:1 r:1 E3:1 r:1 E3:1 r:1 E3:1 r:1 E3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1 F3:1 r:1
  F#3:1 r:1 F#3:1 r:1 F#3:1 r:1 F#3:1 r:1 F#3:1 r:1 F#3:1 r:1 F#3:1 r:1 F#3:1 r:1
  G3:1 r:1 G3:1 r:1 G3:1 r:1 G3:1 r:1 G2:1 r:1 G2:1 r:1 G2:1 r:1 G2:1 r:1
`),
}

const BIRDS = {
  lead: line(`
  r:2 p B5:4 B5:4 B5:4 B5:4
  B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1
  B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1
  C#6:1 Eb6:1 E6:1 Eb6:1 C#6:1 B5:1 A5:1 Ab5:1 F#5:1 E5:1 r:30 E6:1 r:1
  
  E6:1 r:1 E6:1 r:1 E6:1 r:1
  E6:1 r:1 E5:6 E6:1 r:1 E6:1 r:1 E6:1 r:1 E6:1 r:1
  E6:1 r:1 E5:4 r:4 B5:5 E6:1
  B5:1 C#6:1 B5:5 E6:1 B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:1 E6:1
  B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:2 E5:2 Ab5:4
  r:4 Ab5:4 r:4 Ab5:4
  r:4 Ab5:4 E6:2 r:2 E6:2 r:2
  E6:8 E6:2 r:2 E6:2 r:2
  E6:8
`),
  violinOne: line(`
  r:26 p B5:2 r:2
  B5:2 r:2
  B5:2 r:2 B5:2 r:2 B5:2 r:2 B5:2 r:2
  B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1
  B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1 B5:1 r:1
  C#6:1 Eb6:1 E6:1 Eb6:1 C#6:1 B5:1 A5:1 Ab5:1 F#5:1 E5:1 r:6 E6:2
  E6:1 r:1 E6:1 r:1 E6:1 r:1 E6:1 r:1 E5:6
  E6:2 E6:1 r:1 E6:1 r:1 E6:1 r:1 E6:1 r:1 E5:4 Ab5:4
  r:4 Ab5:4 r:4 Ab5:4
  r:4 Ab5:4 B5:5 E6:1
  B5:1 C#6:1 B5:5 E6:1 B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:1 E6:1
  B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:1 E6:1 B5:1 C#6:1 B5:2 E5:2 r:4 E6:2 r:2
  E6:2 r:2 E6:8
  E6:2 r:2 E6:2 r:2 E6:4
`),
  violinTwo: line(`
  r:3 p A5:1 Ab5:1 A5:1 Ab5:4 r:1 A5:1 Ab5:1 A5:1 Ab5:4
  r:2 B5:1 Ab5:1 E5:4 r:2 B5:1 Ab5:1 E5:4
  r:1 A5:1 Ab5:1 A5:1 Ab5:4 r:1 A5:1 Ab5:1 A5:1 Ab5:4
  r:10 B5:1 Ab5:1 E5:4
  r:2 B5:1 Ab5:1 E5:4 r:2 B5:1 Ab5:1 E5:4
  r:8 Ab5:3 A5:1 Ab5:3
  A5:1 Ab5:3 A5:1 Ab5:3 A5:1 Ab5:1 A5:1 Ab5:1 A5:1 Ab5:1 A5:1
  Ab5:1 A5:1 Ab5:12 r:4 Ab5:4
  r:4 Ab5:4 r:4 Ab5:4
  r:4 Ab5:4 r:4 Ab5:4
  r:4 Ab5:4 r:4 Ab5:4
  r:4 E5:5 B5:1
  E5:1 F#5:1 E5:5 B5:1 E5:1 F#5:1 E5:1 B5:1 E5:1 F#5:1 E5:1 B5:1
  E5:1 F#5:1 E5:1 B5:1 E5:1 F#5:1 E5:1 B5:1 E5:1 F#5:1 E5:4
`),
}

const STORM = {
  lead: line(`
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  G4:1 D6:1 C6:1 Bb5:1 A5:1 G5:1 F#5:1 E5:1 D5:1 C5:1 Bb4:1 A4:1
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  D5:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1
  D4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:1 G5:1 A5:2 r:3 A4:1
  Bb4:1 C5:1 D5:1 E5:1 F#5:1 G5:1 A5:2 r:3 Bb4:1
  C5:1 D5:1 Eb5:1 F#5:1 G5:1 A5:1 Bb5:2 r:3 D5:1
  E5:1 F#5:1 G5:1 A5:1 Bb5:1 C6:1 D6:2 r:3 D5:1
  E5:1 F#5:1 G5:1 A5:1 Bb5:1 C6:1 D6:2 r:3 A4:1
  Bb4:1 C5:1 D5:1 E5:1 F#5:1 G5:1 A5:2 r:3 Bb4:1
  C5:1 D5:1 Eb5:1 F#5:1 G5:1 A5:1 Bb5:2 r:3 D5:1
  E5:1 F#5:1 G5:1 A5:1 Bb5:1 C6:1 D6:2 r:2 Bb5:1
  G5:1 D5:1 Bb4:1 Bb5:1 G5:1 D5:1 Bb4:1 Bb5:1 G5:1 D5:1 Bb4:1
  D5:1 Bb4:1 G4:1 D4:1 D5:1 Bb4:1 G4:1 D4:1 D5:1 Bb4:1 G4:1 D4:1
  G4:1 D4:1 Bb3:1 G3:1 G4:1 D4:1 Bb3:1 G3:1 G4:1 D4:1 Bb3:1 G3:1
  G4:1 B4:1 G4:1 B4:1 G4:1 B4:1 G4:1 B4:1 G4:1 B4:1 G4:1 B4:1
`),
  violinTwo: line(`
  Eb4:1 D6:1 C6:1 Bb5:1 A5:1 G5:1 F#5:1 E5:1 D5:1 C5:1 Bb4:1 A4:1
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  G4:1 D6:1 C6:1 Bb5:1 A5:1 G5:1 F#5:1 E5:1 D5:1 C5:1 Bb4:1 A4:1
  G4:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1
  D4:1 F#4:1 G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:3 F#4:1
  G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:3 G4:1
  A4:1 Bb4:1 C5:1 D5:1 Eb5:1 F#5:1 G5:2 r:3 F#4:1
  G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:3 F#4:1
  G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:3 F#4:1
  G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:3 G4:1
  A4:1 Bb4:1 C5:1 D5:1 Eb5:1 F#5:1 G5:2 r:3 F#4:1
  G4:1 A4:1 Bb4:1 C5:1 D5:1 E5:1 F#5:2 r:2 Bb4:1
  D5:1 G5:1 Bb5:1 Bb4:1 D5:1 G5:1 Bb5:1 Bb4:1 D5:1 G5:1 Bb5:1
  D4:1 G4:1 Bb4:1 D5:1 D4:1 G4:1 Bb4:1 D5:1 D4:1 G4:1 Bb4:1 D5:1
  G3:1 Bb3:1 D4:1 G4:1 G3:1 Bb3:1 D4:1 G4:1 G3:1 Bb3:1 D4:1 G4:1
  D4:1 G4:1 D4:1 G4:1 D4:1 G4:1 D4:1 G4:1 D4:1 G4:1 D4:1 G4:1
`),
  viola: line(`
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1 G4:1
  G4:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1 D5:1 G4:1 G4:1 G4:1
  F#4:4 r:5 D5:1 A4:1 F#4:1
  D4:4 r:5 D5:1 A4:1 F#4:1
  G4:4 r:5 D5:1 Bb4:1 G4:1
  F#4:4 r:5 D5:1 A4:1 F#4:1
  D4:4 r:5 D5:1 A4:1 F#4:1
  D4:4 r:5 D5:1 A4:1 F#4:1
  G4:4 r:5 D5:1 Bb4:1 G4:1
  F#4:4 r:5 D5:1 A4:1 F#4:1
  D4:2 D4:2 D4:2 D4:2 D4:2 D4:2
  D4:2 D4:2 D4:2 D4:2 D4:2 D4:2
  D4:2 D4:2 D4:2 D4:2 D4:2 D4:2
  B3:1 D4:1 B3:1 D4:1 B3:1 D4:1 B3:1 D4:1 B3:1 D4:1 B3:1 D4:1
`),
  cello: line(`
  G3:2 G3:2 G3:2 G3:2 G3:2 G3:2
  G3:2 G3:2 G3:2 G3:2 G3:2 G3:2
  G3:2 G3:2 G3:2 G3:2 G3:2 G3:2
  G3:1 G3:1 G3:1 G3:1 D4:1 G3:1 G3:1 G3:1 D4:1 G3:1 G3:1 G3:1
  D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1
  D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1
  D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1
  D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1
  D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1 D3:1 D4:1
  D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1 D3:1 C4:1
  D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1 D3:1 Bb3:1
  D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1 D3:1 A3:1
  G2:2 G2:2 G2:2 G2:2 G2:2 G2:2
  G2:2 G2:2 G2:2 G2:2 G2:2 G2:2
  G2:2 G2:2 G2:2 G2:2 G2:2 G2:2
  G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1
`),
}

const DRUNKARD = {
  lead: line(`
  p A4:2 A4:2 A4:2 Bb4:2 A4:2 G4:1 A4:1 Bb4:2 G4:2
  A4:4 r:4 F6:1 C6:1 A5:1 F5:1 F6:1 C6:1 A5:1 F5:1
  F6:1 C6:1 A5:1 F5:1 F6:1 C6:1 A5:1 F5:1 A5:1 F5:1 F5:1 C5:1 C5:1 A4:1 A4:1 F4:1
  F4:1 C4:1 C4:1 A3:1 A3:1 C4:1 C4:1 F4:1 F4:1 A4:1 A4:1 C5:1 C5:1 F5:1 F5:1 A5:1
  A5:1 F5:1 F5:1 C5:1 C5:1 A4:1 A4:1 F4:1 F4:1 C4:1 C4:1 A3:1 C4:2 r:2 F6:1
  E6:1 C6:1 A5:1 F5:2 F4:2 E6:1 D6:1 Bb5:1 G5:1 E5:2 E4:2
  D6:1 C6:1 A5:1 F5:1 D5:2 D4:2 C6:1 Bb5:1 G5:1 E5:1 C5:2 C4:2
  Bb5:1 A5:1 F5:1 D5:1 Bb4:2 Bb3:2 A5:1 G5:1 E5:1 C5:1 A4:2 A3:2
`),
  violinOne: line(`
  p A4:2 A4:2 A4:2 Bb4:2 A4:2 G4:1 A4:1 Bb4:2 G4:2
  A4:4
`),
  violinTwo: line(`
  p F4:2 F4:2 F4:2 G4:2 F4:2 E4:1 F4:1 G4:2 E4:2
  F4:4
`),
  viola: line(`
  p A3:2 A3:2 A3:2 E3:2 A3:2 A3:2 D3:2 C3:2
  C3:4
`),
  cello: line(`
  p F3:2 F3:2 F3:2 C3:2 F3:2 F3:2 Bb2:2 C3:2
  F2:4 r:4 f F3:4 r:1 F4:1 C4:1 A3:1
  F3:4 r:1 F4:1 C4:1 A3:1 F3:4 r:1 F3:1 A3:1 C4:1
  F4:4 r:1 F3:1 C3:1 A2:1 F2:4 r:1 F3:1 A3:1 C4:1
  F4:4 r:1 F3:1 A3:1 C4:1 F4:4 r:1 F3:1 C3:1 A2:1
  F2:1 A3:1 Bb3:1 C4:1 D4:2 D3:2 G3:2 A3:1 Bb3:1 C4:2 C3:2
  F3:2 G3:1 A3:1 Bb3:2 Bb2:2 E3:2 F3:1 G3:1 A3:2 A2:2
  D3:2 E3:1 F3:1 G3:2 G2:2 C3:2 D3:1 E3:1 F3:2 F2:2
`),
}

const LARGO = {
  lead: line(`
  Eb5:2 Bb5:1 Ab5:1 G5:2 F5:1 Eb5:1 F5:2 Bb4:2 r:2 Bb4:2
  Ab5:1 G5:1 F5:1 Eb5:1 D5:2 Ab5:2 Ab5:2 G5:2 r:2 G5:2
  F5:2 G5:1 Ab5:1 Bb5:2 C6:1 D6:1 Eb5:2 F5:1 G5:1 Ab5:2 Bb5:1 C6:1
  D5:2 Eb5:1 F5:1 G5:2 Ab5:1 Bb5:1 C5:2 D5:1 Eb5:1 F5:2 G5:1 Eb5:1
  D5:5 Bb4:1 A4:1 Bb4:1 F5:5 Bb4:1 A4:1 Bb4:1
  G5:5 Bb4:1 A4:1 Bb4:1 A5:5 F5:1 Eb5:1 F5:1
  Bb5:2 Bb4:2 r:2 Bb5:2 Bb5:1 Ab5:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1
  C5:6 Bb4:2 Bb4:4
`),
  violinOne: line(`
  f Eb5:1 G5:1 Bb5:1 G5:1 Eb5:1 G5:1 Bb5:1 G5:1 D5:1 F5:1 Bb5:1 F5:1 D5:1 F5:1 Bb5:1 F5:1
  D5:1 F5:1 Ab5:1 F5:1 D5:1 F5:1 Ab5:1 F5:1 Eb5:1 G5:1 Bb5:1 G5:1 Eb5:1 G5:1 Bb5:1 G5:1
  F5:1 D5:1 Bb5:1 Ab5:1 G5:1 F5:1 Eb5:1 D5:1 G5:1 C5:1 Ab5:1 G5:1 F5:1 Eb5:1 D5:1 C5:1
  F5:1 Bb4:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 Eb5:1 Ab4:1 F5:1 Eb5:1 D5:1 C5:1 Bb4:1 A4:1
  D5:1 F5:1 Bb5:1 F5:1 D5:1 F5:1 Bb5:1 F5:1 D5:1 F5:1 Bb5:1 F5:1 D5:1 F5:1 Bb5:1 F5:1
  Eb5:1 G5:1 Bb5:1 G5:1 Eb5:1 G5:1 Bb5:1 G5:1 F5:1 A5:1 C6:1 A5:1 F5:1 A5:1 C6:1 A5:1
  D5:1 F5:1 Bb5:1 F5:1 D5:1 F5:1 Bb5:1 F5:1 C5:1 F5:1 Bb5:1 F5:1 C5:1 F5:1 Bb5:1 F5:1
  C5:1 F5:1 A5:1 F5:1 C5:1 F5:1 A5:1 C5:1 Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1
`),
  violinTwo: line(`
  f Bb4:1 Eb5:1 G5:1 Eb5:1 Bb4:1 Eb5:1 G5:1 Bb4:1 Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1
  Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1 Bb4:1 Eb5:1 G5:1 Eb5:1 Bb4:1 Eb5:1 G5:1 Bb4:1
  D5:1 Ab5:1 G5:1 F5:1 Bb5:1 Ab5:1 G5:1 F5:1 Eb5:1 G5:1 F5:1 Eb5:1 Ab5:1 G5:1 F5:1 Eb5:1
  D5:1 F5:1 Eb5:1 D5:1 G5:1 F5:1 Eb5:1 D5:1 C5:1 Eb5:1 D5:1 C5:1 F5:1 Eb5:1 D5:1 C5:1
  Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 D5:1
  Bb4:1 Eb5:1 G5:1 Eb5:1 Bb4:1 Eb5:1 G5:1 Eb5:1 C5:1 F5:1 A5:1 F5:1 C5:1 F5:1 A5:1 C5:1
  Bb4:1 D5:1 F5:1 D5:1 Bb4:1 D5:1 F5:1 Bb4:1 Bb4:1 C5:1 F5:1 C5:1 Bb4:1 C5:1 F5:1 C5:1
  A4:1 C5:1 F5:1 C5:1 A4:1 C5:1 F5:1 A4:1 F4:1 Bb4:1 D5:1 Bb4:1 F4:1 Bb4:1 D5:1 Bb4:1
`),
  viola: line(`
  pp Bb4:44
  
  Ab4:8
  G4:8 F4:4
  F4:12 Bb4:4
  Bb4:8 C5:6 A4:2
  F4:32
  
`),
  cello: line(`
  p Eb3:2 Eb3:2 Eb3:2 Eb3:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2
  Bb2:2 Bb2:2 Bb2:2 Bb2:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2
  D3:2 D3:2 D3:2 D3:2 C3:2 C3:2 C3:2 C3:2
  Bb2:2 Bb2:2 Bb2:2 Bb2:2 Ab2:2 Ab2:2 A2:2 A2:2
  Bb2:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2
  Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2 Eb3:2
  Bb2:2 Bb2:2 Bb2:2 Bb2:2 F2:2 F2:2 F2:2 F2:2
  F2:2 F2:2 F2:2 F2:2 Bb2:2 Bb2:2 Bb2:2 Bb2:2
`),
}

interface Voices {
  lead: string
  second: string
  viola: string
  cello: string
}

type Lines = Partial<Record<'lead' | 'violinOne' | 'violinTwo' | 'viola' | 'cello', ReturnType<typeof line>>>

const orchestra = (notes: Lines, sounds: Voices, space = 0.22, gain = 1): TrackSpec[] => {
  const fx: FxEntry[] = [{ type: 'reverb', space: 'hall', level: space }]
  return [
    { name: 'Solo violin', sound: sounds.lead, notes: notes.lead, channel: { volume: 0.9 * gain, pan: -0.1, fx } },
    { name: 'Violin I', sound: sounds.second, notes: notes.violinOne, channel: { volume: 0.6 * gain, pan: -0.45, fx } },
    { name: 'Violin II', sound: sounds.second, notes: notes.violinTwo, channel: { volume: 0.6 * gain, pan: -0.3, fx } },
    { name: 'Viola', sound: sounds.viola, notes: notes.viola, channel: { volume: 0.55 * gain, pan: 0.3, fx } },
    { name: 'Cello', sound: sounds.cello, notes: notes.cello, channel: { volume: 0.75 * gain, pan: 0.5, fx } },
  ].flatMap(({ notes: lines, ...track }) => (lines ? [{ ...track, notes: lines }] : []))
}

const singing = { lead: 'violin', second: 'tuttiStrings', viola: 'tuttiStrings', cello: 'cello' }
const driving = { lead: 'detache', second: 'spiccato', viola: 'spiccato', cello: 'spiccato' }

const spring: SceneSpec = {
  key: 'E',
  mode: 'major-0',
  chords: '1 1 1 1 1 5 p 1 1 1 1 1 5 f 1 1 1 1',
  changes: 'half',
  rhythm: 'quarters',
  sound: 'harpsichord',
  tracks: orchestra(SPRING, singing),
}

// D is a dominant seventh in G minor, borrowed from the harmonic scale.
const summer: SceneSpec = {
  key: 'G',
  mode: 'major-5',
  meter: '3/4',
  chords: '1 1 1 1 1 5:maj:7 5:maj:7 5:maj:7 5:maj:7 5:maj:7 1 1 4 4 6 6',
  rhythm: 'waltz34',
  sound: 'harpsichord',
  tracks: orchestra(SUMMER, driving, 0.22, 0.64),
}

const autumn: SceneSpec = {
  key: 'F',
  mode: 'major-0',
  chords: '1 1 1 1 1 5 p 1 1 1 1 1 5 f 1 2 5:7 1',
  changes: 'half',
  rhythm: 'quarters',
  sound: 'harpsichord',
  tracks: orchestra(AUTUMN, singing, 0.22, 0.85),
}

// The cold chords over the F pedal: G diminished, E diminished, F7, G7, F# diminished and G major.
const winter: SceneSpec = {
  key: 'F',
  mode: 'major-5',
  chords: '1 1 1 2 #7:dim 1 4 1:maj:7 2:maj:7 b2:dim 2:maj',
  rhythm: 'quarters',
  sound: 'harpsichord',
  tracks: orchestra(WINTER, driving),
}

const birds: SceneSpec = {
  key: 'E',
  mode: 'major-0',
  chords: 'p 1 1 1 1 1 6 6 1 6:7 6:7 6:7 6:7 1 1',
  rhythm: 'sustain',
  sound: 'harpsichord',
  tracks: orchestra(BIRDS, singing, 0.22, 1.6),
}

const summerStorm: SceneSpec = {
  key: 'G',
  mode: 'major-5',
  meter: '3/4',
  chords: '1 1 1 1 5:maj:7 5:maj:7 1 5:maj:7 5:maj:7 5:maj:7 1 5:maj:7 1 1 1 1',
  rhythm: 'waltz34',
  sound: 'harpsichord',
  tracks: orchestra(STORM, driving, 0.15, 0.57),
}

const drunkard: SceneSpec = {
  key: 'F',
  mode: 'major-0',
  chords: 'p 1 1 1 f 1 1 1 1 1 1 6:7 5:7 4 3:7 2:7 1',
  changes: 'half',
  rhythm: 'quarters',
  sound: 'harpsichord',
  tracks: orchestra(DRUNKARD, singing),
}

// The rain: the violins play their broken chords as pizzicati, the cello and the harpsichord underneath.
const largo: SceneSpec = {
  key: 'Eb',
  mode: 'major-0',
  chords: 'p 1 5 5:7 1 3:7 6:7 5:7 2:7 5 5 1 2:maj:7 5 2 2:maj 5',
  changes: 'half',
  rhythm: 'sustain',
  sound: 'harpsichord',
  tracks: orchestra(LARGO, { lead: 'violin', second: 'spiccato', viola: 'tuttiStrings', cello: 'cello' }, 0.36, 0.85),
}

export const fourSeasons = () =>
  demoSong(
    'The Four Seasons',
    128,
    [
      { name: 'Spring', scene: spring, bpm: 115 },
      { name: 'Spring, birds', scene: birds, bpm: 115 },
      { name: 'Summer', scene: summer, bpm: 150 },
      { name: 'Summer, storm', scene: summerStorm, bpm: 150 },
      { name: 'Autumn', scene: autumn, bpm: 120 },
      { name: 'Autumn, the drunkards', scene: drunkard, bpm: 120 },
      { name: 'Winter', scene: winter, bpm: 140 },
      { name: 'Winter, largo', scene: largo, bpm: 50 },
    ],
    {
      mix: { channels: { chords: { volume: 0.65, fx: [{ type: 'reverb', space: 'hall', level: 0.2 }] } } },
    },
  )
