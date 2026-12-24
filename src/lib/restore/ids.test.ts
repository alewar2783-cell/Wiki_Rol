import { describe, expect, it } from "vitest";
import { newId, remapText } from "./ids";

const OLD = "e1d00000-0000-4000-8000-000000000001";
const NEW = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PAGE = "aaaa1111-0000-4000-8000-00000000000a";
const remap = (text: string) => remapText(text, OLD, NEW);

describe("identificadores de un mundo restaurado", () => {
  it("empiezan con los 12 dígitos del mundo nuevo y conservan los 8 últimos", () => {
    const id = newId(PAGE, OLD, NEW);
    expect(id).toMatch(/^0a1b2c3d-4e5f-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id.slice(-8)).toBe(PAGE.slice(-8));
    expect(newId(PAGE.toUpperCase(), OLD, NEW)).toBe(id);
  });

  it("dos que terminan igual siguen siendo distintos", () => {
    const ids = Array.from({ length: 2000 }, (_, i) =>
      newId(`${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000001`, OLD, NEW),
    );
    expect(new Set(ids).size).toBeGreaterThan(1998);
  });

  it("cambia todos los de un texto, también en rutas y claves", () => {
    const text = JSON.stringify({ [PAGE]: `${OLD}/${PAGE}.webp`, x: PAGE.toUpperCase() });
    const id = newId(PAGE, OLD, NEW);
    expect(JSON.parse(remap(text))).toEqual({ [id]: `${NEW}/${id}.webp`, x: id });
  });

  it("no deja ninguno viejo aunque compartan dígitos, y repetirlo no cambia nada", () => {
    const chained = `${PAGE}-1111-4000-8000-000000000002-2222-4000-8000-000000000003`;
    const out = remap(chained);
    const foreign =
      /(?!0a1b2c3d-4e5f)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    expect(out).not.toMatch(foreign);
    expect(remap(out)).toBe(out);
  });
});
