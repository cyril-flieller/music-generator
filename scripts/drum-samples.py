"""Builds public/samples/drums/{close,rock,vintage,brush} from two CC0 sfzinstruments libraries.

Needs numpy and soundfile (pip), git, and afconvert (macOS) for the m4a files:
  python3 scripts/drum-samples.py <work dir> [bank ...]
Clones sfzinstruments/virtuosity_drums and sfzinstruments/karoryfer.big-rusty-drums without their blobs, fetches the
files kept, trims and fades them, levels every voice, then writes ogg (Vorbis) and m4a (AAC). Every bank has three
velocity layers (soft below 0.5, mid below 0.85, hard) and up to three round robins per voice, filed under the General
MIDI note of the voice. The clap has no recording and stays synthesized.

The app has a reverb of its own on the drum channel, so the banks are built from the close microphones: the kick mic
for the kick, the snare mic for the snare, the rim, the toms and the hats, with a little overhead on the cymbals. The
rock bank adds a small share of the room mic, the vintage bank some of the lofi mic. The tails are cut short.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

REPOS = {
    "virtuosity_drums": "https://github.com/sfzinstruments/virtuosity_drums.git",
    "karoryfer.big-rusty-drums": "https://github.com/sfzinstruments/karoryfer.big-rusty-drums.git",
}
OUT = Path(__file__).resolve().parent.parent / "public/samples/drums"
LAYERS = [(0.0, 0.5), (0.5, 0.85), (0.85, 1.0)]

# voice: General MIDI note, seconds kept, seconds of fade out, peak of the mid layer (the usual hit), mono
VOICES = {
    "kick": (36, 0.4, 0.2, 0.6, True),
    "rim": (37, 0.25, 0.12, 0.25, True),
    "snare": (38, 0.5, 0.25, 0.55, True),
    "closedHat": (42, 0.2, 0.08, 0.3, True),
    "openHat": (46, 2.2, 0.6, 0.45, False),
    "tom": (47, 0.8, 0.4, 0.5, False),
    "crash": (49, 3.0, 0.8, 0.4, False),
    "ride": (51, 2.5, 0.7, 0.35, False),
}
# Where the soft and the hard layer sit against the mid one, in dB: the steps of the ghost, normal and accented hits of the
# drum grid (velocities 0.35, 0.7 and 1), about what the synthesized kits give.
STEPS = [-6.5, 0.0, 3.5]
ONSET = 10 ** (-48 / 20)
PRE = 0.002

# The Virtuosity microphones, with the weight of each, for every voice.
CLOSE = {
    "kick": [("kickmic", 1.0)],
    "snare": [("snaremic", 1.0), ("oh", 0.2)],
    "rim": [("snaremic", 1.0), ("oh", 0.2)],
    "closedHat": [("snaremic", 0.8), ("oh", 0.5)],
    "openHat": [("snaremic", 0.8), ("oh", 0.6)],
    "tom": [("snaremic", 1.0), ("kickmic", 0.4)],
    "ride": [("oh", 1.0), ("snaremic", 0.5)],
    "crash": [("oh", 1.0), ("snaremic", 0.4)],
}


def blend(base: dict, scale: float, extra: str, share: float) -> dict:
    return {v: [(m, w * scale) for m, w in mics] + [(extra, share)] for v, mics in base.items()}


MICS = {
    "close": CLOSE,
    "rock": blend(CLOSE, 1.0, "room", 0.3),
    "vintage": blend(CLOSE, 0.8, "lofi", 0.4),
}


def virtuosity(mics: dict) -> dict:
    """voice -> layers -> round robins -> [(file, weight)] under the repo."""

    def one(voice: str, folder: str, name: str, vl: int, rr: int | None = None):
        suffix = f"_vl{vl}" + (f"_rr{rr}" if rr else "")
        return [(f"Samples/{mic}/{folder}/{mic}_{name}{suffix}.flac", w) for mic, w in mics[voice]]

    def tiers(voice, vls, rrs, folder, name):
        return [[one(voice, folder, name, vl, rr) for rr in rrs] for vl in vls]

    snare = [
        [
            one("snare", "snare", "snare_center", n),
            one("snare", "snare", "snare_offcenter", n),
            one("snare", "snare", "snare_center", n + 1),
        ]
        for n in (17, 27, 35)
    ]
    tom = [[one("tom", "htom", "htom_center", n), one("tom", "htom", "htom_offcenter", n)] for n in (5, 9, 15)]
    rim = [
        [
            one("rim", "snare", "snare_crossstick", n),
            one("rim", "snareoff", "snareoff_crossstick", max(1, round(n * 10 / 16))),
        ]
        for n in (6, 9, 14)
    ]
    return {
        "kick": tiers("kick", [2, 3, 4], [1, 2, 3], "kick", "kick_snon"),
        "snare": snare,
        "rim": rim,
        "closedHat": tiers("closedHat", [1, 2, 3], [1, 2, 3], "hh", "hh_closed"),
        "openHat": tiers("openHat", [1, 2, 3], [1, 2, 3], "hh", "hh_open"),
        "tom": tom,
        "crash": tiers("crash", [1, 2, 3], [1, 2, 3], "crash", "crash_crash"),
        "ride": tiers("ride", [1, 2, 3], [1, 2, 3], "ride", "ride_ride"),
    }


def brush() -> dict:
    """The brushes of Big Rusty Drums, from the close microphones with a touch of overhead on the cymbals."""

    def tiers(folder, mics, stem, vls, rrs=(1, 2, 3)):
        return [
            [[(f"Samples/{folder}/{mic}/{stem}_vl{vl}_rr{rr}.flac", w) for mic, w in mics.items()] for rr in rrs]
            for vl in vls
        ]

    close = {"cl": 1.0}
    air = {"cl": 1.0, "oh": 0.25}
    return {
        "kick": tiers("kick_24_nodamp/kick", {"kick": 1.0}, "k_nodamp", [1, 3, 6]),
        "snare": tiers("snare_14/brush", {"top": 1.0, "oh": 0.1}, "sn_b", [4, 6, 8]),
        "rim": tiers("snare_14/sidestick", {"top": 1.0}, "sn_ss", [2, 3, 4]),
        "closedHat": tiers("hihat_14/cl_brush", {"cl": 1.0, "oh": 0.15}, "ht_cl_b", [3, 4, 5]),
        "openHat": tiers("hihat_14/open_brush", air, "ht_open_b", [1, 3, 4]),
        "tom": tiers("tom_14/brush", close, "t14_b", [3, 4, 5]),
        "crash": tiers("crash_17/brush", air, "cr_b", [1, 2, 4]),
        "ride": tiers("ride_22/brush", air, "rd_b", [2, 3, 4]),
    }


BANKS = {
    "close": ("virtuosity_drums", lambda: virtuosity(MICS["close"])),
    "rock": ("virtuosity_drums", lambda: virtuosity(MICS["rock"])),
    "vintage": ("virtuosity_drums", lambda: virtuosity(MICS["vintage"])),
    "brush": ("karoryfer.big-rusty-drums", brush),
}


def files_of(recipe: dict) -> set[str]:
    return {f for layers in recipe.values() for rrs in layers for parts in rrs for f, _ in parts}


def fetch(work: Path, repo: str, files: set[str]) -> None:
    path = work / repo
    if not path.exists():
        subprocess.run(["git", "clone", "--filter=blob:none", "--no-checkout", "-q", REPOS[repo], str(path)], check=True)
    for _ in range(5):
        missing = [f for f in sorted(files) if not (path / f).exists() or (path / f).stat().st_size == 0]
        if not missing:
            return
        subprocess.run(
            ["git", "-C", str(path), "checkout", "HEAD", "--pathspec-from-file=-"], input="\n".join(missing), text=True
        )
    raise RuntimeError(f"{repo}: could not fetch {len(missing)} files")


def load(path: Path) -> tuple[np.ndarray, int]:
    data, rate = sf.read(path, always_2d=True, dtype="float64")
    return data, rate


def mixed(work: Path, repo: str, parts: list) -> tuple[np.ndarray, int]:
    total, rate = None, 0
    for file, weight in parts:
        data, rate = load(work / repo / file)
        if total is None:
            total = data * weight
            continue
        n = max(len(total), len(data))
        channels = max(total.shape[1], data.shape[1])
        out = np.zeros((n, channels))
        out[: len(total)] += np.broadcast_to(total, (len(total), channels))
        out[: len(data)] += np.broadcast_to(data * weight, (len(data), channels))
        total = out
    return total, rate


def trim(data: np.ndarray, rate: int, seconds: float, fade: float, mono: bool) -> np.ndarray:
    if mono:
        data = data.mean(axis=1, keepdims=True)
    elif data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)
    loud = np.abs(data).max(axis=1)
    start = max(int(np.argmax(loud > ONSET)) - int(PRE * rate), 0)
    data = data[start : start + int(seconds * rate)].copy()
    n = min(int(fade * rate), len(data))
    data[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    return data


def rms(data: np.ndarray) -> float:
    return float(np.sqrt((data[: int(0.15 * 44100)] ** 2).mean()))


def encode(data: np.ndarray, rate: int, stem: Path, work: Path) -> None:
    wav = work / "tmp.wav"
    sf.write(wav, data, rate, subtype="PCM_16")
    sf.write(stem.with_suffix(".ogg"), data, rate, format="OGG", subtype="VORBIS", compression_level=0.5)
    bitrate = "40000" if data.shape[1] == 1 else "72000"
    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-b", bitrate, str(wav), str(stem.with_suffix(".m4a"))], check=True
    )


def build(work: Path, bank: str) -> None:
    repo, make = BANKS[bank]
    recipe = make()
    fetch(work, repo, files_of(recipe))
    folder = OUT / bank
    folder.mkdir(parents=True, exist_ok=True)
    layers = [{"from": low, "to": high, "samples": []} for low, high in LAYERS]
    for voice, tiers in recipe.items():
        root, seconds, fade, peak, mono = VOICES[voice]
        rate = 0
        cut = []
        for rrs in tiers:
            row = []
            for parts in rrs:
                data, rate = mixed(work, repo, parts)
                row.append(trim(data, rate, seconds, fade, mono))
            cut.append(row)
        for rrs in cut:
            onset = [rms(c) for c in rrs]
            for j in range(1, len(rrs)):
                rrs[j] = rrs[j] * (onset[0] / onset[j])
        mid = np.mean([rms(c) for c in cut[1]])
        for rrs, offset in zip(cut, STEPS):
            level = np.mean([rms(c) for c in rrs]) / mid
            for j in range(len(rrs)):
                rrs[j] = rrs[j] * (10 ** (offset / 20) / level)
        reference = np.mean([np.abs(c).max() for c in cut[1]])
        scale = peak / reference
        loudest = max(np.abs(c).max() for rrs in cut for c in rrs)
        scale = min(scale, 0.98 / loudest)
        for i, rrs in enumerate(cut):
            for j, data in enumerate(rrs):
                stem = f"{voice}-{i + 1}-{j + 1}"
                encode(data * scale, rate, folder / stem, work)
                layers[i]["samples"].append({"root": root, "file": stem})
    (folder / "manifest.json").write_text(json.dumps({"gain": 1, "layers": layers}, indent=1) + "\n")


def main(work: Path, only: list[str]) -> None:
    work.mkdir(parents=True, exist_ok=True)
    for bank in only or BANKS:
        build(work, bank)


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2:])
