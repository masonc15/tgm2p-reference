"""Test individual mechanics against matching SH-2 routines. No game files shipped."""

import argparse
import sys
from pathlib import Path

from audit import require, validated

# Scratch addresses in the game's emulated work RAM, for isolated test fixtures.
P = 0x6064898
S = 0x6079378
GRID = 0x608E000
STACK = 0x60FC000
SENTINEL = 0x88770000


def laboratory(base):
    image, _ = validated(base)
    sys.path.insert(0, str(base / "tools/difftest"))
    from sh2emu import CPU, RAM_BASE, RAM_DELTA, RAM_END

    class Lab(CPU):
        def __init__(self, mode=2, level=0, effects=()):
            super().__init__(self, self.r16)
            self.state = {}
            self.effects = set(effects)
            self.w32(0x6064880, 1)
            self.w16(P + 0x30C, mode)
            self.w16(P + 0x322, level)
            self.w16(P + 0x328, 1)
            self.w8(P + 0x338, 48)
            self.w8(P + 0x348, 30)
            self.w32(P, GRID)
            self.w8(P + 0xDE, 22)
            self.w8(P + 0xDF, 16 if mode == 4 else 12)
            # Match the floor, side walls and dimensions set by f_1340.
            for x in range(self.r8(P + 0xDF)):
                self.block(x, 0)
            for y in range(1, 22):
                self.block(0, y)
                self.block(self.r8(P + 0xDF) - 1, y)
            self.w16(P + 0x35E, 2)
            self.w16(P + 0x360, 2)
            self.w16(P + 0x364, 4)
            self.w32(P + 0x368, 0x9FFFF)
            self.w32(P + 0x2F4, P + 0x3B4)

        def r8(self, a):
            if 0 <= a < len(image):
                return image[a]
            if RAM_BASE <= a < RAM_END:
                return image[a - RAM_DELTA]
            if RAM_BASE <= a < 0x6100000:
                return self.state.get(a, 0)
            raise ValueError(f"Unexpected read at {a:x}")

        def r16(self, a):
            return self.r8(a) * 256 + self.r8(a + 1)

        def r32(self, a):
            return self.r16(a) * 65536 + self.r16(a + 2)

        def w8(self, a, v, pc=0):
            require(RAM_END <= a < 0x6100000, f"Unexpected store at {a:x}")
            self.state[a] = v & 255

        def w16(self, a, v, pc=0):
            self.w8(a, v >> 8)
            self.w8(a + 1, v)

        def w32(self, a, v, pc=0):
            self.w16(a, v >> 16)
            self.w16(a + 2, v)

        def in_region(self, pc):
            return RAM_BASE <= pc < RAM_END and pc - RAM_DELTA not in self.effects

        def on_call(self, target, ret, at):
            if target - RAM_DELTA in self.effects:
                return ret
            return target

        def on_leave(self, pc):
            if pc - RAM_DELTA in self.effects:
                return self.pr
            require(pc == SENTINEL, f"Unexpected exit {pc:x}")
            return None

        def call(self, addr, *args):
            self.R = [0] * 16
            self.R[4 : 4 + len(args)] = args
            self.R[15] = STACK
            self.pr = SENTINEL
            self.steps = 0
            self.run(addr + RAM_DELTA, 100000)
            require(self.R[15] == STACK, f"Stack after {addr:x}")
            return self.R[0]

        def block(self, x, y, v=1):
            self.w16(GRID + 6 * (y * self.r8(P + 0xDF) + x), v)

    return Lab


