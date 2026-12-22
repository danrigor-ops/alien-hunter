"""Builds the game's sound effects (v0.70) from three free sample libraries.

The synthesized beeps in scripts/core/sfx.gd stay as a fallback; any audio/sfx/<name>_<n>.ogg
written here replaces them, and a sound with several files picks one at random each time.

Sources (clone them anywhere, then pass the three folders):
  * Meta Open Sound, Oculus Audio Pack 01: CC BY 4.0, credit required (see CREDITS.md)
      https://github.com/facebookincubator/Meta-open-sound
  * Kenney Impact Sounds (Godot port): CC0
      https://github.com/Boyquotes/kenney-impact-sounds-for-godot
  * Wyzowl SFX Kit: CC0
      https://github.com/wyzowl/sfx-kit

    python3 tools/build_sfx.py <Meta-open-sound> <kenney-impact-sounds-for-godot> <sfx-kit>

Needs ffmpeg. Each layer is [library, file, gain dB, delay s, pitch, max length s]; layers are mixed,
cut to the sound's length with a short fade, peak-normalised to the sound's target and saved as mono
44.1 kHz Ogg Vorbis.
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "sfx"

M, K, W = "meta", "kenney", "wyzowl"


def k5(stem, extra=None):
    """Five variants from one Kenney family (000..004), with optional extra layers."""
    return [[[K, f"{stem}_{i:03d}.ogg", 0, 0, 1.0, 9]] + (extra(i) if extra else []) for i in range(5)]


# name: (peak dB, length s, [variants])
RECIPES = {
    "slash": (-6, 0.42, [[[M, f"SWSH_Swoosh_OS_0{i}.ogg", 0, 0, 1.05, 9]] for i in range(1, 7)]),
    "dodge": (-9, 0.3, [[[M, f"WHSH_WhooshSmall_OS_0{i}.ogg", 0, 0, 1.0, 9]] for i in range(1, 4)]),
    "hit": (-4, 0.45, k5("impact_punch_medium", lambda i: [[K, f"impact_soft_medium_{i:03d}.ogg", -6, 0, 0.9, 9]])),
    "hitPart": (-3, 0.5, k5("impact_plate_medium", lambda i: [[K, f"impact_punch_medium_{i:03d}.ogg", -5, 0, 1.0, 9]])),
    "hurt": (-4, 0.5, k5("impact_punch_heavy", lambda i: [[K, f"impact_soft_heavy_{i:03d}.ogg", -4, 0, 0.85, 9]])),
    "break": (-3, 0.7, [[[W, "impacts/impact-heavy-hard.wav", 0, 0, 1.0, 9], [K, f"impact_metal_heavy_{i:03d}.ogg", -5, 0, 0.9, 9]] for i in range(3)]),
    "partBreak": (-1, 1.3, [[[M, f"GOREBone_BonesBreaking_OS_0{i + 1}.ogg", 0, 0, 0.9, 9],
                             [K, f"impact_plate_heavy_{i:03d}.ogg", -2, 0, 0.85, 9],
                             [W, "cinematic-hits/cinematic-slam-big.wav", -3, 0, 1.0, 1.3]] for i in range(3)]),
    "roar": (-3, 1.8, [[[M, f"CREAMnstr_CreatureCreepy_OS_0{i}.ogg", 0, 0, 0.8, 9]] for i in range(1, 4)]),
    "pulse": (-7, 0.8, [[[W, "digital/digital-power-up.wav", 0, 0, 1.0, 9]],
                        [[M, "LASRGun_LaserShootUI_OS_01.ogg", 0, 0, 0.75, 9]],
                        [[M, "LASRGun_LaserShootUI_OS_02.ogg", 0, 0, 0.75, 9]]]),
    "telegraph": (-9, 0.2, [[[W, "digital/digital-blip-clear.wav", 0, 0, 1.0, 9]]]),
    "ui": (-12, 0.3, [[[M, "UIClick_ScifiHightechConfirm_OS_01.ogg", 0, 0, 1.0, 9]]]),
    "uiBack": (-12, 0.3, [[[M, "UIClick_ScifiHightechBack_OS_01.ogg", 0, 0, 1.0, 9]]]),
    "denied": (-12, 0.4, [[[W, "digital/digital-denied.wav", 0, 0, 1.0, 9]]]),
    "craft": (-4, 1.3, [[[M, "METLImpt_HammerAnvil_OS_01.ogg", 0, 0, 1.0, 9], [W, "digital/digital-power-up.wav", -8, 0.15, 1.0, 9]]]),
    "heal": (-8, 0.9, [[[W, "appear-and-vanish/appear-materialise.wav", 0, 0, 1.0, 9]]]),
    "inspect": (-14, 0.8, [[[W, "digital/digital-scan-subtle.wav", 0, 0, 1.0, 9]]]),
    "win": (-5, 2.9, [[[M, "MUSCStngr_VictoryElectronic_OS_01.ogg", 0, 0, 1.0, 9]]]),
    "fail": (-5, 3.2, [[[M, "MUSCStngr_LossElectronic_OS_01.ogg", 0, 0, 1.0, 9]]]),
}


def find(lib_dirs, lib, name):
    base = lib_dirs[lib]
    hits = [p for p in base.rglob(Path(name).name) if str(p).endswith(name)]
    if not hits:
        raise SystemExit(f"missing {lib}: {name}")
    return hits[0]


def peak_db(path):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return float(re.search(r"max_volume: (-?[\d.]+) dB", out).group(1))


def build(lib_dirs, name, peak, length, layers, out):
    args, chains = [], []
    for i, (lib, f, gain, delay, pitch, maxlen) in enumerate(layers):
        args += ["-i", str(find(lib_dirs, lib, f))]
        ch = f"[{i}:a]aformat=channel_layouts=mono,aresample=44100"
        if pitch != 1.0:
            ch += f",asetrate={int(44100 * pitch)},aresample=44100"
        ch += f",atrim=0:{maxlen},volume={gain}dB"
        if delay:
            ch += f",adelay={int(delay * 1000)}"
        chains.append(ch + f"[l{i}]")
    mix = "".join(f"[l{i}]" for i in range(len(layers)))
    fade = min(0.12, length * 0.3)
    graph = ";".join(chains) + f";{mix}amix=inputs={len(layers)}:normalize=0,atrim=0:{length},afade=t=out:st={length - fade}:d={fade}[o]"
    tmp = out.with_suffix(".tmp.wav")
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args, "-filter_complex", graph, "-map", "[o]", str(tmp)], check=True)
    gain = peak - peak_db(tmp)
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(tmp), "-af", f"volume={gain}dB",
                    "-c:a", "libvorbis", "-q:a", "4", str(out)], check=True)
    tmp.unlink()


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    lib_dirs = {M: Path(sys.argv[1]), K: Path(sys.argv[2]), W: Path(sys.argv[3])}
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.ogg"):
        old.unlink()
    for name, (peak, length, variants) in RECIPES.items():
        for n, layers in enumerate(variants, 1):
            build(lib_dirs, name, peak, length, layers, OUT / f"{name}_{n}.ogg")
        print(f"{name}: {len(variants)}")


if __name__ == "__main__":
    main()
