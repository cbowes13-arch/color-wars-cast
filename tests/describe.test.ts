// @vitest-environment node
// describeUpdate(): what the live commentator is told on each line.
import { describe, expect, it } from "vitest";
import { describeUpdate } from "@/lib/cast/describe";
import {
  ENERGY_TAGS,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
} from "@/lib/cast/events";
import { sampleGameData } from "@/lib/cast/game";
import { fakeGame } from "./helpers/game";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const body = (s: string) => s.replace(/^\[[^\]]*\]\s*/, "");
const opening = (s: string) => body(s).split(/\s+/).slice(0, 3).join(" ");

/** A whole broadcast of the real sample game, about every 70 turns. */
function broadcast() {
  const game = sampleGameData();
  const last = game.turns.length - 1;
  const lines: { kind: string; text: string; showScore: boolean }[] = [];
  const add = (u: ReturnType<typeof summarizeSince>, i: number) =>
    lines.push({
      kind: u.kind,
      text: describeUpdate(u, stateAt(game, i)),
      showScore: u.showScore,
    });
  add(pregameUpdate(game), 0);
  let line = 2;
  add(summarizeSince(game, 0, 0, line++), 0);
  let from = 0;
  for (let to = 70; to < last; to += 70) {
    add(summarizeSince(game, from, to, line++), to);
    from = to;
  }
  add(summarizeSince(game, from, last, line++), last);
  add(postgameUpdate(game, line), last);
  return { game, lines };
}

describe("describeUpdate", () => {
  it("starts every line of a real broadcast with its tag, names both bots and stays short", () => {
    const { game, lines } = broadcast();
    for (const { text } of lines) {
      expect(
        Object.values(ENERGY_TAGS).some((t) => text.startsWith(t + " ")),
      ).toBe(true);
      expect(words(text)).toBeLessThanOrEqual(60);
      expect(body(text)).not.toMatch(/[{}[\]]/);
      expect(text).toContain(game.red);
      expect(text).toContain(game.blue);
    }
  });

  it("never starts two lines in a row the same way", () => {
    const { lines } = broadcast();
    for (let i = 1; i < lines.length; i++)
      expect(opening(lines[i].text)).not.toBe(opening(lines[i - 1].text));
  });

  it("gives no result before the final, and the result at the end", () => {
    const { lines } = broadcast();
    for (const { kind, text } of lines) {
      if (kind === "final" || kind === "postgame") continue;
      expect(text).not.toMatch(/\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i);
    }
    expect(lines.at(-2)!.text).toMatch(
      /\bover\b|\bwins?\b|\bbeats?\b|the game/i,
    );
  });

  it("gives the score only on lines that ask for it", () => {
    const game = fakeGame(
      Array.from({ length: 200 }, (_, i) => [5 + i, 5 + Math.floor(i / 2)]),
    );
    const quiet = summarizeSince(game, 100, 120, 4);
    expect(quiet.showScore).toBe(false);
    const state = stateAt(game, 120);
    const text = describeUpdate(quiet, state);
    expect(text).not.toContain(`${state.score.red}, `);
    const scored = summarizeSince(game, 120, 140, 6);
    expect(scored.showScore).toBe(true);
    const s2 = stateAt(game, 140);
    const t2 = describeUpdate(scored, s2);
    expect(t2).toContain(String(s2.score.red));
    expect(t2).toContain(String(s2.score.blue));
  });

  it("calls a comeback with how far behind the new leader was", () => {
    const scores: [number, number][] = [];
    for (let i = 0; i < 60; i++) scores.push([5 + i, 5]);
    for (let i = 0; i < 60; i++) scores.push([65, 5 + i * 2]);
    const game = fakeGame(scores);
    const update = summarizeSince(game, 59, 118, 5);
    const text = describeUpdate(update, stateAt(game, 118));
    expect(text.startsWith(ENERGY_TAGS.HUGE)).toBe(true);
    expect(text).toContain(String(update.comeback!.behind));
  });

  it("tells a story from the running stats when nothing is new", () => {
    const game = fakeGame(
      Array.from({ length: 120 }, (_, i) => [5 + i, Math.min(5 + i, 30)]),
    );
    const update = summarizeSince(game, 110, 110, 7);
    const text = describeUpdate(update, stateAt(game, 110));
    expect(words(body(text))).toBeGreaterThan(5);
    expect(text).toContain("Ada");
    expect(text).toContain("Bo");
  });

  it("introduces both records in the pre-game show", () => {
    const game = {
      ...fakeGame([[5, 5]]),
      stakes: {
        red: { rank: 3, points: 21, w: 7, d: 0, l: 2 },
        blue: { rank: 6, points: 15, w: 5, d: 0, l: 4 },
      },
    };
    const text = describeUpdate(pregameUpdate(game), stateAt(game, 0));
    expect(text).toContain("7-0-2");
    expect(text).toContain("5-0-4");
  });

  it("prints a sample broadcast (for reading)", () => {
    const { lines } = broadcast();
    if (process.env.SHOW_CAST) for (const l of lines) console.log(l.text);
    expect(lines.length).toBeGreaterThan(10);
  });
});

describe("describeUpdate: standoffs", () => {
  /** Red climbs to 60, blue to 40, then one square flips every turn. */
  function lockedGame() {
    const scores: [number, number][] = [];
    for (let i = 0; i < 60; i++)
      scores.push([5 + i, 5 + Math.floor(i / 2) + 10]);
    for (let i = 0; i < 300; i++) scores.push(i % 2 ? [64, 44] : [63, 45]);
    return fakeGame(scores);
  }

  it("calls square trading when nothing moves, and says the leader is running out the clock", () => {
    const game = lockedGame();
    const update = summarizeSince(game, 150, 210, 4);
    const text = describeUpdate(update, stateAt(game, 210));
    expect(text.startsWith(ENERGY_TAGS[update.energy])).toBe(true);
    expect(text).toMatch(/trading|swapping|changing hands|standoff/i);
    expect(text).toContain("Ada");
    expect(text).toContain("Bo");
    expect(text).not.toMatch(/\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i);
  });

  it("varies the standoff call from line to line", () => {
    const game = lockedGame();
    const texts = [4, 5, 6, 7].map((line) =>
      describeUpdate(summarizeSince(game, 150, 210, line), stateAt(game, 210)),
    );
    for (let i = 1; i < texts.length; i++)
      expect(opening(texts[i])).not.toBe(opening(texts[i - 1]));
  });

  it("calls a side stuck trading squares while the other keeps painting", () => {
    const scores: [number, number][] = [];
    for (let i = 0; i < 60; i++) scores.push([5 + i, 5 + i]);
    for (let i = 0; i < 200; i++)
      scores.push([64 + Math.floor(i / 2), i % 2 ? 64 : 63]);
    const game = fakeGame(scores);
    const text = describeUpdate(
      summarizeSince(game, 180, 240, 4),
      stateAt(game, 240),
    );
    expect(text).toMatch(/Bo (is stuck|has gone nowhere)|going nowhere/);
    expect(text).toContain("Ada");
  });

  it("does not call a standoff when there was real action", () => {
    const game = lockedGame();
    const text = describeUpdate(
      summarizeSince(game, 0, 60, 4),
      stateAt(game, 60),
    );
    expect(text).not.toMatch(/standoff|trading one square|stuck/i);
  });
});
