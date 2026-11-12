import { describe, expect, test } from "vitest";
import { es } from "@/i18n/es";
import { DEFAULT_FILTERS, type EditorDoc } from "@/lib/image-edit/schema";
import type { EditTarget } from "@/lib/image-edit/targets";
import type { EditorData } from "@/server/queries/image-edit";
import {
  buildApplyInput,
  checkDoc,
  kindForTarget,
  runApply,
  runRevert,
  type ApplyDeps,
  type RevertDeps,
} from "./apply-steps";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const PAGE = ID(2);
const BLOCK = ID(3);
const MAP = ID(4);
const LAYER = ID(5);
const CURRENT = ID(10);
const NEW = ID(11);
const SOURCE = ID(12);

const bloque: EditTarget = { kind: "bloque", id: BLOCK, pageId: PAGE };
const mapa: EditTarget = { kind: "mapa", id: MAP };
const capa: EditTarget = { kind: "capa", id: LAYER };

const rect = {
  id: ID(60),
  type: "rect" as const,
  color: "#ff0000",
  strokeWidth: 4,
  x: 10,
  y: 20,
  width: 100,
  height: 50,
};
const doc: EditorDoc = { annotations: [rect], filters: { ...DEFAULT_FILTERS, sepia: true } };

const data: EditorData = {
  worldId: WORLD,
  currentAssetId: CURRENT,
  sourceAssetId: SOURCE,
  sourceUrl: "http://example.test/original.webp",
  width: 1200,
  height: 800,
  doc,
  edited: true,
  kind: "image",
};
const size = { width: 1200, height: 800 };

describe("kindForTarget", () => {
  test("bloque es imagen; mapa y capa son mapa", () => {
    expect(kindForTarget(bloque)).toBe("image");
    expect(kindForTarget(mapa)).toBe("map");
    expect(kindForTarget(capa)).toBe("map");
  });
});

describe("buildApplyInput", () => {
  test("arma el cuerpo con ids, medidas, anotaciones y filtros", () => {
    expect(buildApplyInput(data, doc, NEW, size, bloque)).toEqual({
      worldId: WORLD,
      target: bloque,
      currentAssetId: CURRENT,
      newAssetId: NEW,
      sourceAssetId: SOURCE,
      width: 1200,
      height: 800,
      annotations: [rect],
      filters: doc.filters,
    });
  });

  test("el destino viaja tal cual (mapa y capa)", () => {
    expect(buildApplyInput(data, doc, NEW, size, mapa)?.target).toEqual(mapa);
    expect(buildApplyInput(data, doc, NEW, size, capa)?.target).toEqual(capa);
  });

  test("recorta las coordenadas a la imagen", () => {
    const wide: EditorDoc = {
      annotations: [{ ...rect, x: -50, width: 99999 }],
      filters: DEFAULT_FILTERS,
    };
    const input = buildApplyInput(data, wide, NEW, size, bloque);
    expect(input?.annotations).toEqual([{ ...rect, x: 0, width: 1200 }]);
  });

  test("un documento con una forma inválida da null (no se manda nada)", () => {
    const broken: EditorDoc = {
      annotations: [{ ...rect, x: Number.NaN }],
      filters: DEFAULT_FILTERS,
    };
    expect(buildApplyInput(data, broken, NEW, size, bloque)).toBeNull();
    const bad = { annotations: [{ ...rect, color: "red" }], filters: DEFAULT_FILTERS } as EditorDoc;
    expect(buildApplyInput(data, bad, NEW, size, bloque)).toBeNull();
  });
});

describe("checkDoc", () => {
  test("un documento válido pasa", () => {
    expect(checkDoc(doc, size).ok).toBe(true);
  });

  test("un documento inválido da el mensaje genérico", () => {
    const broken: EditorDoc = {
      annotations: [{ ...rect, x: Number.NaN }],
      filters: DEFAULT_FILTERS,
    };
    expect(checkDoc(broken, size)).toEqual({ ok: false, error: es.imageEditor.errors.invalid });
  });

  test("un fallo sin motivo (parseDoc antiguo) se trata como inválido", () => {
    expect(checkDoc(doc, size, () => ({ ok: false }))).toEqual({
      ok: false,
      error: es.imageEditor.errors.invalid,
    });
  });

  test("un fallo por tamaño da su propio mensaje", () => {
    expect(checkDoc(doc, size, () => ({ ok: false, reason: "too_large" }))).toEqual({
      ok: false,
      error: es.imageEditor.errors.docTooLarge,
    });
    expect(checkDoc(doc, size, () => ({ ok: false, reason: "invalid" }))).toEqual({
      ok: false,
      error: es.imageEditor.errors.invalid,
    });
  });
});

describe("runApply: documento demasiado grande", () => {
  test("avisa del tamaño ANTES de exportar o subir nada", async () => {
    const log: string[] = [];
    // (parseDoc real no puede fabricar un documento enorme barato: se prueba el cableado con checkDoc)
    const result = await runApply(
      {
        data,
        doc,
        target: bloque,
        backHref: "/w/x",
        parse: () => ({ ok: false, reason: "too_large" }),
      },
      fakeDeps(log),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.docTooLarge });
    expect(log).toEqual([]);
  });
});

