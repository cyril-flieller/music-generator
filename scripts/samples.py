"""Builds the sample banks under public/samples from public domain and CC0 libraries.

Needs git, numpy and soundfile (pip), and afconvert (macOS) for the m4a files:
  python3 scripts/samples.py <bank> [<bank> ...] --work <dir> [--channels 1|2] [--out <dir>]
  python3 scripts/samples.py all --work <dir>

The piano comes from the SFZ region lists of the Splendid Grand Piano (flac files), the orchestra from VSCO 2 CE and VCSL, the
basses, the electric pianos and the folk instruments from the SFZ files of FreePats, Smolken, jRhodes3d and Greg Sullivan.

--channels 1 mixes every sample down to mono (half the size, half the decoded memory), 2 keeps the stereo of the source.
The file lists come from a blobless clone of each library, the audio from raw.githubusercontent.com. For every bank the
script takes, in every register it names, the recording nearest to each minor third, trims it, fades it out and writes
ogg (Vorbis) and m4a (AAC) next to a manifest.json that the app reads (src/audio/samples.ts) and a NOTICE.md.
"""

import argparse
import json
import posixpath
import re
import subprocess
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent / "public/samples"
NOTE = r"(?P<note>[A-G]#?\d)"
NOTE_LOWER = r"(?P<note>[a-g]b?\d)"
STEP = 3

VSCO = ("VSCO-2-CE", "https://github.com/sgossner/VSCO-2-CE", "master")
VCSL = ("VCSL", "https://github.com/sgossner/VCSL", "master")
SMOLKEN = ("dsmolken.double-bass", "https://github.com/sfzinstruments/dsmolken.double-bass", "master")
BASS_YR = ("electric-bass-YR", "https://github.com/freepats/electric-bass-YR", "main")
ACCORDION = ("button-accordion-HN", "https://github.com/freepats/button-accordion-HN", "main")
BAGPIPE = ("bagpipe", "https://github.com/freepats/bagpipe", "main")
OCARINA = ("ocarina1", "https://github.com/freepats/ocarina1", "main")
# The nylon guitar is only published as an archive: the branch "archive" makes `listing` and `fetch` unpack it.
GUITAR = (
    "spanish-classical-guitar",
    "https://freepats.zenvoid.org/Guitar/SpanishClassicalGuitar/SpanishClassicalGuitar-SFZ+FLAC-20190618.7z",
    "archive",
)
JRHODES = ("jlearman.jRhodes3d", "https://github.com/sfzinstruments/jlearman.jRhodes3d", "master")
SULLIVAN = ("GregSullivan.E-Pianos", "https://github.com/sfzinstruments/GregSullivan.E-Pianos", "master")

# For each library: how the NOTICE names it, the file that holds its licence in the source, and a text that file has to
# contain: the script stops when the licence is not the one the app credits.
LICENSES = {
    "VSCO-2-CE": ("Versilian Studios Community Edition (VSCO 2 CE), CC0 1.0 Universal", "LICENSE", "CC0 1.0 Universal"),
    "VCSL": ("Versilian Community Sample Library (VCSL), CC0 1.0 Universal", "LICENSE", "CC0 1.0 Universal"),
    "dsmolken.double-bass": ("Rubner double bass by D. Smolken, CC0 1.0 Universal", "LICENSE", "CC0 1.0 Universal"),
    "electric-bass-YR": ("Clean Electric Bass YR by Andrea Biasior (FreePats), CC0 1.0 Universal", "LICENSE.txt", "CC0 1.0 Universal"),
    "button-accordion-HN": ("Button Accordion HN (FreePats), CC0 1.0 Universal", "LICENSE.txt", "CC0 1.0 Universal"),
    "bagpipe": ("Bagpipe by Gilles Sadowski (FreePats), CC0 1.0 Universal", "LICENSE.txt", "CC0 1.0 Universal"),
    "ocarina1": ("Ocarina (FreePats), CC0 1.0 Universal", "LICENSE.txt", "CC0 1.0 Universal"),
    "spanish-classical-guitar": ("Spanish classical guitar (FreePats), CC0 1.0 Universal", "cc0.txt", "CC0 1.0 Universal"),
    "jlearman.jRhodes3d": (
        "jRhodes3d by Jeff Learman, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0)",
        "LICENSE",
        "CC BY 4.0",
    ),
    "GregSullivan.E-Pianos": (
        "Wurlitzer EP200 by Greg Sullivan, mapped by kinwie, CC BY 3.0 (http://creativecommons.org/licenses/by/3.0/)",
        "LICENSE",
        "Attribution 3.0 Unported",
    ),
}

