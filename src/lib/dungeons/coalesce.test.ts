import { afterEach, describe, expect, it, vi } from "vitest";
import { coalesce } from "./coalesce";

afterEach(() => {
  vi.useRealTimers();
});

describe("coalesce", () => {
  it("50 ask() seguidos corren una sola vez tras la espera", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    const c = coalesce(run, 100);

    for (let i = 0; i < 50; i++) c.ask();
    await vi.advanceTimersByTimeAsync(99);
    expect(run).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("pedidos que llegan mientras corre hacen una sola corrida más y nunca dos a la vez", async () => {
    vi.useFakeTimers();
    let active = 0;
    let maxActive = 0;
    let release!: () => void;
    const run = vi.fn(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      if (run.mock.calls.length === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      active--;
    });
    const c = coalesce(run, 50);

    c.ask();
    await vi.advanceTimersByTimeAsync(50);
    expect(run).toHaveBeenCalledTimes(1);
    expect(active).toBe(1);

    c.ask();
    await vi.advanceTimersByTimeAsync(50);
    c.ask();
    await vi.advanceTimersByTimeAsync(50);
    expect(run).toHaveBeenCalledTimes(1);
    expect(maxActive).toBe(1);

    release();
    await vi.runAllTimersAsync();
    expect(run).toHaveBeenCalledTimes(2);
    expect(maxActive).toBe(1);
    expect(active).toBe(0);
  });

  it("stop() cancela la pendiente", async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    const c = coalesce(run, 100);

    c.ask();
    c.stop();
    c.ask();
    await vi.advanceTimersByTimeAsync(500);
    expect(run).not.toHaveBeenCalled();
  });
});
