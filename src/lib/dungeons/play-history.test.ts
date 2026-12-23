import { describe, expect, it } from "vitest";
import { dropStep, PLAY_HISTORY_LIMIT, pushStep, type PlayStep } from "./play-history";

describe("play-history", () => {
  it("al pasar el tope de PLAY_HISTORY_LIMIT olvida el más viejo", () => {
    let history: PlayStep[] = [];
    for (let i = 0; i < PLAY_HISTORY_LIMIT + 3; i++) {
      history = pushStep(history, { label: `paso ${i}` });
    }
    expect(history).toHaveLength(PLAY_HISTORY_LIMIT);
    expect(history[0]?.label).toBe("paso 3");
    expect(history.at(-1)?.label).toBe(`paso ${PLAY_HISTORY_LIMIT + 2}`);
  });

  it("dropStep quita ese paso aunque haya otro después", () => {
    const a: PlayStep = { label: "a" };
    const b: PlayStep = { label: "b" };
    const c: PlayStep = { label: "c" };
    expect(dropStep([a, b, c], b)).toEqual([a, c]);
  });
});
