# Impulse response: hall

Kajahdus, "Konsa" set: impulse responses of the Helsinki Conservatory of Music (Helsingin konservatorio), recorded with a
stereo condenser microphone at 44.1 kHz from a balloon popped with a needle, and released under CC0 1.0 (public domain
dedication) by the GitHub user lehtoroni.

- Source: https://github.com/lehtoroni/kajahdus (LICENSE: Creative Commons Zero v1.0 Universal)
- Take kept: `konsa/KONSA_HALL_2.wav`, the concert hall, a stereo pair whose channels are decorrelated and that decays by
  about 30 dB a second. The first hall take is nearly mono and the third has a skewed balance.
- Used by the reverb space "hall" of the mixer. The procedural hall stays as what plays while this file loads, and when it
  does not.

The file is cut at the onset of the balloon, the pop and its ringing are muted over the first 10 ms (the reverb is a send,
the direct sound is the dry signal), the DC and what is under 20 Hz are taken off, and the noise floor of the recording is
replaced by a smooth fade out, which leaves 1.5 s. The peak is set to 0.9, as the convolver normalizes the level, and
written as Vorbis (.ogg) and AAC (.m4a). `manifest.json` is what the app reads, its `gain` a trim that puts the wet level
where the procedural hall sat. `scripts/ir-samples.py` rebuilds the folder.