def scenarios(lab):
    import random

    rand = random.Random(731)
    modes = {"master": 2, "death": 4096, "normal": 1, "plus": 128, "doubles": 4}
    # Suppress only unrelated sound and cosmetic display requests.
    silent = (0x2E6FC,)
    for mode, bits in modes.items():
        for level in range(300 if mode in ("normal", "doubles") else 1000):
            a = lab(bits, level)
            if bits == 4:
                a.w32(0x6064880, 4)
            gravity = a.call(0x837A, P)
            require(not gravity % 256, "fraction of 1/256 G")
            a.call(0x2FC0, P)
            a.call(0x31DC, P, 0)
            entry = a.r16(P + 0x300)
            a.call(0x3108, P)
            clear = a.r16(P + 0x300)
            a.call(0x31DC, P, 1)
            after = a.r16(P + 0x300)
            a.w8(0x606475A, 16)
            a.w8(0x606475E, 16)
            for tick in range(20):
                a.call(0x3C88, P)
                a.w8(0x606475E, 0)
                if a.r16(P + 0x364) == 2:
                    break
            require(a.r16(P + 0x364) == 2 and tick > 1, "DAS")
            yield (
                "timing",
                [mode, level],
                [gravity // 256, a.r8(P + 0x348), entry, clear, after, tick - 1],
            )
    for mode in ["master", "death", "normal"]:
        for n in range(100):
            lines = rand.randrange(5)
            level = rand.randrange(300 if mode == "normal" else 999)
            bravo = bool(lines and rand.randrange(2))
            soft, sonic = rand.randrange(12), rand.randrange(10)
            active = rand.randrange(1, 65)
            combo = rand.randrange(6) * 2 + 1
            lock = rand.choice([15, 17, 18, 22, 26, 30])
            if n < 2:
                level, lines, combo, soft, sonic, lock, active, bravo = (
                    96,
                    4,
                    1,
                    0,
                    0,
                    30,
                    20,
                    bool(n),
                )
            a = lab(modes[mode], level, effects=(*silent, 0x17D48, 0x179B8))
            a.w16(P + 0x328, combo)
            a.w16(P + 0x39C, active)
            a.w8(P + 0x348, lock)
            a.w8(0x6079284, soft)
            a.w8(0x6079286, sonic)
            if mode == "death":
                a.w8(P + 0x3A1, 1)
            for y in range(1, lines + 1):
                for x in range(1, 11):
                    a.block(x, y)
            if not bravo:
                a.block(1, lines + 1)
            a.call(0x57D4, P)
            opts = {
                "level": level,
                "lines": lines,
                "combo": combo,
                "soft": soft,
                "sonic": sonic,
                "active": active,
                "lock": lock,
                "bravo": bravo,
                "mode": mode,
            }
            if n < 2 and mode == "master":
                require(a.r32(P + 0x330) == [820, 3280][n], "Bravo order")
            yield "score", [opts], a.r32(P + 0x330)
    for demo in [False, True]:
        for i in range(256):
            seed = rand.randrange(2**32) if i else 1
            history = rand.sample(range(7), 4) if i else [0, 1, 2, 5]
            a = lab(effects=silent)
            a.w32(0x606487C, int(demo))
            a.w32(P + 0x310, seed)
            for j, p in enumerate(history):
                a.w8(P + 0x36C + j, p)
            a.call(0x61D0, P)
            result = [a.r32(P + 0x310), a.r16(P + 0x360) - 2] + [
                a.r8(P + 0x36C + j) for j in range(4)
            ]
            if not i:
                require(result[0] == [267834847, 836760821][demo], "Draw trace")
            yield "draw", [seed, history, demo], result
    for g in range(53):
        a = lab(effects=silent)
        a.w8(S, g)
        a.call(0x1199C, P)
        yield "visible", [g], a.r16(P + 0x38A)
        for c in range(10):
            for lines in range(1, 5):
                pts = rand.randrange(100)
                level = rand.choice([249, 250, 499, 500, 749, 750, 999, 1000])
                a = lab(2, level)
                a.w8(S, g)
                a.w8(S + 1, pts)
                a.w8(P + 0x343, c)
                a.call(0x117A8, P, lines)
                yield "grade", [g, pts, level, lines, c], [a.r8(S), a.r8(S + 1)]
    # With the idle count at zero, f_2beca returns zero. The frame word
    # selects each cumulative slot in turn without stubbing the draw routine.
    full = (1 << 19) - 1
    for n in range(1970 + 200):
        mask = full if n < 1970 else rand.randrange(1, full + 1)
        a = lab(8)
        total = sum(a.r8(0x38FCC + i) for i in range(19) if mask & (1 << i))
        pick = n + 1 if n < 1970 else rand.randrange(1, total + 1)
        a.w32(P + 0x370, mask)
        a.w32(0x6060008, pick - 1)
        a.call(0x7FA0, P)
        require(a.r16(P + 0x360) & 0x2000, "Item mark")
        yield "item", [mask, pick], [a.r8(P + 0x380), a.r32(P + 0x370)]
    for level, stage, kind in [
        (99, 0, 0),
        (100, 0, 15),
        (101, 0, 15),
        (199, 1, 0),
        (200, 1, 8),
        (201, 1, 8),
    ]:
        a = lab(1, level)
        a.w32(P + 0x370, full)
        a.w32(P + 0x374, full)
        a.w8(P + 0x346, stage)
        a.call(0x60E8, P)
        require(a.r8(P + 0x380) == kind, "Normal item")
        require(a.r8(P + 0x346) == stage + (kind != 0), "Normal milestone")
    for step in range(120):
        a = lab()
        times = [3000] * 10
        fours = [2] * 10
        s9 = step != 0
        if 1 <= step <= 10:
            times[step - 1] += 901 if step <= 5 else 121
        if 11 <= step <= 20:
            fours[step - 11] = 0
        if step in [21, 22]:
            times = [3150] * 10
            times[-1] += step - 21
        if step > 22:
            times = [rand.randrange(2650, 3330) for _ in range(5)]
            for i in range(5):
                ref = sum(times) // 5 if not i else times[-1]
                times.append(ref + rand.choice([120, 121, -180]))
        total = 0
        for i, (t, n) in enumerate(zip(times, fours)):
            total += t
            a.w32(P + 0x350, total)
            a.w8(P + 0x339, 3 if n >= 2 else n)
            a.w16(P + 0x38C, i)
            a.w16(P + 0x38A, 17 if s9 else 16)
            a.call(0x11A20, P)
        yield "roll", [times, fours, s9], a.r8(P + 0x338)

    # Compare the static diagrams with real collision masks, including the
    # "extra block" pair where adding an obstruction permits a rotation.
    import json
    import subprocess

    site = Path(__file__).resolve().parents[1] / "site"
    examples = json.loads(
        subprocess.check_output(
            [
                "node",
                "--input-type=module",
                "-e",
                "import {examples} from './cases.mjs'; console.log(JSON.stringify(examples))",
            ],
            cwd=site,
        )
    )
    for index, example in enumerate(examples):
        a = lab()
        kind = {"J": 5, "I": 2}[example["piece"]]
        a.w16(P + 0x35E, kind)
        for x, y in example["blocks"]:
            a.block(4 + x, 9 - y)
        before = example["from"]
        after = example["to"]
        require(a.call(0x35F0, P, 4, 9, before) & 255 == 0, "Start must fit")
        failed = a.call(0x3A02, P, 4, 9, after) & 255

        def squares(rot, a=a, kind=kind):
            return [
                [x, y]
                for y in range(4)
                for x in range(4)
                if a.r8(0x363CC + kind * 64 + y * 16 + rot * 4 + x)
            ]

        yield (
            "kick",
            [index],
            [squares(before), squares(after), None if failed else a.r16(P + 0x364) - 4],
        )

    for rows in range(20):
        for capped in [False, True]:
            a = lab()
            for y in range(1, rows + 1):
                for x in range(1, 11):
                    if x != min(y, 20 - y):
                        a.block(x, y)
            if capped and rows:
                a.block(min(rows, 20 - rows), rows + 1)
            yield "secret", [rows, capped], a.call(0x81CC, P) & 255

    for t in [0, 12299, 12300, 12301, 18000]:
        for level in [496, 497, 499]:
            a = lab(4096, level, effects=silent)
            a.w32(P + 0x350, t)
            a.call(0x7658, P, 4)
            passed = a.r8(P + 0x3A1) == 1
            require(a.r16(P + 0x38A) == (18 if passed else 0), "Death grade")
            require(a.r16(P + 0x322) == (level + 4 if passed else 500), "Death cap")
            yield "deathGate", [t], passed

    for level in [*range(0, 1000, 100), *range(99, 1000, 100)]:
        a = lab(128, level, effects=silent)
        a.w8(P + 0x399, 23)
        for n in range(1, 15):
            a.w8(P + 0x398, n)
            a.call(0x7004, P)
            if a.r8(P + 0x398) == 0:
                break
        require(a.r8(P + 0x399) == 0, "TGM+ pattern wrap")
        yield "garbage", [level], n

    for par in [2700, 3120, 3900, 4500]:
        for delta in [-1, 0, 1, 299, 300, 301, 599, 600, 601]:
            a = lab()
            a.call(0x2190C, P, par + delta, par)
            yield "sectionMedal", [par + delta, par], a.r8(0x607CD48 + 12 + 4)

    for ticks in [0, 12300, 17939, 17940, 17941, 17999, 18000, 18001]:
        a = lab(1, 300, effects=silent)
        a.w16(P + 0x300, 1)
        a.w32(P + 0x350, ticks)
        a.call(0x5B80, P)
        yield "normalBonus", [ticks], a.r32(P + 0x330)


if __name__ == "__main__":
    import json
    import subprocess

    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("decomp", type=Path)
    args = p.parse_args()
    factory = laboratory(args.decomp.resolve())
    cases = list(scenarios(factory))
    subprocess.run(
        ["node", str(Path(__file__).resolve().parents[1] / "tests/evaluate.mjs")],
        input=json.dumps(cases),
        text=True,
        check=True,
    )
    print(len(cases), "comparisons passed")
