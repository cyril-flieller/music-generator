# Drum samples: brushes

Big Rusty Drums: a vintage kit sampled by Karoryfer Samplelabs, released under CC0 1.0 (public domain dedication).

- Source: https://github.com/sfzinstruments/karoryfer.big-rusty-drums (LICENSE: Creative Commons Zero v1.0 Universal)
- Articulations kept: brush hits of the snare, closed and open hi-hat, 14 inch tom, ride and crash, the side-stick, and the
  undamped kick. The close (or top) microphone carries every voice, with a touch of overhead on the hats and cymbals.
- Used by the drum kit: jazz brushes

This folder holds a reduced set in three velocity layers (soft below 0.5, mid below 0.85, hard above) and three round
robins of each voice, trimmed at the onset and faded out short (the app puts its own reverb on the drums), levelled so
the mid layer of a voice sits where the synthesized voice sits, and written as Vorbis (.ogg) and AAC (.m4a). `manifest.json` is what the app reads, filing every
voice under its General MIDI note. The clap has no recording and stays synthesized. `scripts/drum-samples.py` rebuilds
the folder.
