import { describe, expect, test, vi } from "vitest";
import { writeProposed } from "./proposal";

describe("writeProposed", () => {
  test("guarda el evento y cambia el estado con el id que quedó", async () => {
    const remember = vi.fn();
    const after = vi.fn(async () => null);
    const result = await writeProposed({
      write: async () => ({ ok: true, id: "e1" }),
      knownId: null,
      remember,
      after,
    });
    expect(result).toEqual({ ok: true, id: "e1" });
    expect(remember).toHaveBeenCalledWith("e1");
    expect(after).toHaveBeenCalledWith("e1");
  });

  test("al actualizar un evento que ya existía manda ese id (la base no devuelve otro)", async () => {
    const after = vi.fn(async () => null);
    await writeProposed({
      write: async () => ({ ok: true }),
      knownId: "e0",
      remember: vi.fn(),
      after,
    });
    expect(after).toHaveBeenCalledWith("e0");
  });

  test("si el evento no se guardó no toca el estado", async () => {
    const after = vi.fn(async () => null);
    const result = await writeProposed({
      write: async () => ({ ok: false, error: "mal" }),
      knownId: null,
      remember: vi.fn(),
      after,
    });
    expect(result).toEqual({ ok: false, error: "mal" });
    expect(after).not.toHaveBeenCalled();
  });

  test("si falla el estado, el error llega y el id queda recordado para no duplicar al reintentar", async () => {
    const remember = vi.fn();
    const result = await writeProposed({
      write: async () => ({ ok: true, id: "e1" }),
      knownId: null,
      remember,
      after: async () => "no se pudo",
    });
    expect(result).toEqual({ ok: false, error: "no se pudo" });
    expect(remember).toHaveBeenCalledWith("e1");
  });

  test("si no hay ningún id para enlazar, falla en vez de seguir", async () => {
    const after = vi.fn(async () => null);
    const result = await writeProposed({
      write: async () => ({ ok: true }),
      knownId: null,
      remember: vi.fn(),
      after,
    });
    expect(result.ok).toBe(false);
    expect(after).not.toHaveBeenCalled();
  });
});
