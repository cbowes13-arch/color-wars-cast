// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// your text to the commentator, who answers it out loud.
//
// The show plan (a balanced broadcast): the stakes before the game, the big
// numbers on swings and comebacks, and a story from the running stats in the
// quiet stretches. One or two facts per line, the score only when asked for,
// and a different opening on every line (rotated by update.line).
import type { Side } from "@/lib/cast/types";
import {
  ENERGY_TAGS,
  type LiveState,
  type LiveUpdate,
} from "@/lib/cast/events";

/** Pick one of `options`, rotating with the line number. */
const pick = <T>(options: T[], line: number): T =>
  options[((line % options.length) + options.length) % options.length];

const other = (side: Side): Side => (side === "red" ? "blue" : "red");

/** The player's name for a side. */
function names(state: LiveState) {
  return { name: (side: Side) => (side === "red" ? state.red : state.blue) };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The score now, as a short sentence (both names, both numbers). */
function scoreSentence(state: LiveState, line: number): string {
  const { red, blue } = state.score;
  return pick(
    [
      `It's ${state.red} ${red}, ${state.blue} ${blue}.`,
      `On the board: ${state.red} ${red}, ${state.blue} ${blue}.`,
      `${state.red} has ${red} squares, ${state.blue} has ${blue}.`,
    ],
    line,
  );
}

/** A player's record before the game, e.g. "seed 3, 7-0-2, 21 points". */
function record(state: LiveState, side: Side): string | null {
  const s = state.stakes[side];
  return s ? `seed ${s.rank}, ${s.w}-${s.d}-${s.l}, ${s.points} points` : null;
}

function pregame(state: LiveState, line: number): string {
  const r = record(state, "red");
  const b = record(state, "blue");
  const redIntro = r ? `${state.red} (${r})` : state.red;
  const blueIntro = b ? `${state.blue} (${b})` : state.blue;
  const ranks = [state.stakes.red?.rank, state.stakes.blue?.rank];
  const stakes =
    ranks[0] && ranks[1]
      ? ranks[0] <= 3 && ranks[1] <= 3
        ? "Two of the top seeds, one board, every square counts."
        : Math.abs(ranks[0] - ranks[1]) >= 4
          ? "On paper a mismatch, but the board does not read the standings."
          : "Close in the standings, so this one matters."
      : "Every square counts.";
  return pick(
    [
      `${redIntro} takes red. ${blueIntro} takes blue. ${stakes}`,
      `On red, ${redIntro}. On blue, ${blueIntro}. ${stakes}`,
    ],
    line,
  );
}

/** The best one or two facts about what happened since the last update. */
function playFacts(update: LiveUpdate, state: LiveState): string[] {
  const { name } = names(state);
  const L = update.line;
  const facts: string[] = [];

  if (update.comeback) {
    const c = update.comeback;
    facts.push(
      pick(
        [
          `Comeback! ${name(c.side)} was ${plural(c.behind, "square")} behind ${name(other(c.side))} and now leads.`,
          `What a turnaround: ${name(c.side)} trailed ${name(other(c.side))} by ${c.behind} and has taken the lead.`,
        ],
        L,
      ),
    );
  } else if (update.leadChanges.length > 0) {
    const now = update.leadChanges[update.leadChanges.length - 1].side;
    const times = update.leadChanges.length;
    facts.push(
      pick(
        [
          `${name(now)} takes the lead from ${name(other(now))}${times > 1 ? ` after ${times} lead changes in a row` : ""}.`,
          `New leader: ${name(now)} goes in front of ${name(other(now))}${times > 1 ? `, the lead traded ${times} times` : ""}.`,
          `The lead flips to ${name(now)}, and ${name(other(now))} has to answer.`,
        ],
        L,
      ),
    );
  }

  if (update.swing) {
    const s = update.swing;
    facts.push(
      pick(
        [
          `${name(s.side)} moved the gap by ${s.amount} squares in a few turns.`,
          `A ${s.amount}-square swing for ${name(s.side)} in a handful of turns.`,
          `${name(s.side)} rips ${s.amount} squares off the gap, fast.`,
        ],
        L + 1,
      ),
    );
  }

  if (facts.length < 2 && (update.bombs > 0 || update.flipped > 0)) {
    const bits = [
      update.bombs > 0 ? `${plural(update.bombs, "bomb")} went off` : "",
      update.flipped > 0
        ? `${plural(update.flipped, "square")} changed color`
        : "",
    ].filter(Boolean);
    facts.push(
      pick(
        [
          `Chaos between ${state.red} and ${state.blue}: ${bits.join(" and ")}.`,
          `${bits.join(" and ")[0].toUpperCase()}${bits.join(" and ").slice(1)} as ${state.red} and ${state.blue} collide.`,
        ],
        L,
      ),
    );
  }

  const { red: gr, blue: gb } = update.gained;
  if (facts.length < 2 && (gr !== 0 || gb !== 0)) {
    const gapNow = state.score.red - state.score.blue;
    const gapThen = update.gapThen;
    const ahead = gapNow >= 0 ? "red" : "blue";
    const now = Math.abs(gapNow);
    const was = Math.abs(gapThen);
    const sameSide = Math.sign(gapNow) === Math.sign(gapThen);
    const gapText =
      gapNow === 0
        ? "dead level"
        : !sameSide
          ? `${name(ahead)} now in front by ${now}`
          : now === was
            ? `${name(ahead)} still up ${now}`
            : `${name(ahead)} up ${now}, ${now > was ? "stretched" : "cut"} from ${was}`;
    facts.push(
      pick(
        [
          `${state.red} adds ${gr}, ${state.blue} adds ${gb}: ${gapText}.`,
          `Since the last call, ${state.red} +${gr} and ${state.blue} +${gb}, ${gapText}.`,
          gr === gb
            ? `Step for step: ${state.red} and ${state.blue} both add ${gr}, ${gapText}.`
            : `${gr > gb ? state.red : state.blue} outpaces ${gr > gb ? state.blue : state.red}, ${Math.max(gr, gb)} to ${Math.min(gr, gb)}: ${gapText}.`,
        ],
        L,
      ),
    );
  }

  return facts;
}

/** A story from the running stats, for a stretch with nothing new. */
function story(state: LiveState, line: number): string {
  const { name } = names(state);
  const toGo = Math.max(0, state.lastTurn - state.turn);
  const stories: string[] = [];
  if (state.stalled)
    stories.push(
      `${name(state.stalled.side)} has not added a square in ${state.stalled.turns} turns while ${name(other(state.stalled.side))} keeps painting.`,
    );
  const m = state.momentum;
  if (m.red !== m.blue)
    stories.push(
      `${m.red > m.blue ? state.red : state.blue} has the momentum lately, ${Math.max(m.red, m.blue)} to ${Math.min(m.red, m.blue)} against ${m.red > m.blue ? state.blue : state.red}.`,
    );
  if (state.longestLead)
    stories.push(
      `${name(state.longestLead.side)} has led for as long as ${state.longestLead.turns} turns in a row; ${name(other(state.longestLead.side))} is hunting.`,
    );
  if (state.biggestSwing)
    stories.push(
      `The biggest swing so far: ${state.biggestSwing.amount} squares for ${name(state.biggestSwing.side)} at turn ${state.biggestSwing.turn}. ${name(other(state.biggestSwing.side))} remembers it.`,
    );
  stories.push(
    `${state.painted}% of the board is painted, ${toGo} turns to go for ${state.red} and ${state.blue}${state.leadChanges ? `, ${plural(state.leadChanges, "lead change")} so far` : ""}.`,
  );
  return pick(stories, line);
}

function resultSentence(state: LiveState, line: number): string {
  const winner = state.result?.winner;
  if (winner === "red" || winner === "blue") {
    const w = winner === "red" ? state.red : state.blue;
    const l = winner === "red" ? state.blue : state.red;
    return pick(
      [
        `It's over! ${w} wins it against ${l}.`,
        `That's the game: ${w} beats ${l}.`,
      ],
      line,
    );
  }
  if (winner === "draw")
    return `It's over, and ${state.red} and ${state.blue} finish level: a draw.`;
  return `It's over between ${state.red} and ${state.blue}.`;
}

function postgame(state: LiveState, line: number): string {
  const { name } = names(state);
  const how = state.biggestSwing
    ? `The turning point: a ${state.biggestSwing.amount}-square swing for ${name(state.biggestSwing.side)} at turn ${state.biggestSwing.turn}.`
    : state.leadChanges
      ? `The lead changed hands ${plural(state.leadChanges, "time")}.`
      : `${state.painted}% of the board ended up painted.`;
  const winner = state.result?.winner;
  const head =
    winner === "red" || winner === "blue"
      ? pick(
          [
            `Wrap-up: ${name(winner)} won it over ${name(other(winner))}.`,
            `So ${name(winner)} takes the game from ${name(other(winner))}.`,
          ],
          line,
        )
      : `Wrap-up: ${state.red} and ${state.blue} could not be split.`;
  return `${head} ${how}`;
}

/** A stretch at least this long (in turns) can be called a standoff. */
const DEADLOCK_TURNS = 20;

/**
 * Most games lock up: one square flips back and forth every turn and the
 * score bounces by one, for hundreds of turns. Two shapes, read from the
 * counts only (the update has no board):
 * - square trading: neither side moved more than a square since the last
 *   update, so the leader is happy to run out the clock;
 * - stuck: one side has not reached a new high in a while and is flat since
 *   the last update, while the other side keeps painting.
 * Returns null when the stretch had real action.
 */
function deadlock(update: LiveUpdate, state: LiveState): string | null {
  if (update.turn - update.fromTurn < DEADLOCK_TURNS) return null;
  if (update.comeback || update.swing || update.leadChanges.length) return null;
  const { name } = names(state);
  const L = update.line;
  const toGo = Math.max(0, state.lastTurn - state.turn);

  if (state.stalled) {
    const S = state.stalled.side;
    const O = other(S);
    const ahead = update.gained[O];
    if (Math.abs(update.gained[S]) <= 2 && ahead >= 5)
      return pick(
        [
          `${name(S)} is stuck, grabbing a square and losing it right back, while ${name(O)} keeps painting: ${ahead} more since the last call.`,
          `${name(S)} has gone nowhere for ${state.stalled.turns} turns, trading the same squares, and ${name(O)} keeps adding ground.`,
          `Busy but going nowhere: ${name(S)} flips a square, loses it, flips it again. Meanwhile ${name(O)} adds ${ahead} more.`,
        ],
        L,
      );
  }

  if (Math.abs(update.gained.red) > 1 || Math.abs(update.gained.blue) > 1)
    return null;
  const gap = state.score.red - state.score.blue;
  if (Math.abs(gap) < 3)
    return pick(
      [
        `Dead-even standoff: ${state.red} and ${state.blue} keep swapping the same square, and neither one will open up.`,
        `Nobody blinks. ${state.red} and ${state.blue} trade one square back and forth, ${toGo} turns to go.`,
      ],
      L,
    );
  const lead = gap > 0 ? "red" : "blue";
  const A = name(lead);
  const T = name(other(lead));
  const lock = state.stalled ? `${state.stalled.turns} turns` : "a while";
  return pick(
    [
      `${A} and ${T} are just trading one square back and forth. ${A} is up ${Math.abs(gap)} and looks happy to run out the clock, ${toGo} turns to go.`,
      `Nothing moves: the same square keeps changing hands between ${A} and ${T}, and the gap stays at ${Math.abs(gap)}.`,
      `${T} needs something new, but it is stuck swapping a square with ${A}. ${A} sits on a ${Math.abs(gap)}-square lead with ${toGo} turns left.`,
      `A standoff for ${lock} now: ${A} and ${T} trade the same ground, and every turn that ticks by helps ${A}.`,
    ],
    L,
  );
}

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  const L = update.line;
  let facts: string[];

  switch (update.kind) {
    case "pregame":
      facts = [pregame(state, L)];
      break;
    case "start": {
      // The very first update: the game is on. Later "start" updates (still
      // counted from turn 0) have real action, so they report it instead.
      const action =
        update.turn > update.fromTurn ? playFacts(update, state) : [];
      facts = action.length
        ? [`Early going: ${action[0]}`]
        : [
            pick(
              [
                `And we are under way: ${state.red} on red, ${state.blue} on blue.`,
                `The game is on! ${state.red} and ${state.blue} start painting.`,
              ],
              L,
            ),
          ];
      break;
    }
    case "final":
      facts = [resultSentence(state, L)];
      break;
    case "postgame":
      facts = [postgame(state, L)];
      break;
    default: {
      const stuck = deadlock(update, state);
      const found = stuck ? [stuck] : playFacts(update, state).slice(0, 2);
      facts = found.length ? found : [story(state, L)];
    }
  }

  const score = update.showScore ? scoreSentence(state, L) : "";
  // Two facts if they fit in the word limit, else the best one.
  for (let n = facts.length; n >= 1; n--) {
    const text = finish([...facts.slice(0, n), score], state);
    if (words(text) <= MAX_WORDS - 4)
      return `${ENERGY_TAGS[update.energy]} ${text}`;
  }
  const short = finish(
    [facts[0].split(/\s+/).slice(0, 30).join(" "), score],
    state,
  );
  return `${ENERGY_TAGS[update.energy]} ${short}`;
}

/** The tag takes 3 to 4 words, so the text gets the rest of the 60. */
const MAX_WORDS = 60;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Join the sentences, and make sure both players are named. */
function finish(parts: string[], state: LiveState): string {
  let text = parts.filter(Boolean).join(" ");
  if (!text.includes(state.red) || !text.includes(state.blue))
    text += ` ${state.red} against ${state.blue}.`;
  return text;
}
