import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXCLUDED_TABLES, EXPORT_TABLES, WORLD_ROW } from "./tables";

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

  it("las exportadas tienen world_id, salvo las que cuelgan de otra tabla", () => {
    const without = EXPORT_TABLES.map((t) => t.name).filter((n) => !worldTables.includes(n));
    expect(without).toEqual(["mention_aliases", "sheet_prefs", "sheet_tab_pages"]);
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
        "journal_sends",
        "sheet_sends",
        "world_restores",
        "atlas_marks",
        "atlas_maps",
        "atlas_spots",
        "atlas_roads",
        "atlas_events",
      ].sort(),
    );
  });

  // Quien agregue una tabla decide también si se restaura: la lista vive en la base (restore_world_tables).
  it("lo que se exporta es lo que se restaura", () => {
    const bodies = [
      ...sql.matchAll(
        /create (?:or replace )?function public\.restore_world_tables\(\)[\s\S]*?unnest\(array\[([^\]]+)\]/g,
      ),
    ];
    const restored = [...bodies.at(-1)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
    // Los miembros se tratan aparte: el mundo restaurado nace solo con el GM
    const exported = EXPORT_TABLES.map((t) => t.name).filter((n) => n !== "world_members");
    expect([...restored].sort()).toEqual([...exported].sort());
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
