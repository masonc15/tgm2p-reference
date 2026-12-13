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
            self.w8(P + 0xDE, 23)
            self.w8(P + 0xDF, 12)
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
            self.w16(GRID + 6 * (y * 12 + x), v)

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
