// Local grid coordinates for six static examples. The top-left square is (0,0).
// tools/probe.py checks both outlines and the result of each rotation.
export const outlines = {
  J: [
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 2],
    ],
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [1, 2],
    ],
    [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  ],
  I: [
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ],
  ],
};

export const examples = [
  {
    title: "Center veto",
    piece: "J",
    from: 0,
    to: 1,
    blocks: [[1, 2]],
    shift: null,
    note: "Both side positions would fit. The first overlap is in the middle column, so neither gets a try.",
  },
  {
    title: "Extra block",
    piece: "J",
    from: 0,
    to: 1,
    blocks: [
      [2, 0],
      [1, 2],
    ],
    shift: -1,
    note: "Add just the upper block. The scan hits it before the center. Right still overlaps the top block, but left fits. The original center collision never vetoes the turn.",
  },
  {
    title: "Both sides fit",
    piece: "J",
    from: 1,
    to: 2,
    blocks: [[0, 1]],
    shift: 1,
    note: "The left edge hits a block. Either shift would work. The game tries right first and accepts it immediately.",
  },
  {
    title: "No space",
    piece: "J",
    from: 1,
    to: 2,
    blocks: [
      [0, 2],
      [2, 2],
    ],
    shift: null,
    note: "The outer collision allows a kick. Both tests still hit a block. There is no vertical retry.",
  },
  {
    title: "I piece",
    piece: "I",
    from: 0,
    to: 1,
    blocks: [[2, 0]],
    shift: null,
    note: "There is room one column to either side. The I piece never reaches the side tests in this routine.",
  },
  {
    title: "Clean turn",
    piece: "J",
    from: 0,
    to: 1,
    blocks: [],
    shift: 0,
    note: "The target fits at its original position, so the scan finishes without looking sideways.",
  },
];

export function secret(rows, capped) {
  // A clean staircase with a solid square over the last opening if requested.
  const count = Math.max(rows - (capped ? 0 : 1), 0);
  return count >= 19 ? 20 : count;
}

export function deathGate(ticks) {
  return ticks <= 12300;
}

export function garbage(level) {
  return 13 - Math.floor(level / 100);
}

export function sectionMedal(time, par) {
  return time < par ? 3 : time < par + 300 ? 2 : time < par + 600 ? 1 : 0;
}

export function normalBonus(ticks) {
  return Math.max(0, Math.ceil((18000 - ticks) / 60)) * 1253;
}
