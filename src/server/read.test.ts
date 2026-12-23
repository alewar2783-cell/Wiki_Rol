import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  newErrorCode,
  PAGE_SIZE,
  readAllOrThrow,
  ReadError,
  readOrThrow,
  sanitizeCause,
} from "./read";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "next-url": "/w/lunaria/p/la-cueva?x=1" }),
}));

const SECRET = 'relation "paginas_ocultas_del_gm" does not exist para ana@correo.com';

beforeEach(() => vi.restoreAllMocks());

describe("readOrThrow", () => {
  test("con datos: devuelve los datos", async () => {
    const rows = [{ id: "a" }, { id: "b" }];
    await expect(readOrThrow(Promise.resolve({ data: rows, error: null }), "t")).resolves.toBe(
      rows,
    );
  });

  test("vacío (sin error): devuelve lo mismo que antes, sin avisar de nada", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(readOrThrow(Promise.resolve({ data: [], error: null }), "t")).resolves.toEqual([]);
    await expect(
      readOrThrow(Promise.resolve({ data: null, error: null }), "t"),
    ).resolves.toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  test("'no lo podés ver' se queda como una lectura vacía (no revela que existe)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const code of ["42501", "PGRST116", "PGRST301"]) {
      const read = Promise.resolve({ data: null, error: { code, message: "x" } });
      await expect(readOrThrow(read, "t")).resolves.toBeNull();
    }
    expect(log).not.toHaveBeenCalled();
  });

  test("con error: lanza ReadError con un código y lo registra sin correos ni detalle", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const read = Promise.resolve({ data: null, error: { code: "42P01", message: SECRET } });
    const thrown = await readOrThrow(read, "getWorldTree").catch((e: unknown) => e);

    expect(thrown).toBeInstanceOf(ReadError);
    const error = thrown as ReadError;
    expect(error.digest).toMatch(/^E-[2-9A-HJ-NP-Z]{6}$/);
    // el mensaje que viaja con el error no trae la causa
    expect(error.message).not.toContain("paginas_ocultas");
    expect(error.message).not.toContain("correo");

    expect(log).toHaveBeenCalledOnce();
    const line = JSON.parse(log.mock.calls[0]![0] as string);
    expect(line).toMatchObject({
      event: "read_failed",
      code: error.digest,
      route: "/w/lunaria/p/la-cueva",
      source: "getWorldTree",
      cause: { db: "42P01" },
    });
    expect(JSON.stringify(line)).not.toContain("ana@correo.com");
  });
});

describe("readAllOrThrow", () => {
  test("sigue leyendo hasta una tanda incompleta y no pierde ni repite filas", async () => {
    const rows = Array.from({ length: 2 * PAGE_SIZE + 5 }, (_, i) => i);
    const read = vi.fn((from: number, to: number) =>
      Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
    );
    expect(await readAllOrThrow(read, "lista")).toEqual(rows);
    expect(read).toHaveBeenCalledTimes(3);
  });

  test("una lista corta se lee una sola vez; una vacía o que no se puede ver, también", async () => {
    const read = vi.fn(() => Promise.resolve({ data: null, error: { code: "42501" } }));
    expect(await readAllOrThrow(read, "lista")).toEqual([]);
    expect(read).toHaveBeenCalledOnce();
  });
});

describe("helpers", () => {
  test("sanitizeCause saca correos y corta el largo", () => {
    expect(sanitizeCause("falló para a@b.com ahora")).toBe("falló para [correo] ahora");
    expect(sanitizeCause("x".repeat(500))).toHaveLength(160);
    expect(sanitizeCause(null)).toBe("");
  });

  test("los códigos son distintos entre sí", () => {
    expect(newErrorCode()).not.toBe(newErrorCode());
  });
});
