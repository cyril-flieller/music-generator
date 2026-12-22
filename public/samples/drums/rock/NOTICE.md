# Drum samples: close microphones with room

Virtuosity Drums: a jazz kit played with sticks by Austin McMahon on the house kit of Virtuosity Musical Instruments
(Boston), recorded by Versilian Studios and released under CC0 1.0 (public domain dedication).

- Source: https://github.com/sfzinstruments/virtuosity_drums (LICENSE: Creative Commons Zero v1.0 Universal)
- Microphones: the kick mic for the kick, the snare mic for the snare, the rim, the toms and the hats, the overheads for a little air and for the cymbals, no room, and a small share of the room mic (0.3) on every voice
- Used by the drum kits: big rock (velocity pushed towards the harder layers at playback)

This folder holds a reduced set: kick, snare (center, off-center), cross-stick, closed hi-hat, open hi-hat, high tom,
ride and crash, in three velocity layers (soft below 0.5, mid below 0.85, hard above) and two or three round robins
each. The app puts its own reverb on the drums, so the tails are short: every hit is trimmed at its onset and faded out
(the kick over 0.4 s, the snare 0.5 s, the open hi-hat 2.2 s, the ride 2.5 s, the crash 3 s), then levelled so the mid
layer of a voice sits where the synthesized voice sits, and written as Vorbis (.ogg) and AAC (.m4a). The kick, snare,
rim and closed hi-hat are mono, the other voices stereo. The clap has no recording and stays synthesized.
`manifest.json` is what the app reads, filing every voice under its General MIDI note. `scripts/drum-samples.py`
rebuilds the folder.
