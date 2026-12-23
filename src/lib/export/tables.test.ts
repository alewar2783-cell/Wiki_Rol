import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXCLUDED_TABLES, EXPORT_TABLES, WORLD_ROW, exportFilterColumn } from "./tables";

// Test guardián: lee las migraciones y avisa si aparece una tabla con
// `world_id` que no está decidida (exportada o excluida a propósito).
const dir = join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(dir, f), "utf8").replace(/--.*$/gm, ""))
  .join("\n");

type Parsed = { body: string; alters: string };
const parsed = new Map<string, Parsed>();

const createRe = /create table (?:if not exists )?public\.(\w+)\s*\(/gi;
for (let m = createRe.exec(sql); m; m = createRe.exec(sql)) {
  let i = createRe.lastIndex;
  let depth = 1;
  while (depth > 0 && i < sql.length) {
    const c = sql[i++];
    if (c === "(") depth++;
    else if (c === ")") depth--;
  }
  parsed.set(m[1]!, { body: sql.slice(createRe.lastIndex, i - 1), alters: "" });
}
// Columnas agregadas después con `alter table ... add column`.
const alterRe = /alter table (?:if exists )?(?:only )?public\.(\w+)\s+([^;]+);/gi;
for (let m = alterRe.exec(sql); m; m = alterRe.exec(sql)) {
  const t = parsed.get(m[1]!);
  if (t) t.alters += `\n${m[2]}`;
}

const hasColumn = (t: Parsed, col: string): boolean =>
  new RegExp(`(^|[\\s,(])${col}\\s+[a-z]`, "im").test(t.body) ||
  new RegExp(`add column (if not exists )?${col}\\b`, "i").test(t.alters);

const worldTables = [...parsed.entries()]
  .filter(([, t]) => hasColumn(t, "world_id"))
  .map(([name]) => name);

describe("tablas de exportación", () => {
  it("el parser encuentra tablas con world_id", () => {
    expect(worldTables.length).toBeGreaterThan(50);
  });

  it("toda tabla con world_id está exportada o excluida", () => {
    const decided = new Set([...EXPORT_TABLES.map((t) => t.name), ...EXCLUDED_TABLES]);
    const missing = worldTables.filter((n) => !decided.has(n));
    expect(missing, `Tablas sin decidir: ${missing.join(", ")}`).toEqual([]);
  });

  it("ninguna tabla está exportada y excluida a la vez", () => {
    const both = EXPORT_TABLES.map((t) => t.name).filter((n) => EXCLUDED_TABLES.includes(n));
    expect(both).toEqual([]);
  });

  it("no hay tablas repetidas ni inexistentes", () => {
    const names = EXPORT_TABLES.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of [...names, ...EXCLUDED_TABLES, WORLD_ROW.name]) {
      expect(parsed.has(n), `La tabla ${n} no existe en las migraciones`).toBe(true);
    }
  });

  it("las columnas de order existen en su tabla", () => {
    for (const t of [...EXPORT_TABLES, WORLD_ROW]) {
      expect(t.order.length).toBeGreaterThan(0);
      const p = parsed.get(t.name);
      for (const col of [...t.order, ...(t.omit ?? [])]) {
        expect(p && hasColumn(p, col), `${t.name}: falta la columna ${col}`).toBe(true);
      }
    }
  });

  it("las tablas exportadas filtran por world_id", () => {
    for (const t of EXPORT_TABLES) {
      expect(exportFilterColumn(t)).toBe("world_id");
    }
    expect(exportFilterColumn(WORLD_ROW)).toBe("id");
    expect(WORLD_ROW.name).toBe("worlds");
  });

  it("EXCLUDED_TABLES es exactamente la lista acordada", () => {
    expect([...EXCLUDED_TABLES].sort()).toEqual(
      [
        "audit_log",
        "change_batches",
        "agent_connections",
        "proposals",
        "playthrough_invites",
        "notifications",
        "map_fog_events",
        "dungeon_events",
        "dungeon_player_marks",
        "roll_events",
        "live_combat_views",
        "live_combat_inputs",
        "live_combat_undos",
        "roulette_views",
        "block_search",
        "sheet_imports",
        "sheet_import_refs",
        "notion_moves",
        "notion_imports",
      ].sort(),
    );
  });

  it("no exporta perfiles ni emails", () => {
    const names = EXPORT_TABLES.map((t) => t.name);
    expect(names).not.toContain("profiles");
    for (const n of ["world_members", "participations"]) {
      const p = parsed.get(n)!;
      expect(hasColumn(p, "email")).toBe(false);
    }
  });
});
