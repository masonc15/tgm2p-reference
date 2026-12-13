"""Test the Free Play title sequence using MAME 0.289 and an external ROM set."""

import argparse
import os
import subprocess
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "tests" / "title.lua"


def run(mame, rompath, scratch, scenario):
    command = [
        mame,
        "tgm2p",
        "-noreadconfig",
        "-rompath",
        str(rompath),
        "-autoboot_script",
        str(SCRIPT),
        "-autoboot_delay",
        "0",
        "-video",
        "none",
        "-sound",
        "none",
        "-nothrottle",
        "-skip_gameinfo",
        "-seconds_to_run",
        "40",
        "-nvram_directory",
        str(scratch / "nvram"),
        "-cfg_directory",
        str(scratch / "cfg"),
        "-snapshot_directory",
        str(scratch / "snap"),
    ]
    result = subprocess.run(
        command,
        check=False,
        cwd=scratch,
        env={
            **os.environ,
            "TAP_TEST": scenario,
            "SDL_VIDEODRIVER": "dummy",
            "SDL_AUDIODRIVER": "dummy",
        },
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=120,
    )
    marker = f"TAP_TEST\t{scenario}\tPASS\t"
    if result.returncode or marker not in result.stdout:
        raise SystemExit(
            f"{scenario} failed (MAME exit {result.returncode})\n{result.stdout}"
        )
    print(
        next(line for line in result.stdout.splitlines() if marker in line), flush=True
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "rompath", type=Path, help="Directory containing tgm2p/ or tgm2p.zip"
    )
    parser.add_argument("--mame", default="mame")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="tgm2p-test-") as work:
        for scenario in ["coin", "setup", "wrong", "Up", "Left", "Right", "Down"]:
            run(args.mame, args.rompath.resolve(), Path(work), scenario)


if __name__ == "__main__":
    main()
