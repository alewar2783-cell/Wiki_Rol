import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { openFiles, readBackup } from "./read-backup";

const WORLD = "e1d00000-0000-4000-8000-000000000001";
const ASSET = "aaaa1111-0000-4000-8000-00000000000a";
const VERSION = "20261231190000";
const SCHEMA = {
  worlds: ["id", "name"],
  world_members: ["world_id", "user_id", "role"],
  characters: ["id", "world_id", "name", "player_user_id"],
  pages: ["id", "world_id", "title"],
  assets: ["id", "world_id", "storage_path", "thumb_path"],
};
const WEBP = strToU8("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ", true);

const manifest = {
  formatVersion: 1,
  schemaVersion: VERSION,
  exportedAt: "2026-12-23T10:00:00.000Z",
  world: { id: WORLD, slug: "eldoria" },
};
function zip(tables: Record<string, unknown>, extra: Record<string, unknown> = {}, files = {}) {
  const entries: Record<string, Uint8Array> = {
    "manifest.json": strToU8(JSON.stringify({ ...manifest, ...extra })),
    "LEEME.txt": strToU8("hola"),
    ...files,
  };
  const all = { worlds: [{ id: WORLD, name: "Eldoria" }], ...tables };
  for (const [name, rows] of Object.entries(all)) {
    entries[`datos/${name}.json`] = strToU8(typeof rows === "string" ? rows : JSON.stringify(rows));
  }
  return zipSync(entries);
}
const problem = async (bytes: Uint8Array) => {
  const read = await readBackup(bytes, SCHEMA, VERSION);
  return read.ok ? null : read.problem;
};
async function good(bytes: Uint8Array) {
  const read = await readBackup(bytes, SCHEMA, VERSION);
  if (!read.ok) throw new Error(read.problem);
  return read.backup;
}
const page = (extra: object = {}) => ({ id: ASSET, world_id: WORLD, title: "Puerto", ...extra });

describe("leer un respaldo", () => {
  it("resume lo que trae, con el mundo primero y sin lo que estaba en la papelera", async () => {
    const backup = await good(
      zip({
        characters: [
          { id: "1", world_id: WORLD, name: "Zoe", player_user_id: "u" },
          { id: "2", world_id: WORLD, name: "Ángel", player_user_id: "u" },
          { id: "3", world_id: WORLD, name: "Guardia", player_user_id: null },
        ],
        pages: [page({ deleted_at: null }), page({ deleted_at: "2026-01-01" })],
      }),
    );
    expect(backup).toMatchObject({ name: "Eldoria", worldId: WORLD, waiting: ["Ángel", "Zoe"] });
    expect(backup.tables.map(({ name, rows }) => [name, rows.length])).toEqual([
      ["worlds", 1],
      ["characters", 3],
      ["pages", 1],
    ]);
    expect(backup.source).toMatch(/^[0-9a-f]{64}$/);
  });

  it("de los miembros solo queda el GM", async () => {
    const member = (role: string) => ({ world_id: WORLD, user_id: role, role });
    const backup = await good(zip({ world_members: [member("player"), member("gm")] }));
    expect(backup.tables[1]?.rows).toEqual([member("gm")]);
  });

  it("saltea tablas y columnas que ya no existen y las nombra", async () => {
    const backup = await good(zip({ vieja: [{ a: 1 }], pages: [page({ antes: 1 })] }));
    expect(backup.skipped.sort()).toEqual(["pages.antes", "vieja"]);
    expect(backup.tables.find(({ name }) => name === "pages")?.rows).toEqual([page()]);
  });

  it("un ZIP sin versión de la base (de antes de la T9) sirve", async () => {
    expect(await problem(zip({}, { schemaVersion: undefined }))).toBeNull();
  });

  it("rechaza lo más nuevo que la app", async () => {
    expect(await problem(zip({}, { schemaVersion: "20270101000000" }))).toBe("newer");
    expect(await problem(zip({}, { formatVersion: 2 }))).toBe("newer");
  });

  it("rechaza lo que no es un respaldo", async () => {
    expect(await problem(strToU8("hola"))).toBe("notOurs");
    expect(await problem(zipSync({ "a.txt": strToU8("a") }))).toBe("notOurs");
    expect(await problem(zip({}, { world: { id: "x" } }))).toBe("notOurs");
  });

  it("rechaza filas de otro mundo, JSON roto y filas con columnas distintas", async () => {
    expect(await problem(zip({ pages: [page({ world_id: ASSET })] }))).toBe("damaged");
    expect(await problem(zip({ worlds: [{ id: ASSET, name: "Otro" }] }))).toBe("damaged");
    expect(await problem(zip({ worlds: [] }))).toBe("damaged");
    expect(await problem(zip({ pages: "[{" }))).toBe("damaged");
    expect(await problem(zip({ pages: [1] }))).toBe("damaged");
    expect(await problem(zip({ pages: [page(), page({ x: 1 })] }))).toBe("damaged");
  });

  it("solo sube archivos de una fila, de un tipo permitido y en la carpeta del mundo", async () => {
    const asset = (n: number, storage_path: string, thumb_path: string | null = null) => ({
      id: `aaaa1111-0000-4000-8000-00000000000${n}`,
      world_id: WORLD,
      storage_path,
      thumb_path,
    });
    const file = (n: number, extension: string) =>
      `archivos/aaaa1111-0000-4000-8000-00000000000${n}.${extension}`;
    const bytes = zip(
      {
        assets: [
          asset(1, `${WORLD}/uno.webp`, `${WORLD}/uno_thumb.webp`),
          asset(2, `${WORLD}/dos.html`),
          asset(3, "otro/tres.webp"),
          asset(4, `${WORLD}/../cuatro.webp`),
          asset(5, `${WORLD}/cinco.mp3`),
          asset(6, `${WORLD}/seis.webp`),
        ],
      },
      {},
      {
        [file(1, "webp")]: WEBP,
        [file(2, "html")]: strToU8("<script>"),
        [file(3, "webp")]: WEBP,
        [file(4, "webp")]: WEBP,
        [file(6, "webp")]: strToU8("<script>esto no es una imagen</script>"),
        "archivos/suelto.webp": WEBP,
      },
    );
    const backup = await good(bytes);
    expect(backup.files.map(({ entry }) => entry)).toEqual([file(1, "webp"), file(6, "webp")]);
    expect(backup.missingFiles).toBe(4);
    expect(backup.files[0]?.thumbPath).toBe(`${WORLD}/uno_thumb.webp`);
    // El que dice ser una imagen y no lo es, no sale
    expect([...openFiles(bytes, backup.files).keys()]).toEqual([file(1, "webp")]);
  });
});
