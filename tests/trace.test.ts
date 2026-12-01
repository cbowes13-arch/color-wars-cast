// @vitest-environment node
// traceLine(): each commentator line goes to Langfuse as a generation.
// Langfuse is faked here: no keys, no network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TracedLine } from "@/lib/live/report";

type Call = {
  name: string;
  attributes: Record<string, unknown>;
  options: Record<string, unknown>;
  trace: Record<string, unknown>;
  endedAt?: Date;
};
const calls: Call[] = [];
let current: Record<string, unknown> = {};

vi.mock("@langfuse/tracing", () => ({
  propagateAttributes: <T>(params: Record<string, unknown>, fn: () => T): T => {
    const before = current;
    current = { ...current, ...params };
    try {
      return fn();
    } finally {
      current = before;
    }
  },
  startObservation: (
    name: string,
    attributes: Record<string, unknown>,
    options: Record<string, unknown>,
  ) => {
    const call: Call = { name, attributes, options, trace: { ...current } };
    calls.push(call);
    return { end: (at: Date) => void (call.endedAt = at) };
  },
  createTraceId: async (seed: string) =>
    Buffer.from(seed).toString("hex").padEnd(32, "0").slice(0, 32),
}));

const { traceLine } = await import("@/lib/cast/trace");

function line(broadcastId: string, n: number, firstAudio = true): TracedLine {
  return {
    broadcastId,
    gameId: "r01-s01",
    line: n,
    kind: "play",
    energy: "HUGE",
    update: "[HUGE MOMENT, go wild] Bot 1 rips 21 squares off the gap.",
    transcript: "Oh what a swing!",
    usage: { promptTokenCount: 400, responseTokenCount: 120 },
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: firstAudio ? "2026-12-01T10:00:00.900Z" : null,
    endedAt: "2026-12-01T10:00:05.000Z",
    latencyMs: firstAudio ? 900 : null,
    audioSeconds: 4.2,
    model: "gemini-3.8-live",
    voice: "Fenrir",
    persona: "Dash",
    tokens: {
      input: 400,
      output: 120,
      total: 520,
      input_text: 300,
      input_audio: 100,
      output_text: 0,
      output_audio: 120,
      thoughts: 0,
    } as TracedLine["tokens"],
    cost: { input: 0.0003, output: 0.0014, total: 0.0017 },
  };
}

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
  vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
});
afterEach(() => vi.unstubAllEnvs());

describe("traceLine", () => {
  it("sends nothing without Langfuse keys", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    await traceLine(line("b-1", 2));
    expect(calls).toHaveLength(0);
  });

  it("sends one commentary-line generation with tokens, cost, times and metadata", async () => {
    await traceLine(line("b-1", 2));
    expect(calls).toHaveLength(1);
    const [c] = calls;
    expect(c.name).toBe("commentary-line");
    expect(c.options.asType).toBe("generation");
    expect(c.trace).toEqual({ sessionId: "b-1", traceName: "broadcast" });
    expect(c.attributes).toMatchObject({
      model: "gemini-3.8-live",
      input: line("b-1", 2).update,
      output: "Oh what a swing!",
      usageDetails: { input: 400, output: 120, total: 520 },
      costDetails: { total: 0.0017 },
      metadata: {
        gameId: "r01-s01",
        line: 2,
        energy: "HUGE",
        persona: "Dash",
        voice: "Fenrir",
        latencyMs: 900,
        audioSeconds: 4.2,
      },
    });
    const start = (c.options.startTime as Date).getTime();
    const first = (c.attributes.completionStartTime as Date).getTime();
    expect(first - start).toBe(900);
    expect(c.endedAt?.toISOString()).toBe("2026-12-01T10:00:05.000Z");
  });

  it("puts the lines of one broadcast in one trace, and a new broadcast in a new one", async () => {
    await traceLine(line("b-1", 1));
    await traceLine(line("b-1", 2));
    await traceLine(line("b-2", 1));
    const trace = (c: Call) =>
      (c.options.parentSpanContext as { traceId: string }).traceId;
    expect(trace(calls[0])).toBe(trace(calls[1]));
    expect(trace(calls[2])).not.toBe(trace(calls[0]));
  });

  it("leaves out the first-audio time when no audio came", async () => {
    await traceLine(line("b-3", 4, false));
    expect(calls[0].attributes).not.toHaveProperty("completionStartTime");
  });
});
