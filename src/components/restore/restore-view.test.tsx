import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Backup } from "@/lib/restore/read-backup";
import { type RestoreStage, RestoreView, type RestoreViewProps } from "./restore-view";

const backup: Backup = {
  source: "h",
  worldId: "w",
  name: "Eldoria",
  exportedAt: "2026-12-20T12:00:00.000Z",
  tables: [
    { name: "pages", rows: [{}, {}] },
    { name: "character_sheets", rows: [{}] },
  ],
  files: [],
  fileBytes: 1024,
  missingFiles: 2,
  skipped: ["vieja"],
  emptiedBlocks: 0,
  waiting: ["Aldric", "Nerya"],
};
const pending = {
  worldId: "n",
  name: "Eldoria (restaurado)",
  source: "h",
  loaded: {},
  step: 0,
  createdAt: "2026-12-22T12:00:00.000Z",
};
const nothing = () => {};
const html = (stage: RestoreStage, extra: Partial<RestoreViewProps> = {}) =>
  renderToStaticMarkup(
    <RestoreView
      stage={stage}
      pending={null}
      usedBytes={0}
      totalBytes={1024 ** 3}
      own={false}
      message={null}
      discarding={false}
      onFile={nothing}
      onStart={nothing}
      onCancel={nothing}
      onReset={nothing}
      onDiscard={nothing}
      {...extra}
    />,
  );

describe("pantalla de restaurar", () => {
  it("antes de crear nada dice qué trae, qué falta y cuánto lugar queda", () => {
    const out = html({ kind: "summary", backup });
    for (const text of [
      "20 de diciembre de 2026",
      "2 páginas, 1 ficha, 0 archivos (1 KB)",
      "1 GB de 1 GB",
      "Faltan 2 archivos",
      "ya no usa: vieja",
      "Eldoria (restaurado)",
    ])
      expect(out).toContain(text);
    expect(out).not.toContain("no entran");
  });

  it("avisa si los archivos no entran", () => {
    expect(html({ kind: "summary", backup }, { usedBytes: 1024 ** 3 })).toContain("no entran");
  });

  it("si no entran en el lugar propio de un DM invitado, no deja empezar", () => {
    const own = { own: true, totalBytes: 2048 };
    expect(html({ kind: "summary", backup }, { ...own, usedBytes: 1024 })).not.toContain(
      "disabled",
    );
    const out = html({ kind: "summary", backup }, { ...own, usedBytes: 1025 });
    expect(out).toContain("no entran en tu lugar");
    expect(out).toContain("disabled");
  });

  it("con una sin terminar ofrece seguir con el mismo ZIP o descartarla", () => {
    const out = html({ kind: "choose" }, { pending });
    for (const text of [
      "Restauración sin terminar",
      "22 de diciembre",
      "el mismo ZIP",
      "Descartar",
    ])
      expect(out).toContain(text);
  });

  it("al terminar cuenta lo que no volvió y quién espera jugador", () => {
    const report = {
      removed: { blocks: 3 },
      emptied: { "sheet_fields.page_id": 1, "pages.cover": 1 },
      hidden: 1,
      missingFiles: 2,
    };
    const out = html({ kind: "done", name: "Eldoria (restaurado)", slug: "e-2", report, backup });
    for (const text of [
      "2 archivos sin subir",
      "3 de «bloque»",
      "2 datos quedaron vacíos",
      "1 cosa quedó solo para ti",
      "Aldric, Nerya",
      'href="/w/e-2"',
    ])
      expect(out).toContain(text);
  });
});
