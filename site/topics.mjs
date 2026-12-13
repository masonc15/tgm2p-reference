// The article copy and its evidence live together. Every C link names a file
// and inclusive line range at the revision checked by tools/audit.py.
import { decomp, revision, repo } from "./indexer.mjs";
import { grades } from "./rules.mjs";

function section(id, title, text, refs = [], aliases = "") {
  return {
    id,
    title,
    text,
    aliases,
    refs: refs.map((loc) => {
      const [file, range] = loc.split(":");
      const [start, end] = range.split("-").map(Number);
      return { file: file + ".c", start, end };
    }),
  };
}
export const table = (
  head,
  rows,
  caption = "",
) => `<div class="scroll-table" tabindex="0"><table>
  ${caption ? `<caption>${caption}</caption>` : ""}<thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
  <tbody>${rows
    .map(
      (r) =>
        `<tr><th scope="row">${r[0]}</th>${r
          .slice(1)
          .map((v) => `<td>${v}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;
const link = (id, text) => `<a href="#${id}">${text}</a>`;
const out = (url, title) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const wiki = "https://tetris.wiki/Tetris_The_Absolute_The_Grand_Master_2";
const compare = (anchor, text) => out(wiki + "#" + anchor, text);
const range = (a, b) => (a === b ? a : a + "–" + b);
export const driver =
  "https://github.com/mamedev/mame/blob/mame0289/src/mame/psikyo/psikyosh.cpp#L899-L903";

export function articles(facts) {
  const result = [];
  let group = "Gameplay";
  const topic = (id, title, summary, keywords, related, parts) =>
    result.push({ id, group, title, summary, keywords, related, parts });

  topic(
    "speed",
    "Speed & timing",
    "How fast does a piece fall, and how long do you have to move it? Pick a mode and level to see the values the game reads.",
    "gravity speed curve 20g 1g master normal doubles tgm+ ta death lock delay ARE entry DAS frames table timings G fall",
    ["movement", "levels", "clock"],
    [
      section(
        "gravity",
        "Why Master slows down at 200",
        `<p>Level 199 pulls a piece down by 144/256 of a row each tick. At 200 the rate drops back to 4/256, exactly where Master began. From there it takes just 51 levels to reach 1G. There’s another dip from 5G to 4G at 420 and 3G at 450, then a jump straight to <strong>20G at 500</strong>.</p>
<p>1G means one row per update. The program stores height and gravity with 16 fractional bits. For speeds of at least 1G it checks each whole row on the way down. A stack can stop a 20G fall after one row.</p>
<p>TGM+ has a separate gravity table with the same values as Master. Death reads Master at <code>min(level + 700, 999)</code>, putting every level on the 20G plateau.</p>`,
        ["field_81cc:53-73", "f_2f68:639-666"],
        "d_3660c d_375b0 d_37a68 d_37f1c slow down curve 199 251",
      ),
      section(
        "counters",
        "What the counters measure",
        `<p><strong>Lock</strong> starts with the piece. <strong>ARE</strong> is the entry delay before the next piece. After a line clear, the game uses the <strong>clear</strong> countdown, removes the rows, then starts <strong>line ARE</strong>. <strong>DAS</strong> is the charge threshold for repeating a held direction.</p>
<p>These are the values loaded by the routines. Counting frames from a recording adds other steps. For example, Master starts with an ARE counter of 25. The last decrement selects state 12, which selects state 1, which finally spawns the piece. Those two extra updates explain the familiar 27.</p>
<p>The level can change between calls. Master still reads a lock delay of 30 at 900, then 17 at 901. In Death the first cut is from 30 at 100 to 26 at 101. Try both sides of a boundary.</p>`,
        [
          "f_2f68:87-116",
          "f_2f68:127-195",
          "field_7004:52-70",
          "f_7f38:18-31",
          "startup_tail:408-421",
        ],
        "clear delay line are frame counting entry delay counter 900 901",
      ),
      section(
        "overrides",
        "When the table stops applying",
        `<p>The chart assumes ordinary play. The 20G modifier changes the fall step, a field flag can set the gravity lookup to ¼G, and a run that goes past 54,000 game ticks sets bit <code>0x2000</code>. That bit forces the last Master gravity and delay entries. These overrides explain why two recordings at the same level can look different.</p>`,
        [
          "startup_tail:485-498",
          "field_81cc:64-73",
          "f_2f68:108-115",
          "f_2f68:788-793",
        ],
        "15 minutes timeout modifiers",
      ),
    ],
  );

  topic(
    "movement",
    "Movement & drops",
    "A fresh press moves once. A hold builds charge. Down, Up and a fall onto a lower step affect three different counters.",
    "das delayed auto shift controls left right sonic firm hard drop soft drop lock reset zangi 20g input joystick",
    ["speed", "rotation", "score"],
    [
      section(
        "das",
        "When does a held direction repeat?",
        `<p>On the first press the game tries to move sideways and clears the charge. While you hold, it adds one per update until the threshold is reached. The <em>next</em> update tries to move again. With a threshold of 10, a clear path and no stored charge, moves happen on samples 1, 12, 13, 14…</p>
${table(
  ["Mode", "Threshold by level"],
  [
    ["Master", "14 at 0 · 8 at 500 · 6 at 900"],
    ["T.A. Death", "10 at 0 · 9 at 200 · 8 at 300 · 6 at 400"],
    ["Normal, Doubles, TGM+", "14"],
  ],
)}
<p>You can charge between pieces. The waiting state and the transition before spawn both call a smaller routine that increments while either horizontal direction is held and resets on release.</p>`,
        [
          "f_2f68:497-581",
          "f_2f68:277-283",
          "field_7004:52-60",
          "f_7f38:22-30",
        ],
        "DAS precharge autorepeat ARR",
      ),
      section(
        "drop",
        "Down and Up give different bonuses",
        `<p>Pure Down raises gravity to at least 1G and increments the soft-drop counter once per active update, even at 20G. Pure Up requests 20G, measures the possible drop in whole rows, and keeps the <strong>longest</strong> such drop for this piece. A second, shorter sonic drop adds nothing.</p>
<p>Up alone doesn’t force a lock. Both bonuses feed the ${link("score", "line-clear score")}. The game clears both counters as it starts the next active piece.</p>`,
        ["f_2f68:765-792", "f_2f68:87-99"],
        "sonic drop soft drop firm drop fast fall up down",
      ),
      section(
        "lock",
        "When lock delay resets",
        `<p>Move or turn on a flat floor and the timer keeps ticking. Descend a whole row and the game reloads it. If the new position already touches the stack, the ground check spends one tick immediately.</p>
<p>Pure Down normally sets the remaining contact time to zero. Death and levels 900+ have a guard. Locking clears a latch, and an update with Down released sets it. Keeping Down held across the transition can therefore suppress the next instant lock.</p>`,
        ["f_2f68:585-637", "f_2f68:118-124", "startup_tail:389-398"],
        "lock reset step reset manual locking stick down 900",
      ),
    ],
  );

  topic(
    "rotation",
    "Rotation & kicks",
    "The first collision decides whether the piece gets a wall kick. Adding a block can make a failed turn work.",
    "ars arika rotation system wallkick kick order floor kick center veto J L I T IRS initial rotation button A B C diagrams",
    ["movement", "field", "findings"],
    [
      section(
        "scan",
        "Why the upper block changes this turn",
        `<p>The game scans the target shape from top to bottom, left to right. If it hits the middle column first, the turn fails. An I piece also fails as soon as it hits anything.</p>
<p>For any other first hit it tests <strong>one cell right</strong>, then <strong>one cell left</strong>. Each test checks the entire shifted piece. A successful shift ends the search. A second overlap in the original position never gets a separate veto. There’s no floor kick here.</p>
<p>The big-piece path doubles the distance and treats the two middle columns as the center. Both paths mask out bit <code>0x4000</code> when testing occupied cells.</p>`,
        ["f_2f68:402-456", "f_2f68:457-492", "f_2f68:344-400"],
        "kick priority exception obstruction big mode f_3a02",
      ),
      section(
        "irs",
        "Initial rotation uses a different test",
        `<p>Hold A or C through entry for orientation +1, or B for +3, wrapping at four. A/C takes priority. The spawn routine tests that orientation <strong>in place</strong> with <code>f_35f0</code>. If blocked, it keeps the default orientation and checks for top-out. The turn counter goes up even if the initial turn was blocked.</p>
<p>During active play the program checks new presses. A successful A/C turn skips B. A failed attempt can still leave B a chance on the same update. It then checks horizontal movement and gravity, in that order.</p>`,
        ["field_51f4:490-518", "f_2f68:728-766"],
        "IRS simultaneous inputs A C B spawn rotation",
      ),
      section(
        "spawn",
        "Where the first collision happens",
        `<p>A solo piece starts with its local grid at x = 4 and y = <code>0x15FFFF</code> (just below row 22). Doubles uses x = 3 and 10. Big mode adds one to x. At 1G and above a successful spawn already applies a fall before the normal active updates begin.</p>`,
        ["field_51f4:490-501", "field_51f4:559-576"],
        "spawn position block out 20G",
      ),
    ],
  );

  topic(
    "randomizer",
    "Piece randomizer",
    "Follow one preview draw, including the random values the game generates and immediately throws away.",
    "rng seed randomizer history generator sequence drought rolls pieces tetrominoes bag next preview prng random number",
    ["rotation", "multiplayer", "findings"],
    [
      section(
        "draw",
        "Six chances can consume ten samples",
        `<p>The standard preview loop has five history checks. A miss accepts the piece immediately. A hit draws another value <em>without testing it</em>. If there’s another pass, that value is overwritten. Only the last such draw can stick.</p>
<p>In the worst case the program tests samples 1, 3, 5, 7 and 9, then keeps sample 10. That gives six possible selections. Drawing six consecutive values will leave the generator in a different state. In the alternate demo path there are six checks and up to twelve samples.</p>
<p>With seed 1 and history I, Z, S, O, all five standard checks hit. The preview becomes S and the seed becomes 267834847. The same setup on the demo path produces Z.</p>`,
        ["field_51f4:457-482", "field_85d8:203-209", "rank_tail_149b4:653-671"],
        "TGM history 6 rolls repeats duplicates fallback demo f_61d0",
      ),
      section(
        "first",
        "Why the first piece is never S, Z or O",
        `<p>Setup draws until the ID is 0, 3, 4 or 6, so an opener can be I, J, L or T. It writes Z, Z, S, S, then replaces slot zero with that opener. The first regular preview therefore sees <strong>[opener, Z, S, S]</strong>. New pieces keep entering at the front.</p>
<p>The explorer starts just before an ordinary preview draw. The starting seed for a real game depends on earlier state. A piece list by itself does not uniquely identify it.</p>`,
        ["startup_tail:301-320", "field_51f4:479-485"],
        "opener initial sequence first piece snake square",
      ),
      section(
        "bits",
        "Which bits choose a piece?",
        `<p>Advance the unsigned 32-bit seed by multiplying by <code>1103515245</code> and adding <code>12345</code>, keeping the low 32 bits. Take bits 10 through 24 and divide by seven, keeping the remainder.</p>
${table(["Remainder", "0", "1", "2", "3", "4", "5", "6"], [["Piece", "I", "Z", "S", "J", "L", "O", "T"]])}
<p>There are 32,768 possible 15-bit values. Zero gets 4,682 of them. The other remainders get 4,681 each. That tiny bias describes a raw sample before any history checks.</p>`,
        ["rand:5-13", "field_51f4:393-402", "field_51f4:465-482"],
        "LCG rand_next 0x41c64e6d modulo 7",
      ),
    ],
  );

  topic(
    "levels",
    "Levels & modes",
    "Why a piece can take you to 99 but only a line clear can get you to 100 in Master.",
    "level stop 99 998 999 sections modes TAP normal master TA death TGM+ doubles maximum cap",
    ["speed", "clock", "garbage"],
    [
      section(
        "stop",
        "Why the level stops at 99",
        `<p>At the end of entry delay the game adds one and clamps to the next section boundary minus one. For Master that gives 99, 199, 299, 399, 499, 599, 699, 799, 899 and finally <strong>998</strong>. Locking a piece without clearing a row can keep you there indefinitely.</p>
<p>A clear adds one per line before the section check. A four-line clear at 99 lands on 103. The level doesn’t snap back to 100. Normal and Doubles use 299 as the entry ceiling throughout.</p>`,
        ["field_7004:52-70", "speed_7956:79-109", "f_1199c:151-194"],
        "level stops 99 199 299 499 998 d_38f58",
      ),
      section(
        "modes",
        "What ends each mode?",
        table(
          ["Mode", "Mode bit", "Finish"],
          [
            ["Normal", "0x0001", "300, plus a time bonus"],
            ["Master", "0x0002", "999, then the credits test"],
            ["TGM+", "0x0080", "999 with rising garbage"],
            ["T.A. Death", "0x1000", "500 unless you qualify for 999"],
            ["Doubles", "0x0004", "Both players reach 300"],
          ],
        ) +
          `<p>These are player mode bits. The separate global flags select solo, versus or Doubles behavior. In particular, a single-player clear can trigger a finish that the same player level in another context would skip.</p>`,
        ["startup_tail:592-612", "field_51f4:334-382"],
        "arcade mode selection menu game modes TAP",
      ),
      section(
        "normal",
        "Normal’s five-minute bonus",
        `<p>At the finish, subtract the timer from 18,000 ticks, round the remaining time <em>up</em> to whole displayed seconds, and multiply by 1,253. Finishing at 4:59.98 still pays 1,253. From 5:00.00 on, there’s no bonus. The score caps at 999,999.</p>
<p>Use the ${link("clock?tick=17999", "clock converter at 17,999 ticks")} to step across the cutoff.</p>`,
        ["field_51f4:335-349"],
        "normal time bonus 1253 finish",
      ),
    ],
  );

  group = "Scoring & ranks";
  topic(
    "score",
    "Line-clear score",
    "Follow the points for one lock. A Bravo multiplies the speed and level bonuses along with the line-clear points.",
    "score formula points calculator bravo all clear perfect clear combo single double triple tetris soft sonic speed bonus scoring",
    ["grades", "levels", "findings"],
    [
      section(
        "formula",
        "How a clear becomes points",
        `<p>Start with the level shown just before the clear. Add the lines, divide by four and round up. Add one per soft-drop tick and two per row in the longest sonic drop. Multiply by the line count and the updated combo.</p>
<p>When that subtotal is positive, add half the final level rounded up and seven points for every active tick saved against the original lock delay. Slow play never makes the latter bonus negative. The active clock counts updates spent controlling the piece, including its fall.</p>
<p>The quarter-level term uses the raw level plus lines. The half-level term uses the capped level. A four-line clear at 998 therefore uses 1,002 for the first and 999 for the second.</p>`,
        [
          "speed_7956:79-95",
          "speed_7956:110-140",
          "startup_tail:421-429",
          "f_2f68:87-99",
        ],
        "points formula soft sonic lock speed score",
      ),
      section(
        "combo",
        "What happens to a combo on a single?",
        `<p>The score combo begins at 1. Doubles add 2, triples add 4 and four-line clears add 6. A single keeps the current value. A lock with no clear resets it to 1. A double, single, then four-line clear therefore scores with multipliers of 3, 3 and 9.</p>
<p>Grade and the CO medal track how many multi-line clears extended the chain. That’s a different number. The same three locks leave the grade combo at 2.</p>`,
        [
          "startup_tail:256-269",
          "speed_7956:79-95",
          "f_1175c:68-72",
          "f_1175c:101-107",
        ],
        "combo break multiplier chain",
      ),
      section(
        "bravo",
        "What gets multiplied by four?",
        `<p>Take a four-line clear at level 96 with a fresh combo, no drop bonuses, 20 active ticks and 30 ticks of lock delay. The line term is 25 × 4 × 7 = 700. Add 50 for level and 70 for speed. That makes 820. With an empty field it becomes <strong>3,280</strong>.</p>
<p>The row handler decides whether the field is empty after calculating the points. It passes the full award and a multiplier to the score writer. Normal also multiplies by six. Total score saturates at 999,999. The calculator reports the award before that final cap, for standard-size solo play without item effects.</p>`,
        ["field_51f4:57-67", "field_51f4:204-235", "field_51f4:166-166"],
        "all clear bravo perfect clear 3280 820",
      ),
    ],
  );

  const starts = [0, ...facts.gradeEnds.map((x) => x + 1)];
  topic(
    "grades",
    "Grade points",
    "Master keeps an internal grade and a separate point balance. A promotion can change both while the grade on screen stays put.",
    "grade recognition system internal rank levels promotion grade point calculator decay s1 s9 gm combo table GRS",
    ["roll", "score", "medals"],
    [
      section(
        "gain",
        "Round before multiplying by level",
        `<p>Use your internal grade to find the base points, then multiply by the factor for your previous multi-line clears. Round <strong>up</strong> now. Multiply that integer by 1 plus the number of complete 250-level intervals after the clear.</p>
<p>At internal grade 12, a triple after one multi-line clear is 13 × 1.5 = 19.5. The game rounds that to 20. If the clear lands at 500, the award is 60. A clear that takes the balance to 100 or more gives exactly one promotion and clears the balance. Excess points disappear.</p>
<p>The call runs before the final level cap. A last clear that reaches a raw 1,000 can use a multiplier of five even though the level ends at 999.</p>`,
        ["f_1175c:61-107", "speed_7956:79-117"],
        "rounding level tier 250 500 750 1000",
      ),
      section(
        "display",
        "Which internal grades show S9?",
        `<p>Internal grade 31 is the first to show S9. The display has fewer steps than the internal ladder. Moving from 9 to 10 internally, for instance, leaves a 2 on the screen. M and GM come from separate checks.</p>
${table(
  ["Display", "Internal", "Display", "Internal"],
  grades
    .slice(0, 9)
    .map((g, i) => [
      g,
      range(starts[i], facts.gradeEnds[i]),
      grades[i + 9],
      i === 8 ? "31+" : range(starts[i + 9], facts.gradeEnds[i + 9]),
    ]),
)}`,
        ["f_1199c:56-70"],
        "visible rank grade mapping display ladder S9 S1 d_3af9f",
      ),
      section(
        "decay",
        "When points decay",
        `<p>Decay runs during active piece control with a positive balance and a score combo of 1 or less. A higher combo pauses the counter. Reaching the delay removes one point and restarts the counter. Promotion also clears it. Each row gives base points by clear size and the number of eligible ticks per lost point.</p>
${table(
  ["Internal", "1", "2", "3", "4", "Decay"],
  facts.points
    .slice(0, -1)
    .map(([g, ...vals], i) => [range(g, facts.points[i + 1][0] - 1), ...vals]),
)}
<p>The lookup clamps at 51. At that index the bytes overlap the next table and read as 10 in all five columns. You can try this as a synthetic input in the calculator.</p>`,
        ["f_2f68:691-696", "f_1175c:81-98", "f_1175c:109-126"],
        "decay rate base table d_3ae78",
      ),
      section(
        "chain",
        "Grade combo factors",
        `<p>Count earlier doubles, triples and four-line clears in the current chain. Singles preserve that count. An empty lock resets it. The current clear uses the old count, then updates the chain.</p>
${table(
  ["Prior", "Single", "Double", "Triple", "Four"],
  facts.factors.map((row, i) => [i, ...row.map((x) => "×" + x.toFixed(1))]),
)}
<p>The zero in the bottom right is the value the program actually reads. See ${link("findings/overlap", "where the tenth row ends")}. The calculator stops at nine prior extensions. The routine does not clamp that index here, so extending the table by repeating its final row would invent values.</p>`,
        ["f_1175c:68-107"],
        "combo multiplier factors 10th row zero d_3af77",
      ),
    ],
  );

  topic(
    "roll",
    "M-Roll checker",
    "Enter ten section times and four-line clears to see which requirements you met for the invisible credits in Master.",
    "m roll mroll gm grand master requirements invisible staff credit roll fading roll section time splits tetris flags S9 8:45 999 green orange line qualification",
    ["grades", "clock", "medals"],
    [
      section(
        "sections",
        "What the game checks at each section",
        `<p>Each of the first five sections needs at least two four-line clears and must take at most 1:05.00. Sections starting at 500, 600, 700 and 800 each need one four-line clear. The final section needs none.</p>
<p>For 500–599, average the first five durations in ticks, round down and add 120 ticks. For every subsequent section, including the last, the limit is the <em>previous</em> section plus 120 ticks. Equality passes. A fast previous section can make the next one much harder.</p>
<p>At the end you need S9 and a total of 8:45.00 or faster. The game subtracts successive cumulative clock values to get section durations. Enter durations here, not the running clock.</p>`,
        ["f_1175c:73-80", "f_1199c:92-128", "f_1199c:129-148"],
        "torikan time 65 seconds two tetrises splits 999",
      ),
      section(
        "mask",
        "Why 45 seconds isn’t a final cutoff",
        `<p>The game tracks seven flags. Standard Master tests the mask <code>0x75</code>. It records an extra flag for reaching 500 within six minutes and another for a last section of 45 seconds or less. Neither flag is in that mask.</p>
${table(
  ["Bit", "Condition", "Required"],
  [
    ["0x01", "First section ≤ 1:05", "Yes"],
    ["0x02", "Through 500 ≤ 6:00", "No"],
    ["0x04", "Total ≤ 8:45", "Yes"],
    ["0x08", "Last section ≤ 0:45", "No"],
    ["0x10", "Every section time passes", "Yes"],
    ["0x20", "Enough four-line clears", "Yes"],
    ["0x40", "S9 at the finish", "Yes"],
  ],
)}
<p>The time and four-line flags start set. A missed check clears its bit for the rest of the run. Ten 50-second sections can finish with <code>0x77</code> and qualify.</p>`,
        ["startup_tail:293-300", "f_1199c:94-146", "task_2261c:160-185"],
        "flags 0x75 117 eligibility mask invisible roll cutoff",
      ),
      section(
        "finish",
        "M, green GM and orange GM",
        `<p>In the qualified roll, topping out while the task counter is at or below 3,700 awards M. Surviving past that check awards GM. The program retains the extra result bit if at least 32 lines were cleared during the roll. That’s the orange underline. Fewer lines give green.</p>
<p>The cell writer picks a timer of 3 for the qualifying mask and 300 otherwise. The renderer decrements it, fades the last few steps and suppresses the cell at zero. Invisible cells can still block a piece.</p><p>${compare("Credit_roll", "Community names for the roll outcomes")}</p>`,
        [
          "task_2261c:160-194",
          "field_51f4:204-212",
          "piece_44d4:44-88",
          "draw_163fc:313-328",
        ],
        "survival GM M 32 lines green orange fading invisible",
      ),
    ],
  );

  const m = facts.medals;
  topic(
    "medals",
    "Medals",
    "Look up all six medals in Master and T.A. Death. The boundary matters most for section time and recovery.",
    "medals awards bronze silver gold AC ST SK RE RO CO all clear bravo section time skill recovery rotations combo",
    ["score", "grades", "secret"],
    [
      section(
        "table",
        "Bronze, silver and gold",
        table(
          ["Medal", "Bronze", "Silver", "Gold"],
          [
            ["AC · All clear", 1, 2, 3],
            ["ST · Section time", "< par + 10s", "< par + 5s", "< par"],
            ["SK · Master", ...m.skill],
            ["SK · Death", ...m.skill.map((v) => v >> 1)],
            ["RE · Recovery", ...m.recovery],
            ["RO · Checkpoint", ...m.rotation],
            ["CO · Combo", ...m.combo],
            ["SK · Big", ...m.skillBig],
            ["CO · Big", ...m.comboBig],
          ],
        ) +
          `<p>SK counts four-line clears. Death halves the standard thresholds with integer division, so 35 becomes 17. CO counts combo extensions. Doubles or better advance it, a single preserves it, and no clear breaks it. Big mode has its own SK and CO tables.</p>`,
        [
          "medal:76-84",
          "medal_skills_217a2:56-74",
          "medal_tail:74-92",
          "f_1175c:68-80",
          "f_1175c:101-107",
        ],
        "threshold table medals SK skill CO AC big",
      ),
      section(
        "st",
        "A tie with the section record earns silver",
        `<p>ST compares against the recorded time for this mode and section. Exactly par gives silver. Exactly five seconds over gives bronze. Exactly ten over gives nothing. Gold replaces the stored time in ordinary Master or Death.</p>`,
        ["medal:52-74", "f_1199c:160-169"],
        "ST gold silver bronze par time tie",
      ),
      section(
        "re",
        "Recovery starts at exactly 150",
        `<p>Reach <strong>150 or more</strong> occupied cells to arm the check. Drop to <strong>70 or fewer</strong> to record one recovery and disarm it. Climbing back to 150 is required for the next one. The scan counts only rows 1–20, columns 1–10 and the low four bits of each cell.</p>`,
        ["field_51f4:265-282", "f_11e98:18-29", "medal:86-105"],
        "RE recovery stack 150 blocks 70 cells",
      ),
      section(
        "ro",
        "You can skip a rotation medal",
        `<p>At each checkpoint the game compares rotations × 10 divided by pieces, rounded down, with 12. Six turns in five pieces pass. It counts at most four turns on one piece. Totals reset after each test even if you miss it.</p>
<p>The award comes from the checkpoint number. Miss the first check but meet the second and you can jump straight to silver. ${link("rotation/irs", "Buffered initial turns")} can contribute even if the requested orientation was blocked.</p>`,
        ["medal:107-129", "field_51f4:503-516"],
        "RO rotation ratio 1.2 IRS",
      ),
    ],
  );

  topic(
    "secret",
    "Secret grade",
    "Build the staircase from the bottom left. The hole at the top needs a roof too.",
    "secret grade grand master staircase chevron zigzag hole pattern GM easter egg hidden",
    ["field", "medals", "rotation"],
    [
      section(
        "holes",
        "Which rows count?",
        `<p>Number the bottom row 1. It needs a single gap in column 1. On each new row move the gap one space to the right, reaching column 10 on row 10. Then come back left to column 1 on row 19.</p>
<p>The scan stops at a row with the wrong number of gaps or a gap in the wrong column. A correct gap scores only if the cell directly above it is occupied. In the middle of a clean staircase, the next row provides that cover automatically.</p>`,
        ["field_hole_81cc:18-37"],
        "holes covered gaps roof bottom row",
      ),
      section(
        "result",
        "Why the counter skips 19",
        `<p>The program promotes a count of at least 19 to 20 before returning it. An uncovered nineteenth gap leaves 18. Cover that final gap to get 20. The end screen checks for at least five and uses the count minus one as the graphic index, with a separate branch for Doubles.</p>
<p>The diagram shows the routine’s numerical result on an idealized field. The check runs when the loss sequence starts.</p>`,
        ["field_hole_81cc:36-40", "f_2f68:203-216", "field_7004:72-94"],
        "secret GM 19 20 loss screen",
      ),
    ],
  );

  group = "Arcade";
  topic(
    "clock",
    "Clock & torikan",
    "The game shows 3:25.00 at exactly 12,300 ticks. That last tick still earns M in T.A. Death.",
    "arcade clock timer game time conversion calculator frames fps Hz MAME torikan cutoff time attack TA death level 500 GM 3:25",
    ["levels", "roll", "speed"],
    [
      section(
        "death",
        "What happens at Death 500?",
        `<p>On a clear that reaches or crosses level 500, the program checks whether the timer is <strong>at most 12,300</strong>. Pass and it sets the qualification byte, awards M and allows the climb to 999. Miss it by one tick and the level caps at 500. A qualifying run that reaches 999 earns GM.</p>
<p>The clock check happens inside the scoring routine, before the section closes. Waiting for the line animation to finish before reading the clock can give the wrong answer.</p>`,
        ["speed_7956:95-109", "speed_7956:119-126", "field_51f4:363-374"],
        "torikan time limit death M GM 500 3:25.00 0x300c",
      ),
      section(
        "display",
        "Why you never see .99",
        `<p>The timer advances in ticks. The display divides by 3,600 for minutes, then by 60 for seconds. It converts the remaining ticks to hundredths by multiplying by 100 and dividing by 60, discarding the fraction.</p>
<p>Within a second the first values are .00, .01, .03, .05, .06 and .08. Tick 59 shows .98. The next tick shows .00. The ${link("roll", "section checker")} rejects times the display cannot produce.</p>`,
        ["time_18708:29-48", "startup_tail:475-498"],
        "hundredths rounding timer 60 fps time conversion",
      ),
      section(
        "rate",
        "Game time and real time",
        `<p>The clock above also estimates elapsed time assuming one counted tick per refresh. The Psikyo driver in MAME uses a 57.272727 MHz oscillator divided by eight, with 443 × 262 clocks per frame. That works out to about 61.68 Hz. Under those assumptions 3:25.00 takes about 199.4 real seconds.</p>
<p>The estimate skips pauses, stalls and states where the game stops counting. It’s a conversion from the driver settings, not a measurement of a particular cabinet.</p>
<p>${out(driver.replace("L899-L903", "L350"), "Oscillator")} · ${out(driver, "Screen timing")} · ${out(driver.replace("L899-L903", "L1420"), "PLUS driver selection")}</p>`,
        ["main_loop:12-31", "startup_tail:475-498"],
        "wall clock speed MAME fps 61.68 Hz psikyosh refresh",
      ),
    ],
  );

  topic(
    "garbage",
    "Rising garbage",
    "TGM+ keeps a count of pieces that clear nothing. Ten sections share a repeating 24-row pattern.",
    "TGM+ plus mode garbage lines rising rows hole pattern counter nonclear pieces dig",
    ["levels", "multiplayer", "speed"],
    [
      section(
        "threshold",
        "How many pieces until the next row?",
        `<p>A lock with no rows to remove increments the counter. A line clear skips the increment and leaves the count in place. During the wait for a new piece, the game compares the count with the current level’s threshold. Crossing a section can make a row due even without another empty placement.</p>
${table(
  ["Level", "No-clear locks", "Level", "No-clear locks"],
  Array.from({ length: 5 }, (_, i) => [
    range(100 * i, 100 * i + 99),
    13 - i,
    range(500 + 100 * i, 599 + 100 * i),
    8 - i,
  ]),
)}`,
        [
          "field_51f4:168-173",
          "field_51f4:254-264",
          "field_7004:29-41",
          "field_7004:52-57",
        ],
        "TGM+ threshold no line 13 4",
      ),
      section(
        "pattern",
        "Is the new row random?",
        `<p>No. The game copies rows upward from the top down, then reads ten occupancy values for the new bottom row. Occupied cells receive value 9. The pattern index advances modulo 24 and the no-clear counter returns to zero. A random piece draw never enters this path.</p>`,
        ["field_7004:40-51"],
        "garbage row pattern cycle d_3a7cd",
      ),
    ],
  );

  topic(
    "items",
    "Item draws",
    "Which item does a number select? Trace all 19 choices and see how the ranges change as the game removes items.",
    "item block effects items laser block x ray hard block mirror block free fall del even dark block shot gun 180 field roll roll exchange trans form death block nega field color block special item mode bag weights probability d_38fcc",
    ["multiplayer", "randomizer", "field"],
    [
      section(
        "weights",
        "How the draw works",
        `<p>The ordinary item routine copies 19 weights, zeros the unavailable ones and sums what’s left. It combines a random value with the frame counter, takes the remainder against that sum and adds one. The first running total that reaches the pick wins.</p>
<p>The full table contains <strong>1,970 slots</strong>. Death Block occupies 1–50 and Nega Field takes only 51. Each weight is a count of slots. The random input and frame counter can affect the actual frequency in play. The demo has a special path that can bypass this calculation.</p>
<p>The picker marks a preview and clears the corresponding bit in the remaining set. In Item mode the game can refill all 19 bits once the set empties. The table above illustrates a single ordinary draw, with at least one item available.</p>
<p>${compare("Items", "Community item names and effects")}</p>`,
        [
          "item_8164:23-69",
          "f_2bc64:183-198",
          "field_51f4:403-425",
          "field_51f4:479-488",
        ],
        "weights item bag chances d_38fcc",
      ),
      section(
        "normal",
        "Normal’s two guaranteed items",
        `<p>The first two milestones take a separate path. Once the level reaches 100, the preview gets Free Fall (ID 15). The next milestone at 200 selects Del Even (ID 8). The program checks whether the level has reached the threshold, so jumping over 100 with a multi-line clear still works.</p>
<p>Free Fall fills holes column by column, taking the next occupied cell above each gap. Del Even finds the top occupied row and steps down two rows at a time. Which rows it touches depends on the height of the stack.</p>`,
        ["field_51f4:409-426", "item_1c708:144-172", "item_1ba20:89-130"],
        "normal items free fall delete even level 100 level 200",
      ),
      section(
        "trigger",
        "When does an item activate?",
        `<p>The item counter advances with spawns, up to 20, while the effect byte is clear. An incoming item piece resets it. On lock, the game stamps flag <code>0x2000</code> and the effect ID into the cells.</p>
<p>When a line containing one of those cells clears, the scan records the task ID and its position. The clear handler zeroes the ordinary points for an item task. After collapse, the game allocates an effect and uses the one-based ID to choose its handler. That’s where the links in the table come from.</p>`,
        [
          "field_51f4:450-458",
          "piece_44d4:75-89",
          "field_51f4:80-112",
          "field_51f4:204-224",
          "field_51f4:383-391",
          "playfield_1913c:55-71",
        ],
        "activate powerup item task d_3b460",
      ),
      section(
        "hard",
        "Why a Hard Block can survive a completed row",
        `<p>When the scan sees bit <code>0x400</code>, it removes that row from the collapse mask. The hard cell loses its special bits while ordinary neighbors disappear. The scoring path already saw the full row before the mask changed.</p>`,
        ["item_1e480:32-67", "field_51f4:88-109", "field_51f4:193-220"],
        "hard block two hits",
      ),
    ],
  );

  topic(
    "multiplayer",
    "Versus & Doubles",
    "Versus sends rows between two fields. Doubles shares a wider field and a random number stream.",
    "double doubles versus vs multiplayer co op coop 2p shared field garbage attacks player two items",
    ["randomizer", "garbage", "field"],
    [
      section(
        "versus",
        "What gets sent in Versus?",
        `<p>In the ordinary Versus path the row scan takes a copy of the cleared rows. The receiving queue holds at most eight rows. The game adds to the count only if more than one row remains after the cap and no item task is active.</p>
<p>Clearing multiple rows with a Bravo duplicates that segment before the limit is applied. If six rows are already queued, a four-line clear can add only two. If seven are queued, the one remaining slot fails the “more than one” check.</p>`,
        ["field_51f4:114-155", "field_51f4:176-203", "field_51f4:221-253"],
        "VS attack cap 8 garbage double bravo",
      ),
      section(
        "rise",
        "When queued rows appear",
        `<p>At the transition before spawn, a nonempty queue can divert the next state to the rise handler. Two item codes, 18 and 19, bypass that branch. The handler shifts the field up, inserts the low four bits of the first queued row and moves the remaining rows forward.</p>`,
        ["f_7f38:18-31", "field_51f4:644-682"],
        "rise garbage incoming queue",
      ),
      section(
        "doubles",
        "Why one player can change the other preview",
        `<p>Doubles gives both players the same cell buffer, with 14 playable columns. The two spawn grids start at x = 3 and x = 10. Player two’s piece sampler advances the partner’s seed. Each player still checks a separate history, so drawing at different times can change the other player’s future sequence.</p>
<p>The line-clear counter loads 1. During collapse the game checks whether the other active piece overlaps the field and can move it down one row. Both players must reach 300 to finish.</p>`,
        [
          "startup_tail:321-350",
          "field_51f4:393-402",
          "field_51f4:490-501",
          "f_2f68:148-152",
          "field_51f4:317-333",
          "field_51f4:374-382",
        ],
        "doubles coop 14 columns shared seed",
      ),
    ],
  );

  topic(
    "field",
    "Field & game loop",
    "Trace a piece from the frame dispatcher to the grid. The game keeps held inputs, new presses and field state separate.",
    "SH2 frame loop state machine field grid input sequence RAM replay game update dispatcher main loop cell bit flags ghost guide shadow",
    ["rotation", "speed", "functions"],
    [
      section(
        "states",
        "One piece through the dispatcher",
        `<p>The outer loop waits for a frame, advances a global seed and runs the current top-level handler. The player dispatcher takes a smaller step. Here’s the usual solo path.</p>
${table(
  ["State", "Work this update", "Routine"],
  [
    ["1", "Spawn and test initial rotation", "f_61d0"],
    ["2", "Count active time and process controls", "f_4044"],
    ["3", "Stamp the piece and check rows", "f_44d4 · f_57d4"],
    ["4", "Wait, then collapse cleared rows", "f_5b80"],
    ["5", "Wait for entry and add a level", "f_7264"],
    ["12", "Choose spawn or a garbage rise", "f_7f38"],
  ],
)}
<p>A lock with no clear skips state 4. In state 2, rotation runs before sideways movement, which runs before the fall and contact checks.</p>`,
        [
          "main_loop:12-31",
          "startup_tail:389-447",
          "f_2f68:728-793",
          "field_51f4:254-264",
        ],
        "states per frame update order dispatcher f_1914",
      ),
      section(
        "input",
        "Held buttons and new presses",
        `<p>The replay input path supplies one byte per player. Each pressed mask comes from the current byte with last update’s bits removed. A held button therefore produces a new press only once. The program saves the current byte for the next comparison.</p>
<p>Spawn looks at the held byte. Active rotation looks at new presses. Holding rotation can give you IRS without spinning the piece on every update.</p>`,
        ["frame_2b4e8:203-225", "field_51f4:503-516", "f_2f68:728-759"],
        "replay inputs edge g_606475a g_606475e",
      ),
      section(
        "cells",
        "Why the same board can count as empty in different ways",
        `<p>Solo uses a 12 × 22 array around a 10 × 20 playfield. Row zero is the floor. Columns zero and eleven are walls. Each cell occupies six bytes.</p>
<p>Collision and Bravo ignore bit <code>0x4000</code> alone. The medal count looks only at the low four bits. The secret-grade scan checks the entire flags word for zero. A cell with only <code>0x4000</code> set would therefore count as occupied for the staircase and empty for the other two checks.</p>`,
        [
          "startup_tail:321-350",
          "field_hole_81cc:3-7",
          "f_2f68:379-399",
          "field_51f4:57-67",
          "f_11e98:18-29",
          "field_hole_81cc:22-35",
        ],
        "collision flags grid cell occupancy height width",
      ),
      section(
        "ghost",
        "Where the landing guide goes at 100",
        `<p>The drawing pass suppresses the guide call at level 100 and above unless mode bit <code>0x400</code> or <code>0x08</code> is set. The active-piece drawing calls still run. The guide can disappear without a change in collision or gravity.</p>`,
        ["startup_tail:899-915", "f_2f68:87-96"],
        "ghost shadow guide sonic landing projection 100",
      ),
    ],
  );

  topic(
    "debug",
    "Free Play code",
    "A 16-press sequence on the title screen unlocks debug controls. In Master, one shortcut jumps straight to level 899.",
    "freeplay free play debug cheat codes title screen secret commands 899 level skip start buttons coin mode test menu maintenance",
    ["field", "roll", "findings"],
    [
      section(
        "sequence",
        "The two-player sequence",
        `<p>Set <strong>Coin Mode</strong> to <strong>Free Play</strong> in Game Setting. At the title screen, tap these buttons in order. The numbers match MAME’s Button 1, Button 2 and Button 3. Release each button before pressing it again.</p>
    ${table(
      ["Presses", "Player", "Buttons"],
      [
        ["1–4", "P1", "3  ·  3  ·  1  ·  3"],
        ["5–8", "P2", "1  ·  1  ·  3  ·  1"],
        ["9–10", "P1", "2  ·  2"],
        ["11–13", "P2", "2  ·  2  ·  3"],
        ["14–15", "P1", "1  ·  3"],
        ["16", "P2", "3"],
      ],
    )}
    <p>The title loop checks newly pressed bits. An incorrect press resets the index. Idle frames leave it alone. A completed sequence sets <code>g_607cf0c</code> to 1 and requests sound 36.</p>
    <p>${out(driver.replace("L899-L903", "L630-L645"), "MAME player and button assignments")}</p>`,
        [
          "rank_tail_149b4:540-558",
          "code_23828:13-39",
          "input_2d2bc:80-87",
          "settings_reset_9c0c:777-785",
          "settings_reset_9c0c:924-932",
          "settings_reset_9c0c:958-964",
        ],
        "cheat code button sequence title 16 debug d_3b5d8",
      ),
      section(
        "controls",
        "What Start does during play",
        `<p>With the code active, hold one direction and press Start while a piece is active. These are the results from the first piece of Master.</p>
    ${table(
      ["Hold", "Effect"],
      [
        ["Up", "Level 899, section index 8, roll flags 0x75"],
        ["Left", "Level 899, section index 8, roll flags 0x33"],
        ["Right", "Add 100 to the current level"],
        ["Down", "Set the ¼G gravity override bit"],
      ],
    )}
    <p>Left merges bits into the existing flags. Up replaces them. Both set a 3,600-tick reference and alter the internal grade. The Start press also toggles a separate field flag. These are debug states. Jumping to 899 doesn’t prove a run met the ordinary ${link("roll", "M-Roll conditions")}.</p>`,
        ["f_2f68:696-726", "field_81cc:62-70", "piece_44d4:45-51"],
        "debug shortcut start skip 899 100 level gravity",
      ),
      section(
        "replay",
        "How this was confirmed",
        `<p>The ${out(repo + "/blob/main/tests/title.lua", "MAME test")} uses the game’s service menu to select Free Play, then enters the sequence with normal control inputs. It reads back the index, debug flag and player state. It never writes emulator memory.</p>
    <p>With stock coin settings, the index stayed at zero. With Free Play and the last button changed, it reached 15 and reset. The correct code enabled all four shortcuts on separate runs in MAME 0.289. Physical cabinet behavior hasn’t been tested here.</p>`,
        ["settings_reset_9c0c:839-862", "code_23828:18-38"],
        "mame service mode setup test input free play",
      ),
    ],
  );

  group = "Reference";
  topic(
    "findings",
    "Code vs. guides",
    "Three places where a familiar rule leaves out a detail that matters for reproducing the arcade result.",
    "discrepancies differences wiki bugs documented undocumented quirks corrections arcade edge cases tetriswiki secrets debug unusual findings",
    ["score", "grades", "randomizer"],
    [
      section(
        "bravo",
        "The Bravo bonus reaches further",
        `<p>${compare("Scoring", "TetrisWiki’s PLUS scoring formula")} places the Bravo multiplier on the line term, before the level and speed bonuses. With level 96, four lines, a fresh combo, 20 active ticks and no drop bonus, that reading gives 700 × 4 + 50 + 70 = 2,920.</p>
<p>Running the matching row handler on a field with four full rows gives <strong>3,280</strong>. Leave one extra block and it gives 820. The difference comes from applying ×4 after all three terms are added. ${link("score", "Try the same clear")}.</p>`,
        ["speed_7956:131-140", "field_51f4:221-235", "field_51f4:166-166"],
        "discrepancy all clear 2920 3280",
      ),
      section(
        "overlap",
        "The tenth four-line multiplier is zero",
        `<p>The tenth row of the ${out("https://tetris.wiki/Grade_Recognition_System#Points_formula", "community grade table")} lists ×1 for a four-line clear. The compiled game reads a zero in the corresponding test.</p>
<p>The rows are four bytes wide. The address for nine prior extensions and four lines is <code>0x3AF77 + 9 × 4 + 4</code>. That lands on <code>0x3AF9F</code>, the first display threshold, which is zero. The grade routine leaves the points unchanged. The ordinary score can still go up.</p>
<p>This result comes from an isolated state supplied directly to the routine. It doesn’t establish how often the situation can arise in play, or whether the overlap was intentional. ${link("grades?internal=12&lines=4&combo=9", "Inspect the calculation")}.</p>`,
        ["f_1175c:38-39", "f_1175c:81-98", "f_1199c:56-70"],
        "grade multiplier bug zero index overflow",
      ),
      section(
        "samples",
        "Six rolls and ten state changes",
        `<p>${out("https://tetris.wiki/TGM_randomizer", "The six-try description")} is useful when discussing the chance of repeats. For a deterministic replay you also need to preserve discarded draws. A history hit advances the generator twice. Five consecutive history hits can consume ten values, with only the final extra value retained.</p>
<p>${link("randomizer", "Trace seed 1")} to see a perfectly usable L discarded midway through the search.</p>`,
        ["field_51f4:461-482", "rand:5-13"],
        "RNG six rolls discarded samples mismatch",
      ),
    ],
  );

  topic(
    "functions",
    "Function index",
    "Find any of the 731 matched functions by name, C file, ROM offset or SH-2 runtime address.",
    "symbols source code decomp github lookup file ROM RAM address SH2 index C reverse engineering disassembly functions",
    ["field", "about"],
    [
      section(
        "addresses",
        "How addresses map to the source",
        `<p>Use hexadecimal, with or without <code>0x</code>. For example, <code>f_3c88</code>, <code>0x3C88</code> and <code>0x06003508</code> refer to the same movement routine. An address inside a function resolves to its starting line.</p>
<p>The boot code starts at ROM 0x400. ROM 0x780 through 0x313FB is mapped from RAM 0x06000000. Subtract 0x780 from a ROM offset and add that base to convert. The two-byte gap at 0x1DC76–0x1DC77 has no function. A few compiler helpers share a C definition with another entry point.</p>
<p>${out(decomp + "/blob/" + revision + "/tools/difftest/sh2emu.py#L28-L33", "Address mapping in the decomp test harness")}</p>`,
        ["boot:261-301"],
        "offset conversion relocations gap ram",
      ),
    ],
  );

  topic(
    "about",
    "About this guide",
    "A player’s guide to the code in Tetris: The Absolute – The Grand Master 2 PLUS, the 2000 arcade game often called TAP.",
    "about TGM2+ TAP Arika technical reference decompilation accuracy revision tests hardware limitations citations methodology sources",
    ["findings", "functions", "speed"],
    [
      section(
        "use",
        "Start with a question",
        `<p>Why can an extra block make a rotation possible? ${link("rotation?example=1", "See the J-piece example")}. Is a 50-second last section too slow for GM? ${link("roll", "Check a set of splits")}. To find the code behind an observation, search for a term like <strong>IRS</strong>, a function like <strong>f_61d0</strong> or a hexadecimal address.</p>
<p>Each source link opens a specific line range of the public C decompilation. The copy button includes the current calculator inputs in the link. All calculations and searches run in your browser.</p>`,
      ),
      section(
        "source",
        "Which revision is this?",
        `<p>This edition follows the arcade PLUS program at ${out(decomp + "/tree/" + revision, "masonc15/tgm2p-decomp · " + revision.slice(0, 8))}. The verified build matches both program ROMs byte for byte. The report covers 200,698 bytes of code, 731 functions and 165 compilation units.</p>
<p>The C names describe reconstructed source. Names such as <code>f_3a02</code> use ROM offsets. Others, like <code>medal_ro</code>, describe the work a function does. The guide supplies its own diagrams and explanations. No ROM images or program binaries are included.</p>`,
      ),
      section(
        "checks",
        "How the examples were checked",
        `<p>The source audit checks the linked image, both program ROMs, the matching report, symbol locations and lookup tables. A second test runs the original SH-2 routines in the decomp project’s instruction interpreter and compares their results with the same JavaScript functions used here.</p>
<p>There are 9,000 comparisons, including every selectable level in the speed chart, all six rotation diagrams, boundary times, synthetic clears, item draws and seed traces. Some cases construct states that may be unusual or unreachable in normal play. The tests skip certain sound and visual calls. They do not simulate a full credit or measure input latency on a cabinet. A separate MAME test checks the Free Play code from the title screen through the first active piece.</p>
<p>${out(repo + "#verification", "Reproduce the checks")} · ${out(repo + "/issues", "Report a discrepancy")}</p>`,
      ),
      section(
        "scope",
        "A note on terminology",
        `<p>Community names such as ARE, IRS and M-Roll make it easier to compare the code with a recording. The ${out(wiki, "TetrisWiki game guide")} covers play and strategy. This reference focuses on what individual routines test and write. The original non-PLUS revision and later games have different rules.</p>
<p>An independent technical reference. Game and product names belong to their respective owners.</p>`,
      ),
    ],
  );
  return result;
}
