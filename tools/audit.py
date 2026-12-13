#!/usr/bin/env python3
"""Regenerate public symbol locations and gameplay measurements from a verified build."""

import argparse
import hashlib
import itertools
import json
import re
import struct
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REV = "da1aede80fc3fc182b36657d968d11df8382e756"
DIGEST = "d194be16dc778cdc21fe3507b3e6253f69696a08e7d4d9bf031bbe69b45896c7"


def require(ok, label):
    if not ok:
        raise ValueError(label)


def validated(base):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(base), *args])

    require(
        git("rev-parse", "HEAD").decode().strip() == REV,
        f"Expected decomp revision {REV}",
    )
    require(
        not git(
            "diff",
            "--name-only",
            "HEAD",
            "--",
            "src",
            "tools",
            "config",
            "splits.txt",
            "symbols.txt",
        ),
        "Dirty decomp inputs",
    )
    image = (base / "build/tgm2p.bin").read_bytes()
    require(hashlib.sha256(image).hexdigest() == DIGEST, "Unexpected linked program")
    require(
        (base / "build/prog.bin").read_bytes() == image, "Reference comparison failed"
    )
    for file, digest in [
        ("2b.u21", "783e8413b11f1fa08d331b09ef4ed63f62b87ead"),
        ("1b.u22", "3f7e81756470c173cc17a7e7dee91437571fd0c3"),
    ]:
        built = (base / "build/roms/tgm2p" / file).read_bytes()
        require(
            hashlib.sha1(built).hexdigest() == digest
            and built == (base / "roms" / file).read_bytes(),
            file,
        )
    report = json.loads((base / "build/report.json").read_text())
    m = report["measures"]
    for group, target in [("code", 200698), ("functions", 731), ("units", 165)]:
        for key in ["total", "matched" if group != "units" else "complete"]:
            require(int(m[key + "_" + group]) == target, (key, group))
    return image, report


def symbols(base, report):
    entries = []
    boundaries = [
        line.split()
        for line in (base / "splits.txt").read_text().splitlines()
        if line.startswith("0x")
    ]
    regions = [
        (int(a[0], 16), int(b[0], 16), a[2])
        for a, b in itertools.pairwise(boundaries)
        if a[1] in ("c", "c-prefix", "c-range")
    ]
    names = {
        f[0]: int(f[1], 16)
        for line in (base / "config/function_names.txt").read_text().splitlines()
        if (f := line.split()) and not line.startswith("#")
    }
    require(len(regions) == len(report["units"]) == 165, "Unit count")
    for (start, stop, unit), info in zip(regions, report["units"]):
        require(unit == info["name"].split()[0] + ".c", (unit, info["name"]))
        expected = start
        for func in info["functions"]:
            name = func["name"].removeprefix("_")
            addr = start + int(func["address"])
            require(
                addr == expected and (name == f"f_{addr:x}" or names.get(name) == addr),
                name,
            )
            require(func["fuzzy_match_percent"] == 100 and int(func["size"]) > 0, name)
            expected += int(func["size"])
            # One linker unit prepends a separate string comparison source. Two
            # alternate entry points map to a label or their sharing C function.
            path = "src/runtime_strncmp.c" if name == "f_3127c" else unit
            label = "_sftrl" if name == "_sh2cc_lshr32_r2" else name
            code = (base / path).read_text()
            clean = re.sub(
                r"/\*.*?\*/|//[^\n]*",
                lambda m: "\n" * m[0].count("\n"),
                code,
                flags=re.DOTALL,
            )
            pattern = (
                r"\b"
                + re.escape(label)
                + (r":" if label == "f_658" else r"\s*\([^(){};]*\)\s*\{")
            )
            if name in ("eeprom_read_block", "eeprom_write_block"):
                # Both block helpers use K&R argument declarations.
                pattern = r"(?m)^void " + name + r"\(addr,"
            matches = list(re.finditer(pattern, clean))
            require(len(matches) == 1, (path, name, len(matches)))
            match = matches[0]
            line = 1 + clean.count("\n", 0, match.start())
            require(label in code.splitlines()[line - 1], (name, line))
            entries.append(
                [addr, expected - addr, name, path.removeprefix("src/"), line]
            )
        require(expected == stop, (unit, hex(expected), hex(stop)))
    require(
        sum(row[1] for row in entries) == 200698 and len(entries) == 731,
        "Function coverage",
    )
    return entries


