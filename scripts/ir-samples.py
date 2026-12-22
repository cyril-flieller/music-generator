"""Builds public/samples/ir/hall from the CC0 kajahdus impulse responses of the Helsinki Conservatory of Music.

Needs numpy, scipy and soundfile (pip), git, and afconvert (macOS) for the m4a file:
  python3 scripts/ir-samples.py <work dir>
Clones github.com/lehtoroni/kajahdus without its blobs, takes the second concert hall take (KONSA_HALL_2: a stereo pair that
is decorrelated and decays by about 30 dB a second, where the first take is nearly mono and the third has a skewed
balance), cuts the balloon pop out of it, takes the DC and the rumble off, replaces the noise floor with a smooth fade,
scales the peak to 0.9, and writes ogg (Vorbis) and m4a (AAC).
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

REPO = "https://github.com/lehtoroni/kajahdus.git"
TAKE = "konsa/KONSA_HALL_2.wav"
OUT = Path(__file__).resolve().parent.parent / "public/samples/ir/hall"

# The direct sound of the balloon and its ringing, in seconds after the onset: the send is wet only, the direct sound is
# the dry signal. The impulse comes back in over the next few milliseconds, the reflections start about 20 ms in.
POP = 0.010
RAMP = 0.003
# The convolver normalizes the impulse by its power, so the file only has to stay clear of clipping.
PEAK = 0.9
# A trim on the level of the bank, from the wet level of a hall phrase on both impulses (see e2e/demo-levels.spec.ts).
GAIN = 0.6
# The tail goes to silence over the last FADE seconds, which start where it comes within MARGIN dB of the noise floor.
FADE = 0.35
MARGIN = 8.0


def fetch(work: Path) -> Path:
    path = work / "kajahdus"
    if not path.exists():
        subprocess.run(["git", "clone", "--filter=blob:none", "--no-checkout", "-q", REPO, str(path)], check=True)
    file = path / TAKE
    for _ in range(5):
        if file.exists() and file.stat().st_size > 0:
            return file
        subprocess.run(["git", "-C", str(path), "checkout", "HEAD", "--", TAKE, "LICENSE"])
    raise RuntimeError("could not fetch " + TAKE)


def envelope(x: np.ndarray, rate: int) -> np.ndarray:
    n = int(0.05 * rate)
    return np.sqrt(np.convolve(x**2, np.ones(n) / n, mode="same"))


def clean(data: np.ndarray, rate: int) -> np.ndarray:
    loud = np.abs(data).max(axis=1)
    onset = int(np.argmax(loud > 0.1 * loud.max()))
    data = data[onset:].copy()
    data -= data.mean(axis=0)
    data = sosfiltfilt(butter(2, 20, "highpass", fs=rate, output="sos"), data, axis=0)
    pop, ramp = int(POP * rate), int(RAMP * rate)
    data[:pop] = 0
    data[pop : pop + ramp] *= (np.sin(np.linspace(0, np.pi / 2, ramp)) ** 2)[:, None]
    floor = np.sqrt((data[-int(0.15 * rate) :] ** 2).mean(axis=0))
    ends = []
    for c in range(data.shape[1]):
        env = envelope(data[:, c], rate)
        near = np.nonzero(env[int(0.3 * rate) :] < floor[c] * 10 ** (MARGIN / 20))[0]
        ends.append(int(0.3 * rate) + int(near[0]) if len(near) else len(data) - int(FADE * rate))
    start = min(min(ends), len(data) - int(FADE * rate))
    length = min(start + int(FADE * rate), len(data))
    data = data[:length].copy()
    n = length - start
    data[start:] *= (np.cos(np.linspace(0, np.pi / 2, n)) ** 2)[:, None]
    return data * (PEAK / np.abs(data).max())


def main(work: Path) -> None:
    work.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    data, rate = sf.read(fetch(work), always_2d=True, dtype="float64")
    data = clean(data, rate)
    wav = work / "hall.wav"
    sf.write(wav, data, rate, subtype="PCM_16")
    sf.write(OUT / "hall.ogg", data, rate, format="OGG", subtype="VORBIS", compression_level=0.6)
    subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "96000", str(wav), str(OUT / "hall.m4a")], check=True)
    manifest = {"gain": GAIN, "layers": [{"from": 0.0, "to": 1.0, "samples": [{"root": 0, "file": "hall"}]}]}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"{len(data) / rate:.2f} s, peak {np.abs(data).max():.3f}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