# A velocity layer is a range of velocities and, per source, the tokens of the file names that stand for it, in order of
# preference. A root that lacks a layer borrows the file of the nearest layer that has it.
SOFT, LOUD = (0.0, 0.6), (0.6, 1.0)


def held(seconds: float):
    """How long a recording is kept: the high notes, which are short lived, keep a bit less."""
    return lambda midi: seconds if midi <= 84 else seconds * 0.7


def src(repo, folder, pattern, soft, loud, span=None):
    return dict(repo=repo, folder=folder, pattern=pattern, tokens={"soft": soft, "loud": loud}, span=span)


def sfz(repo, path, soft=("",), loud=("",), only="", span=None):
    """A source whose roots, tuning and velocity groups come from an SFZ file: a region's layer is the lowest velocity of
    its group, `only` keeps the samples whose path matches."""
    return dict(repo=repo, sfz=path, tokens={"soft": list(soft), "loud": list(loud)}, only=only, span=span)


BANKS = {
    "piano": dict(
        title="Piano samples",
        sfz=dict(
            source="https://raw.githubusercontent.com/sfzinstruments/SplendidGrandPiano/master/Samples",
            mirror="https://raw.githubusercontent.com/smpldsnds/sfzinstruments-splendid-grand-piano/main/data",
            layers={"PP": (0.0, 0.66), "FF": (0.66, 1.0)},
            targets=range(27, 109, 3),
        ),
        seconds=lambda midi: 6.0 if midi <= 60 else 5.0 if midi <= 84 else 4.0,
        fade=0.6,
        gain=0.85,
    ),
    "violin": dict(
        title="Solo violin, sustained with vibrato",
        credit="Solo Violin, Arco Vib, soft (p) and loud (f) layers",
        sources=[src(VSCO, "Strings/Solo Violin/Arco Vib", rf"LLVln_ArcoVib_{NOTE}_(?P<layer>[pf])\.wav", ["p"], ["f"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=1.0,
        gain=4.0,
        soft_boost=0,
    ),
    "spiccato": dict(
        title="Spiccato strings",
        credit="Solo Violin spic above G3 and Cello Section spic below, first round robin, two velocity layers",
        sources=[
            src(VSCO, "Strings/Cello Section/spic", rf"spic_{NOTE}_v(?P<layer>[12])_RR1\.wav", ["1"], ["2"], (0, 54)),
            src(VSCO, "Strings/Solo Violin/spic", rf"LLVln_spic_{NOTE}_v(?P<layer>[12])_rr1\.wav", ["1"], ["2"], (55, 127)),
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(1.2),
        onset=0.0,
        fade=0.3,
        gain=1.1,
        soft_boost=0,
    ),
    "strings": dict(
        title="String section, sustained with vibrato",
        credit="Cello, Viola and Violin Section susvib by register, two velocity layers",
        sources=[
            src(VSCO, "Strings/Cello Section/susvib", rf"susvib_{NOTE}_v(?P<layer>[13])_1\.wav", ["1"], ["3"], (0, 51)),
            src(VSCO, "Strings/Viola Section/susvib", rf"ViolaEns_susvib_{NOTE}_v(?P<layer>[12])_1\.wav", ["1"], ["2"], (52, 66)),
            src(VSCO, "Strings/Violin Section/susVib", rf"VlnEns_susVib_{NOTE}_v(?P<layer>[12])\.wav", ["1"], ["2"], (67, 127)),
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        onset=1.0,
        fade=1.0,
        gain=3.45,
        soft_boost=0,
    ),
    "cello": dict(
        title="Cello section, sustained with vibrato",
        credit="Cello Section, susvib, two velocity layers",
        sources=[src(VSCO, "Strings/Cello Section/susvib", rf"susvib_{NOTE}_v(?P<layer>[13])_1\.wav", ["1"], ["3"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        onset=1.0,
        fade=1.0,
        gain=4.47,
        soft_boost=0,
    ),
    "flute": dict(
        title="Flute, sustained without vibrato",
        credit="Flute, susNV, two velocity layers",
        sources=[src(VSCO, "Woodwinds/Flute/susNV", rf"LDFlute_susNV_{NOTE}_v(?P<layer>[123])_1\.wav", ["1"], ["3", "2"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=8.1,
        soft_boost=0,
    ),
    "oboe": dict(
        title="Oboe, sustained",
        credit="Oboe, Sus, two velocity layers",
        sources=[src(VSCO, "Woodwinds/Oboe/Sus", rf"Oboe_Sus_{NOTE}_v(?P<layer>[13])_Main\.wav", ["1"], ["3"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=5.1,
        soft_boost=0,
    ),
    "clarinet": dict(
        title="Clarinet, long sustained",
        credit="Clarinet, susLong, two velocity layers",
        sources=[src(VSCO, "Woodwinds/Clarinet/susLong", rf"DCClar_susLong_{NOTE}_v(?P<layer>[123])_rr1_sum\.wav", ["1"], ["3"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=1.0,
        gain=10.2,
        soft_boost=0,
    ),
    "bassoon": dict(
        title="Bassoon, sustained",
        credit="Bassoon, sus, two velocity layers",
        sources=[src(VSCO, "Woodwinds/Bassoon/sus", rf"PSBassoon_{NOTE}_v(?P<layer>[12])_1\.wav", ["1"], ["2"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=4.3,
        soft_boost=0,
    ),
    "horn": dict(
        title="French horn, sustained",
        credit="F Horn, sus, two velocity layers",
        sources=[src(VSCO, "Brass/F Horn/sus", rf"MOHorn_sus_{NOTE}_v(?P<layer>[1-4])_1\.wav", ["1"], ["3", "2"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=1.0,
        gain=5.1,
        soft_boost=0,
    ),
    "harpsichord": dict(
        title="Italian harpsichord, one register",
        credit="Harpsichord, Italian, Sustains, stop 1, one velocity layer",
        sources=[
            src(VCSL, "Chordophones/Zithers/Harpsichord, Italian/Sustains/stop1", rf"Harpsichord_stop1_{NOTE}_1\.wav", [""], [""])
        ],
        layers={"all": (0.0, 1.0)},
        seconds=held(4),
        onset=0.0,
        fade=0.6,
        gain=2.34,
        soft_boost=0,
    ),
    "harp": dict(
        title="Concert harp",
        credit="Concert Harp, mezzo-forte and forte layers",
        sources=[
            src(
                VCSL,
                "Chordophones/Composite Chordophones/Concert Harp",
                rf"KSHarp_{NOTE}_(?P<layer>mf1|mf3|mp1|f1|f2|p1)\.wav",
                ["mf1", "mf3", "mp1", "p1"],
                ["f1", "f2"],
            )
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(5),
        onset=0.0,
        fade=0.8,
        gain=4.08,
        soft_boost=0,
    ),
    "upright": dict(
        title="Upright bass, plucked",
        credit="Otto Rubner double bass of 1958, pizzicato, piano (p) and forte (f), first round robin",
        sources=[src(SMOLKEN, "pizz", rf"pizz_{NOTE_LOWER}_(?P<layer>[pf])a\.wav", ["p"], ["f"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(3),
        onset=0.0,
        fade=0.5,
        gain=5.3,
        soft_boost=0,
    ),
    "finger": dict(
        title="Finger bass",
        credit="Yamaha RBX bass guitar, played with the fingers, one velocity layer",
        sources=[sfz(BASS_YR, "FingerBassYR 20190930.sfz")],
        layers={"all": (0.0, 1.0)},
        seconds=held(3),
        onset=0.0,
        fade=0.5,
        gain=8.2,
        soft_boost=0,
    ),
    "picked": dict(
        title="Picked bass",
        credit="Yamaha RBX bass guitar, played with a pick, one velocity layer",
        sources=[sfz(BASS_YR, "PickedBassYR 20190930.sfz")],
        layers={"all": (0.0, 1.0)},
        seconds=held(3),
        onset=0.0,
        fade=0.5,
        gain=5.1,
        soft_boost=0,
    ),
    "accordion": dict(
        title="Button accordion",
        credit="Hohner button accordion, sustained, tuned as the SFZ file tunes it, one velocity layer",
        sources=[sfz(ACCORDION, "PRESET Button Accordion HN tuned.sfz", only=r"^(?!rel/)")],
        layers={"all": (0.0, 1.0)},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=6.2,
        soft_boost=0,
    ),
    "bagpipe": dict(
        title="Bagpipe chanter",
        credit="Bagpipe in G, chanter only (the drones are left out), small set, tuned as the SFZ file tunes it",
        sources=[sfz(BAGPIPE, "Bagpipe small 20260806.sfz", only=r"^(?!.*drone)")],
        layers={"all": (0.0, 1.0)},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=4.4,
        soft_boost=0,
    ),
    "ocarina": dict(
        title="Ocarina",
        credit="Ocarina, sustained, one velocity layer",
        sources=[sfz(OCARINA, "Ocarina 20241002.sfz")],
        layers={"all": (0.0, 1.0)},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=10.8,
        soft_boost=0,
    ),
    "guitar": dict(
        title="Nylon guitar",
        credit="Spanish classical guitar, one velocity layer",
        sources=[sfz(GUITAR, "SpanishClassicalGuitar-SFZ+FLAC-20190618/SpanishClassicalGuitar-20190618.sfz")],
        layers={"all": (0.0, 1.0)},
        seconds=held(3),
        onset=0.0,
        fade=0.6,
        gain=4.7,
        soft_boost=0,
    ),
    "reed": dict(
        title="Harmonica",
        credit="Hohner Special 20 in C, sustained, normal and soft",
        sources=[
            src(
                VCSL,
                "Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains",
                rf"(?P<layer>Normal|Soft)/Hohner-Special20_(?:Normal|Soft)_{NOTE}\.wav",
                ["Soft"],
                ["Normal"],
            )
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.6),
        loop=1.2,
        fade=0.8,
        gain=10.2,
        soft_boost=0,
    ),
    "marimba": dict(
        title="Marimba",
        credit="Marimba, outrigger microphones, soft and loud mallets, first round robin",
        sources=[
            src(VCSL, "Idiophones/Struck Idiophones/Marimba", rf"Marimba_hit_Outrigger_{NOTE}_(?P<layer>loud|med|soft)_01\.wav", ["soft"], ["loud"])
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(2.2),
        onset=0.0,
        fade=0.4,
        gain=2.64,
        soft_boost=0,
    ),
    "vibes": dict(
        title="Vibraphone",
        credit="Vibraphone, hard mallets, two velocity layers, with a 5.5 Hz tremolo baked in because the library has no motor on",
        sources=[
            src(VCSL, "Idiophones/Struck Idiophones/Vibraphone/Hard Mallets", rf"Vibes_hard_{NOTE}_v(?P<layer>[23])_rr1_Main\.wav", ["2"], ["3"])
        ],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(3.5),
        tremolo=(5.5, 0.3),
        onset=0.0,
        fade=0.6,
        gain=5.6,
        soft_boost=0,
    ),
    "kalimba": dict(
        title="Kalimba",
        credit="Tanzanian kalimba (mbira), plucked, one velocity layer",
        sources=[src(VCSL, "Idiophones/Plucked Idiophones/Kalimba, Tanzania", rf"MBira3_pluck_Main_{NOTE}_k\d+(?:alt)?_50_100_rr2\.wav", [""], [""])],
        layers={"all": (0.0, 1.0)},
        seconds=held(2.5),
        onset=0.0,
        fade=0.5,
        gain=3.0,
        soft_boost=0,
    ),
    "glass": dict(
        title="Glass harmonica",
        credit="Wine glasses, bowed slowly, four glasses, one velocity layer",
        sources=[
            src(VCSL, "Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow", rf"glass\d_{NOTE}_Slow_\d_[Mm]ain\.wav", [""], [""])
        ],
        layers={"all": (0.0, 1.0)},
        seconds=held(3.2),
        step=1,
        loop=1.5,
        fade=0.8,
        gain=6.3,
        soft_boost=0,
    ),
    "rhodes": dict(
        title="Rhodes electric piano",
        credit="jRhodes3d, a 1977 Rhodes Mark I Stage 73 with a mild baked-in stereo chorus, soft and loud layers",
        attribution="\nCredit required: the app shows (src/audio/credits.ts) that the samples are based on jRhodes3d -\nhttps://github.com/sfzinstruments/jlearman.jRhodes3d, as the LICENSE of the library asks.\n",
        sources=[src(JRHODES, "jRhodes3d-st", rf"A_\d+__{NOTE}_(?P<layer>[1-5])-ST\.flac", ["5", "4"], ["2", "1", "3"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(3.5),
        onset=0.0,
        fade=0.8,
        gain=5.8,
        soft_boost=0,
    ),
    "wurli": dict(
        title="Wurlitzer electric piano",
        credit="Wurlitzer EP200 by Greg Sullivan, soft (mp) and loud (f) layers",
        attribution="\nCredit required (CC BY 3.0): the app shows (src/audio/credits.ts) the author, the title and the link of the work,\nand that these recordings are trimmed, level matched and re-encoded from it.\n",
        sources=[sfz(SULLIVAN, "Wurlitzer EP200/Wurlitzer EP200.sfz", soft=["38", "1"], loud=["66", "90"])],
        layers={"soft": SOFT, "loud": LOUD},
        seconds=held(3),
        onset=0.0,
        fade=0.8,
        gain=7.2,
        soft_boost=0,
    ),
}


def midi_of(note: str) -> int:
    name = re.match(r"([A-Ga-g])([#b]?)(\d)", note)
    pc = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[name[1].upper()] + {"": 0, "#": 1, "b": -1}[name[2]]
    return pc + 12 * (int(name[3]) + 1)


def pitch(data: np.ndarray, rate: int) -> float:
    """The fundamental of a recording, in MIDI, read on the 0.4 s after the onset."""
    mono = data.mean(axis=1)
    start = int(np.argmax(np.abs(mono) > 0.01))
    seg = mono[start + rate // 50 : start + rate // 50 + int(rate * 0.4)]
    seg = (seg - seg.mean()) * np.hanning(len(seg))
    size = 1 << (2 * len(seg) - 1).bit_length()
    spec = np.fft.rfft(seg, size)
    auto = np.fft.irfft(spec * np.conj(spec))[: len(seg)]
    below = np.nonzero(auto < 0)[0]
    low, high = (int(below[0]) if len(below) else int(rate / 4200)), int(rate / 25)
    window = auto[low:high]
    peaks = np.nonzero((window[1:-1] >= window[:-2]) & (window[1:-1] > window[2:]))[0] + 1
    lag = low + int(peaks[np.argmax(window[peaks] >= 0.9 * window[peaks].max())])
    return 69 + 12 * np.log2(rate / lag / 440)


def run(*cmd, cwd=None):
    return subprocess.run(cmd, check=True, cwd=cwd, capture_output=True, text=True).stdout


def unpack(repo, work: Path) -> Path:
    """The folder an archive library is unpacked in (libarchive's bsdtar reads 7z)."""
    name, url, _ = repo
    folder = work / "audio" / name
    if not folder.exists():
        archive = work / "audio" / f"{name}.7z"
        archive.parent.mkdir(parents=True, exist_ok=True)
        archive.write_bytes(urllib.request.urlopen(url).read())
        folder.mkdir(parents=True)
        run("bsdtar", "-xf", str(archive), "-C", str(folder))
    return folder


def listing(repo, work: Path) -> list[str]:
    name, url, branch = repo
    if branch == "archive":
        folder = unpack(repo, work)
        return sorted(p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file())
    clone = work / name
    if not clone.exists():
        run("git", "clone", "-q", "--filter=blob:none", "--no-checkout", url, str(clone))
    return run("git", "ls-tree", "-r", "--name-only", f"origin/{branch}", cwd=clone).splitlines()


def fetch(repo, path: str, work: Path) -> Path:
    name, url, branch = repo
    local = work / "audio" / name / path
    if branch == "archive":
        unpack(repo, work)
    elif not local.exists():
        local.parent.mkdir(parents=True, exist_ok=True)
        raw = f"https://raw.githubusercontent.com/{url.split('github.com/')[1]}/{branch}/{urllib.parse.quote(path)}"
        local.write_bytes(urllib.request.urlopen(raw).read())
    return local


def sfz_regions(repo, path: str, work: Path) -> list[dict]:
    """The regions of an SFZ file: sample, root (pitch_keycenter or key), tune in cents and lowest velocity of the group."""
    text = re.sub(r"//.*", "", fetch(repo, path, work).read_text(errors="replace"))
    defines = dict(re.findall(r"#define\s+(\$\w+)\s+(\S+)", text))
    for key in sorted(defines, key=len, reverse=True):
        text = text.replace(key, defines[key])
    scope: dict[str, dict] = {"control": {}, "global": {}, "master": {}, "group": {}}
    regions = []
    for header, body in re.findall(r"<(\w+)>([^<]*)", text):
        ops = {k: v.strip() for k, v in re.findall(r"(\w+)=(.*?)(?=\s+\w+=|\s*$)", body, flags=re.S)}
        if header in scope:
            for lower in list(scope)[list(scope).index(header) + 1 :]:
                scope[lower] = {}
            scope[header] = ops
        elif header == "region":
            merged = {**scope["global"], **scope["master"], **scope["group"], **ops}
            if "sample" not in merged:
                continue
            sample = merged["sample"].replace("\\", "/")
            root = merged.get("pitch_keycenter", merged.get("key"))
            if root is None or not str(root).isdigit():
                continue
            full = posixpath.normpath(posixpath.join(posixpath.dirname(path), scope["control"].get("default_path", ""), sample))
            regions.append(dict(sample=full, root=int(root), tune=int(float(merged.get("tune", 0))), lovel=merged.get("lovel", "")))
    return regions


def choose(bank: dict, work: Path) -> list[dict]:
    """The recordings of a bank: one per root, each with the file of every velocity layer."""
    picked: dict[int, dict] = {}
    for source in bank["sources"]:
        files: dict[str, dict[str, str]] = {}
        tunes: dict[str, int] = {}
        if "sfz" in source:
            for region in sfz_regions(source["repo"], source["sfz"], work):
                if re.search(source.get("only", ""), region["sample"]):
                    files.setdefault(str(region["root"]), {})[region["lovel"]] = region["sample"]
                    tunes[region["sample"]] = region["tune"]
            roots = {n: int(n) for n in files}
            print(f"  {source['sfz']}: {len(files)} roots from the regions of the SFZ file")
        else:
            folder = source["folder"] + "/"
            for path in listing(source["repo"], work):
                if not path.startswith(folder) or ("/" in path[len(folder) :] and "/" not in source["pattern"]):
                    continue
                m = re.fullmatch(source["pattern"], path[len(folder) :])
                if m:
                    files.setdefault(m["note"], {})[m.groupdict().get("layer", "")] = path
            names = sorted(files, key=midi_of)
            probe = [names[0], names[len(names) // 2], names[-1]]
            offsets = []
            for n in probe:
                data, rate = sf.read(fetch(source["repo"], next(iter(files[n].values())), work), always_2d=True)
                offsets.append(round((pitch(data, rate) - midi_of(n)) / 12))
            octave = int(np.median(offsets))
            roots = {n: midi_of(n) + 12 * octave for n in names}
        names = sorted(files, key=lambda n: roots[n])
        low, high = source["span"] or (0, 127)
        inside = [r for r in roots.values() if low <= r <= high]
        print(f"  {source.get('folder', source.get('sfz'))}: {len(names)} notes, roots {min(inside)} to {max(inside)}")
        for target in range(min(inside), max(inside) + 1, bank.get("step", STEP)):
            name = min((n for n in names if low <= roots[n] <= high), key=lambda n: (abs(roots[n] - target), roots[n]))
            picked.setdefault(roots[name], dict(source=source, files=files[name], tunes=tunes))
    return [dict(root=r, **picked[r]) for r in sorted(picked)]


def layer_file(entry: dict, layer: str) -> tuple[str, str]:
    """The file of a layer, or the one of the nearest layer that has it, with the name of the layer it belongs to."""
    tokens = entry["source"]["tokens"]
    order = [layer] + [name for name in ("soft", "loud") if name != layer]
    for name in order:
        for token in tokens[name]:
            if token in entry["files"]:
                return name, entry["files"][token]
    raise ValueError(f"no file for {layer} at {entry['root']}")


def encode(data, rate, path: Path, channels: int, bitrate: int):
    if channels == 1 and data.shape[1] > 1:
        data = data.mean(axis=1, keepdims=True)
    wav = path.with_suffix(".wav")
    sf.write(wav, data, rate, subtype="PCM_16")
    sf.write(path.with_suffix(".ogg"), data, rate, format="OGG", subtype="VORBIS", compression_level=0.8)
    stereo = data.shape[1] > 1
    run("afconvert", "-f", "m4af", "-d", "aac", "-b", str(bitrate * (2 if stereo else 1)), str(wav), str(path.with_suffix(".m4a")))
    wav.unlink()


def trim(data: np.ndarray, rate: int, seconds: float, fade: float, onset: float = 0.0) -> np.ndarray:
    """Cuts the silence before the onset, keeps `seconds`, and fades the end out.

    With an `onset` the recording starts where it reaches that share of its steady level, which skips the slow swell of a bowed or
    blown note: the notes of a score are often shorter than that swell."""
    loud = np.abs(data).max(axis=1)
    data = data[int(np.argmax(loud > 10 ** (-60 / 20))) :]
    if onset:
        block = rate // 100
        mono = data.mean(axis=1)[: len(data) // block * block]
        env = np.sqrt((mono.reshape(-1, block) ** 2).mean(axis=1))
        steady = np.median(env[30:130]) if len(env) > 130 else env.max()
        data = data[int(np.argmax(env >= onset * steady)) * block :]
    cut = len(data) > int(seconds * rate)
    data = data[: int(seconds * rate)].copy()
    n = min(int((fade if cut else 0.03) * rate), len(data))
    data[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    return data


def tuned(data: np.ndarray, cents: int) -> np.ndarray:
    """Plays the recording `cents` higher, so a root sits where the SFZ file says it should: the app only transposes by whole
    ratios of the root."""
    if not cents:
        return data
    at = np.arange(0, len(data) - 1, 2 ** (cents / 1200))
    return np.stack([np.interp(at, np.arange(len(data)), data[:, c]) for c in range(data.shape[1])], axis=1)


def tremolo(data: np.ndarray, rate: int, hz: float, depth: float) -> np.ndarray:
    """A tremolo baked into a recording that has none, as the motor of a vibraphone does: it starts at full level, so the
    attack is the one of the recording."""
    t = np.arange(len(data)) / rate
    return data * (1 - depth * 0.5 * (1 - np.cos(2 * np.pi * hz * t)))[:, None]


TAIL = 0.05


def make_loop(data: np.ndarray, rate: int, length: float):
    """Turns the end of a sustained recording into a loop that cannot be heard: returns the data, loopStart, loopEnd.

    Both points sit on rising zero crossings with the same slope, and the audio before the end is crossfaded into the audio
    before the start, so the signal that wraps around continues the one it left. `TAIL` seconds past the loop end are kept
    for the codecs, which are never played."""
    mono = data.mean(axis=1)
    end0 = len(data) - int(TAIL * rate)
    length = min(length, 0.5 * end0 / rate)
    start0 = end0 - int(length * rate)
    reach = int(0.03 * rate)
    rising = lambda i: mono[i - 1] <= 0 < mono[i]
    ends = [i for i in range(end0 - reach, end0 + 1) if rising(i)] or [end0]
    starts = [i for i in range(start0 - reach, start0 + reach) if rising(i)] or [start0]
    slope = lambda i: mono[i + 1] - mono[i - 1]
    start, end = min(((a, b) for a in starts for b in ends), key=lambda ab: abs(slope(ab[0]) - slope(ab[1])) + 1e-9 * abs(ab[1] - ab[0] - length * rate))
    fade = min(int(0.15 * rate), start)
    out = data.copy()
    theta = np.linspace(0, np.pi / 2, fade)[:, None]
    out[end - fade : end] = data[end - fade : end] * np.cos(theta) + data[start - fade : start] * np.sin(theta)
    jump = np.abs(out[end - 1] - out[start]).max()
    assert jump <= np.abs(np.diff(out[start:end], axis=0)).max(), f"loop seam of {jump} at {end / rate} s"
    return out[: end + int(TAIL * rate)], start / rate, end / rate


# Every recording is brought to the same level (RMS of its first 0.75 s), whatever its register and velocity layer: the
# velocity of a note scales its level in the app, so a layer only changes the timbre. The bank gain does the rest.
LEVEL = 0.05


def levelled(data: np.ndarray, rate: int, level: float, boost: float = 0.0) -> np.ndarray:
    """`boost` is the dB a soft layer is kept above that level: its bowed or breathed onsets are quieter by nature."""
    rms = np.sqrt(np.mean(data[: rate * 3 // 4] ** 2))
    return data * min(level * 10 ** (boost / 20) / rms, 0.98 / np.abs(data).max())


def licence_line(repo, work: Path) -> str:
    """The NOTICE line of a library, after checking that its licence file says what the app credits."""
    label, file, marker = LICENSES[repo[0]]
    if repo[2] == "archive":
        assert marker in fetch(repo, [p for p in listing(repo, work) if p.endswith(file)][0], work).read_text(), repo[0]
        return f"- {label}: {repo[1]} (licence file `{file}` checked in the archive)"
    clone = work / repo[0]
    assert marker in run("git", "show", f"origin/{repo[2]}:{file}", cwd=clone), f"{repo[0]}: {file} has no {marker}"
    commit = run("git", "rev-parse", "--short", f"origin/{repo[2]}", cwd=clone).strip()
    return f"- {label}: {repo[1]} (LICENSE checked at commit {commit})"


def notice(name: str, bank: dict, repos: set, channels: int, work: Path) -> str:
    libs = "\n".join(licence_line(r, work) for r in sorted(repos))
    return f"""# {bank['title']}

{bank['credit']}.

{libs}
{bank.get('attribution', '')}
This folder holds a reduced set: a root about every {bank.get('step', STEP)} semitones, each recording trimmed and faded out, in
{'mono' if channels == 1 else 'stereo'}, as Vorbis (.ogg) and AAC (.m4a). `manifest.json` is what the app reads.
`scripts/samples.py {name}` rebuilds the folder.
"""


def build_piano(bank: dict, work: Path, channels: int, target: Path):
    """Splendid Grand Piano, public domain (Akai): the nearest flac to every minor third, in two of its four layers."""
    sfz = bank["sfz"]
    layers = []
    for layer, (low, high) in sfz["layers"].items():
        text = urllib.request.urlopen(f"{sfz['mirror']}/{layer}.txt").read().decode()
        table = {int(k): n.strip() for k, n in re.findall(r"pitch_keycenter=(\d+).*?sample=(.+?)\.\$EXT", text)}
        samples = []
        for root in sorted({min(table, key=lambda c: abs(c - t)) for t in sfz["targets"]}):
            local = work / "audio" / "piano" / f"{table[root]}.flac"
            if not local.exists():
                local.parent.mkdir(parents=True, exist_ok=True)
                local.write_bytes(urllib.request.urlopen(f"{sfz['source']}/{urllib.parse.quote(table[root])}.flac").read())
            data, rate = sf.read(local, always_2d=True)
            stem = f"{layer.lower()}-{root}"
            encode(trim(data, rate, bank["seconds"](root), bank["fade"]), rate, target / stem, channels, 40000)
            samples.append({"root": root, "file": stem})
        layers.append({"from": low, "to": high, "samples": samples})
    (target / "manifest.json").write_text(json.dumps({"gain": bank["gain"], "layers": layers}, indent=1) + "\n")
    (target / "NOTICE.md").write_text(PIANO_NOTICE.format(channels="mono" if channels == 1 else "stereo"))


PIANO_NOTICE = """# Piano samples

Splendid Grand Piano: a Steinway grand sampled by Akai and released into the public domain in the early 2000s.
SFZ mapping and flac conversion by kinwie.

- Source: https://github.com/sfzinstruments/SplendidGrandPiano (public domain, "Public Domain samples by AKAI")
- Region lists: https://github.com/smpldsnds/sfzinstruments-splendid-grand-piano

This folder holds a reduced set: two of the four velocity layers (PP below 0.66, FF above), a root about every minor
third, each trimmed to 4 to 6 seconds with a fade out, in {channels}, as Vorbis (.ogg) and AAC (.m4a). `manifest.json` is
what the app reads. `scripts/samples.py piano` rebuilds the folder.
"""


def build(name: str, work: Path, channels: int, out: Path):
    bank = BANKS[name]
    print(name)
    if "sfz" in bank:
        target = out / name
        target.mkdir(parents=True, exist_ok=True)
        for old in target.iterdir():
            old.unlink()
        build_piano(bank, work, channels, target)
        return report(target)
    chosen = choose(bank, work)
    target = out / name
    target.mkdir(parents=True, exist_ok=True)
    for old in target.iterdir():
        old.unlink()
    wanted = {(e["source"]["repo"], layer_file(e, name)[1]) for e in chosen for name in ("soft", "loud")}
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda w: fetch(w[0], w[1], work), wanted))
    layers = []
    done: set[str] = set()
    loops: dict[str, tuple[float, float]] = {}
    for layer, (low, high) in bank["layers"].items():
        samples = []
        for entry in chosen:
            owner, path = layer_file(entry, layer if layer in ("soft", "loud") else "soft")
            stem = f"{owner}-{entry['root']}"
            if stem not in done:
                done.add(stem)
                data, rate = sf.read(fetch(entry["source"]["repo"], path, work), always_2d=True)
                data = tuned(data, entry["tunes"].get(path, 0))
                looped = "loop" in bank
                span = bank["seconds"](entry["root"]) + (TAIL if looped else 0)
                kept = trim(data, rate, span, 0.03 if looped else bank["fade"], bank.get("onset", 0.8))
                if looped:
                    kept, start, end = make_loop(kept, rate, bank["loop"])
                    loops[stem] = (start, end)
                if "tremolo" in bank:
                    kept = tremolo(kept, rate, *bank["tremolo"])
                boost = bank["soft_boost"] if owner == "soft" else 0.0
                encode(levelled(kept, rate, bank.get("level", LEVEL), boost), rate, target / stem, channels, 40000)
            samples.append({"root": entry["root"], "file": stem, **({"loopStart": round(loops[stem][0], 5), "loopEnd": round(loops[stem][1], 5)} if stem in loops else {})})
        layers.append({"from": low, "to": high, "samples": samples})
    (target / "manifest.json").write_text(json.dumps({"gain": bank["gain"], "layers": layers}, indent=1) + "\n")
    (target / "NOTICE.md").write_text(notice(name, bank, {s["repo"] for s in bank["sources"]}, channels, work))
    report(target)


def report(target: Path):
    sizes = {ext: sum(p.stat().st_size for p in target.glob(f"*.{ext}")) for ext in ("ogg", "m4a")}
    decoded = sum(sf.info(p).frames * sf.info(p).channels * 4 for p in target.glob("*.ogg"))
    count = len(list(target.glob("*.ogg")))
    print(f"  {count} recordings, ogg {sizes['ogg']} B, m4a {sizes['m4a']} B, decoded about {decoded} B")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("banks", nargs="+")
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--channels", type=int, choices=(1, 2), default=2)
    parser.add_argument("--out", type=Path, default=ROOT)
    args = parser.parse_args()
    names = list(BANKS) if args.banks == ["all"] else args.banks
    args.work.mkdir(parents=True, exist_ok=True)
    for name in names:
        build(name, args.work, args.channels, args.out)


if __name__ == "__main__":
    main()