type Log = string[];

function fakeDeps(log: Log, overrides: Partial<ApplyDeps> = {}): ApplyDeps {
  const blob = (n: number) => ({ size: n }) as Blob;
  return {
    exportImages: async () => {
      log.push("export");
      return { ok: true, image: blob(1000), thumb: blob(100) };
    },
    requestUpload: async (input) => {
      log.push(`request:${input.size}:${input.thumbSize}`);
      return {
        error: null,
        assetId: NEW,
        path: "w/new.webp",
        token: "t1",
        thumb: { path: "w/new_thumb.webp", token: "t2" },
      };
    },
    upload: async (path) => {
      log.push(`upload:${path}`);
      return true;
    },
    confirm: async (input) => {
      log.push(`confirm:${input.kind}:${input.withThumb}`);
      return { error: null, assetId: NEW };
    },
    applyEdit: async () => {
      log.push("apply");
      return { ok: true };
    },
    getImageInfo: async (assetId) => {
      log.push(`info:${assetId}`);
      return { url: "u", thumbUrl: "t", width: 1200, height: 800 };
    },
    publish: (blockId, info) =>
      log.push(`publish:${blockId}:${info.assetId}:${info.fromAssetId}:${info.url ?? "-"}`),
    navigate: (href) => log.push(`navigate:${href}`),
    ...overrides,
  };
}

describe("runApply", () => {
  test("bloque: exportar, pedir permiso, subir, confirmar, aplicar, publicar y navegar (en ese orden)", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x/p/1" },
      fakeDeps(log),
    );
    expect(result).toEqual({ ok: true });
    expect(log).toEqual([
      "export",
      "request:1000:100",
      "upload:w/new.webp",
      "upload:w/new_thumb.webp",
      "confirm:image:true",
      "apply",
      `info:${NEW}`,
      `publish:${BLOCK}:${NEW}:${CURRENT}:u`,
      "navigate:/w/x/p/1",
    ]);
  });

  test("mapa: se registra como mapa, no se publica nada y se navega", async () => {
    const log: Log = [];
    await runApply({ data, doc, target: mapa, backHref: "/w/x/mapas" }, fakeDeps(log));
    expect(log).toContain("confirm:map:true");
    expect(log.some((line) => line.startsWith("publish") || line.startsWith("info"))).toBe(false);
    expect(log.at(-1)).toBe("navigate:/w/x/mapas");
  });

  test("la capa también se registra como mapa", async () => {
    const log: Log = [];
    await runApply({ data, doc, target: capa, backHref: "/w/x/mapas" }, fakeDeps(log));
    expect(log).toContain("confirm:map:true");
  });

  test("el cuerpo de applyImageEdit usa el asset confirmado", async () => {
    const received: unknown[] = [];
    const log: Log = [];
    await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        confirm: async () => ({ error: null, assetId: ID(99) }),
        applyEdit: async (input) => {
          received.push(input);
          return { ok: true };
        },
      }),
    );
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      newAssetId: ID(99),
      currentAssetId: CURRENT,
      sourceAssetId: SOURCE,
    });
  });

  test("si confirmar falla no se llama a applyImageEdit ni se navega", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, { confirm: async () => ({ error: "No se pudo registrar" }) }),
    );
    expect(result).toEqual({ ok: false, error: "No se pudo registrar" });
    expect(log).not.toContain("apply");
    expect(log.some((line) => line.startsWith("navigate") || line.startsWith("publish"))).toBe(
      false,
    );
  });

  test("si applyImageEdit falla devuelve su error y no publica ni navega", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        applyEdit: async () => ({ ok: false, error: es.imageEditor.errors.changed }),
      }),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.changed });
    expect(log.some((line) => line.startsWith("navigate") || line.startsWith("publish"))).toBe(
      false,
    );
  });

  test("si no se puede exportar (pesa demasiado) no se pide permiso", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, { exportImages: async () => ({ ok: false }) }),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.exportTooBig });
    expect(log).toEqual([]);
  });

  test("si el servidor niega el permiso de subida, no se sube nada", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, { requestUpload: async () => ({ error: "Solo el GM" }) }),
    );
    expect(result).toEqual({ ok: false, error: "Solo el GM" });
    expect(log.some((line) => line.startsWith("upload") || line.startsWith("confirm"))).toBe(false);
  });

  test("si falla la subida de la imagen o de la miniatura no se confirma", async () => {
    for (const failing of ["w/new.webp", "w/new_thumb.webp"]) {
      const log: Log = [];
      const result = await runApply(
        { data, doc, target: bloque, backHref: "/w/x" },
        fakeDeps(log, { upload: async (path) => path !== failing }),
      );
      expect(result).toEqual({ ok: false, error: es.imageEditor.errors.uploadFailed });
      expect(log.some((line) => line.startsWith("confirm") || line === "apply")).toBe(false);
    }
  });

  test("un permiso sin miniatura se trata como fallo de subida", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        requestUpload: async () => ({
          error: null,
          assetId: NEW,
          path: "p",
          token: "t",
          thumb: null,
        }),
      }),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.uploadFailed });
    expect(log.some((line) => line.startsWith("upload"))).toBe(false);
  });

  test("un documento inválido falla antes de exportar o subir", async () => {
    const log: Log = [];
    const broken: EditorDoc = {
      annotations: [{ ...rect, x: Number.NaN }],
      filters: DEFAULT_FILTERS,
    };
    const result = await runApply(
      { data, doc: broken, target: bloque, backHref: "/w/x" },
      fakeDeps(log),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.invalid });
    expect(log).toEqual([]);
  });

  test("si la consulta de la imagen nueva no responde, igual se publica el puntero (sin URLs) y se navega", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        getImageInfo: async (assetId) => {
          log.push(`info:${assetId}`);
          return null;
        },
      }),
    );
    expect(result).toEqual({ ok: true });
    // Se reintenta una vez y, aun sin URLs, la página se entera de qué imagen tiene ahora el bloque
    expect(log.filter((line) => line.startsWith("info"))).toHaveLength(2);
    expect(log).toContain(`publish:${BLOCK}:${NEW}:${CURRENT}:-`);
    expect(log.at(-1)).toBe("navigate:/w/x");
  });

  test("si la consulta lanza una vez, el reintento publica con las URLs", async () => {
    const log: Log = [];
    let calls = 0;
    await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        getImageInfo: async () => {
          calls += 1;
          if (calls === 1) throw new Error("red");
          return { url: "u2", thumbUrl: "t", width: 1, height: 1 };
        },
      }),
    );
    expect(log).toContain(`publish:${BLOCK}:${NEW}:${CURRENT}:u2`);
  });

  test("si la consulta lanza siempre, igual se publica el puntero y se navega", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        getImageInfo: async () => {
          throw new Error("red");
        },
      }),
    );
    expect(result).toEqual({ ok: true });
    expect(log).toContain(`publish:${BLOCK}:${NEW}:${CURRENT}:-`);
    expect(log.at(-1)).toBe("navigate:/w/x");
  });

  test("una excepción en cualquier paso se vuelve un error genérico", async () => {
    const log: Log = [];
    const result = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps(log, {
        upload: async () => {
          throw new Error("red caída");
        },
      }),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.uploadFailed });
    const broken = await runApply(
      { data, doc, target: bloque, backHref: "/w/x" },
      fakeDeps([], {
        exportImages: async () => {
          throw new Error("sin WebP");
        },
      }),
    );
    expect(broken).toEqual({ ok: false, error: es.imageEditor.errors.exportFailed });
  });
});