def measurements(image):
    """Facts, in player-facing units. Collapse runs, never export program bytes."""

    def at(offset, fmt):
        return list(struct.unpack_from(">" + fmt, image, offset))

    def changes(offset, count, fmt="H", scale=1, first=0):
        values = at(offset, str(count) + fmt)
        require(all(x % scale == 0 for x in values), (offset, scale))
        return [
            [first + i, v // scale]
            for i, v in enumerate(values)
            if not i or values[i - 1] != v
        ]

    speed = {}
    for mode, addr, count in [
        ("master", 0x3660C, 1000),
        ("normal", 0x375B0, 300),
        ("doubles", 0x37A68, 301),
        ("plus", 0x37F1C, 1000),
    ]:
        speed[mode] = changes(addr, count, "I", 256)
    require(speed.pop("plus") == speed["master"], "TGM+ gravity")
    for mode, start, count, offsets in [
        ("master", 500, 500, [0x39812, 0x39428, 0x3903E]),
        ("death", 0, 501, [0x39BFC, 0x39FE6, 0x3A3D0]),
    ]:
        for key, addr in zip(["Lock", "Entry", "Clear"], offsets):
            speed[mode + key] = changes(addr, count, first=start)

    points = []
    for i in range(52):
        values = at(0x3AE78 + 5 * i, "5B")
        if not i or values != points[-1][1:]:
            points.append([i, *values])
    # The source indexes d_3af77[combo][lines] with a 1-based line
    # count. Follow the actual byte address including the fourth column.
    factors = [[v / 10 for v in at(0x3AF78 + i * 4, "4B")] for i in range(10)]
    return {
        "speed": speed,
        "points": points,
        "factors": factors,
        "gradeEnds": at(0x3AF9F, "17B"),
        "sections": at(0x38F58, "10H"),
        # Pair each selection weight with the ROM offset of its handler.
        "items": [
            [weight, target - 0x6000000 + 0x780]
            for weight, target in zip(at(0x38FCC, "19B"), at(0x3B460, "19I"))
        ],
        "medals": {
            name: at(offset, fmt)
            for name, offset, fmt in [
                ("skill", 0x3B5BC, "3B"),
                ("skillBig", 0x3B5BF, "3B"),
                ("combo", 0x3B5C2, "3B"),
                ("comboBig", 0x3B5C5, "3B"),
                ("recovery", 0x3B5C8, "3B"),
                ("rotation", 0x3B5CC, "3H"),
                ("tenths", 0x3B5D2, "3B"),
            ]
        },
    }


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("decomp", type=Path)
    p.add_argument("--write", action="store_true")
    args = p.parse_args()
    image, report = validated(args.decomp)
    for file, data in [
        ("functions", symbols(args.decomp, report)),
        ("facts", measurements(image)),
    ]:
        out = ROOT / "data" / f"{file}.json"
        if file == "functions":
            txt = "[\n" + ",\n".join(json.dumps(row) for row in data) + "\n]\n"
        else:
            txt = (
                "{\n"
                + ",\n".join(
                    "  " + json.dumps(k) + ": " + json.dumps(v) for k, v in data.items()
                )
                + "\n}\n"
            )
        if args.write:
            out.write_text(txt)
        require(out.read_text() == txt, "Snapshot mismatch: " + file)
        print(f"{file}: {len(data)} entries verified")
    print(
        "Verified both program ROMs, full image, objdiff totals and source mapping at "
        + REV
    )


if __name__ == "__main__":
    main()