describe("runRevert", () => {
  const deps = (log: Log, overrides: Partial<RevertDeps> = {}): RevertDeps => ({
    revert: async () => {
      log.push("revert");
      return { ok: true };
    },
    getImageInfo: async (assetId) => {
      log.push(`info:${assetId}`);
      return { url: "u", thumbUrl: "t", width: 1200, height: 800 };
    },
    publish: (blockId, info) =>
      log.push(`publish:${blockId}:${info.assetId}:${info.fromAssetId}:${info.url ?? "-"}`),
    navigate: (href) => log.push(`navigate:${href}`),
    ...overrides,
  });

  test("bloque: revierte, publica la original y navega", async () => {
    const log: Log = [];
    const result = await runRevert({ data, target: bloque, backHref: "/w/x/p/1" }, deps(log));
    expect(result).toEqual({ ok: true });
    expect(log).toEqual([
      "revert",
      `info:${SOURCE}`,
      `publish:${BLOCK}:${SOURCE}:${CURRENT}:u`,
      "navigate:/w/x/p/1",
    ]);
  });

  test("bloque: si no hay URLs de la original, igual se publica el puntero (de la editada a la original)", async () => {
    const log: Log = [];
    const result = await runRevert(
      { data, target: bloque, backHref: "/w/x/p/1" },
      deps(log, { getImageInfo: async () => null }),
    );
    expect(result).toEqual({ ok: true });
    expect(log).toContain(`publish:${BLOCK}:${SOURCE}:${CURRENT}:-`);
    expect(log.at(-1)).toBe("navigate:/w/x/p/1");
  });

  test("mapa: revierte y navega sin publicar", async () => {
    const log: Log = [];
    await runRevert({ data, target: mapa, backHref: "/w/x/mapas" }, deps(log));
    expect(log).toEqual(["revert", "navigate:/w/x/mapas"]);
  });

  test("si falla devuelve el error y no navega", async () => {
    const log: Log = [];
    const result = await runRevert(
      { data, target: bloque, backHref: "/w/x" },
      deps(log, { revert: async () => ({ ok: false, error: es.imageEditor.errors.changed }) }),
    );
    expect(result).toEqual({ ok: false, error: es.imageEditor.errors.changed });
    expect(log.some((line) => line.startsWith("navigate"))).toBe(false);
  });
});
