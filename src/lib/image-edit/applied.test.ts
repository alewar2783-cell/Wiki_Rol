import { describe, expect, it } from "vitest";
import { applyPublishedImages, retargetSnapshot } from "./applied";
import type { AppliedImage } from "./pending";

const info = (assetId: string, fromAssetId: string | null = "old"): AppliedImage => ({
  assetId,
  fromAssetId,
  url: `https://x/${assetId}.webp`,
  thumbUrl: `https://x/${assetId}-t.webp`,
  width: 1200,
  height: 800,
});

const img = (id: string, assetId: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  type: "image",
  content: assetId ? { asset_id: assetId, ...extra } : { ...extra },
});

const OLD = { url: "https://x/old.webp", thumbUrl: "https://x/old-t.webp", width: 100, height: 50 };

describe("applyPublishedImages", () => {
  it("cambia el asset_id del bloque (conserva el pie) y añade la imagen nueva", () => {
    const blocks = [img("b1", "old", { caption: "Mapa del reino" }), img("b2", "other")];
    const result = applyPublishedImages(blocks, { old: OLD }, { b1: info("new") });
    expect(result.blocks[0]?.content).toEqual({ asset_id: "new", caption: "Mapa del reino" });
    expect(result.blocks[1]).toBe(blocks[1]);
    expect(result.images.new).toEqual({
      url: "https://x/new.webp",
      thumbUrl: "https://x/new-t.webp",
      width: 1200,
      height: 800,
    });
    expect(result.images.old).toEqual(OLD);
    expect(result.changes).toEqual([{ blockId: "b1", from: "old", to: "new" }]);
  });

  it("no toca los originales (entradas nuevas, no mutación)", () => {
    const blocks = [img("b1", "old")];
    const images = { old: OLD };
    applyPublishedImages(blocks, images, { b1: info("new") });
    expect(blocks[0]?.content.asset_id).toBe("old");
    expect(Object.keys(images)).toEqual(["old"]);
  });

  it("sin mensajes devuelve las mismas referencias", () => {
    const blocks = [img("b1", "old")];
    const images = { old: OLD };
    const result = applyPublishedImages(blocks, images, {});
    expect(result.blocks).toBe(blocks);
    expect(result.images).toBe(images);
    expect(result.changes).toEqual([]);
  });

  it("ignora un mensaje de un bloque que ya no existe o que no es de imagen", () => {
    const blocks = [{ id: "b1", type: "paragraph", content: {} }];
    const result = applyPublishedImages(blocks, {}, { b1: info("new"), zzz: info("new2") });
    expect(result.blocks).toBe(blocks);
    expect(result.images).toEqual({});
    expect(result.changes).toEqual([]);
  });

  it("si el bloque ya apunta a esa imagen, solo se asegura de tener su dato", () => {
    const blocks = [img("b1", "new")];
    const result = applyPublishedImages(blocks, {}, { b1: info("new", "old") });
    expect(result.blocks).toBe(blocks);
    expect(result.images.new?.url).toBe("https://x/new.webp");
    expect(result.changes).toEqual([]);
  });

  it("un bloque de imagen sin archivo aún también recibe la imagen (from = null)", () => {
    const blocks = [img("b1", null, { caption: "x" })];
    const result = applyPublishedImages(blocks, {}, { b1: info("new", null) });
    expect(result.blocks[0]?.content).toEqual({ asset_id: "new", caption: "x" });
    expect(result.changes).toEqual([{ blockId: "b1", from: null, to: "new" }]);
  });

  it("aplica varios bloques a la vez", () => {
    const blocks = [img("b1", "a"), img("b2", "b")];
    const result = applyPublishedImages(blocks, {}, { b1: info("a2", "a"), b2: info("b2", "b") });
    expect(result.blocks.map((block) => block.content.asset_id)).toEqual(["a2", "b2"]);
    expect(result.changes).toHaveLength(2);
  });
});

describe("applyPublishedImages: sin datos de la imagen, o aviso desfasado", () => {
  const bare = (assetId: string, fromAssetId: string | null): AppliedImage => ({
    assetId,
    fromAssetId,
  });

  it("sin URLs igual cambia el puntero (asset_id) y lo marca como sin resolver", () => {
    const blocks = [img("b1", "old", { caption: "pie" })];
    const result = applyPublishedImages(blocks, { old: OLD }, { b1: bare("new", "old") });
    expect(result.blocks[0]?.content).toEqual({ asset_id: "new", caption: "pie" });
    expect(result.images.new).toBeUndefined();
    expect(result.changes).toEqual([{ blockId: "b1", from: "old", to: "new" }]);
    expect(result.unresolved).toEqual(["new"]);
  });

  it("con datos completos no queda nada sin resolver", () => {
    const result = applyPublishedImages([img("b1", "old")], {}, { b1: info("new", "old") });
    expect(result.unresolved).toEqual([]);
  });

  it("si la imagen ya tenía su dato, tampoco queda sin resolver", () => {
    const result = applyPublishedImages(
      [img("b1", "old")],
      { old: OLD, new: OLD },
      { b1: bare("new", "old") },
    );
    expect(result.blocks[0]?.content.asset_id).toBe("new");
    expect(result.unresolved).toEqual([]);
  });

  it("un aviso con otro fromAssetId (el bloque ya apunta a otra imagen) no toca nada", () => {
    const blocks = [img("b1", "otra")];
    const images = { otra: OLD };
    const result = applyPublishedImages(blocks, images, { b1: info("new", "old") });
    expect(result.blocks).toBe(blocks);
    expect(result.images).toBe(images);
    expect(result.changes).toEqual([]);
    expect(result.unresolved).toEqual([]);
  });

  it("si el bloque ya apunta a la imagen nueva (remontaje con props frescas) es un no-op", () => {
    const blocks = [img("b1", "new")];
    const images = { new: OLD };
    const result = applyPublishedImages(blocks, images, { b1: bare("new", "old") });
    expect(result.blocks).toBe(blocks);
    expect(result.images).toBe(images);
    expect(result.changes).toEqual([]);
    expect(result.unresolved).toEqual([]);
  });

  it("si ya apunta a la nueva pero falta su dato, queda sin resolver", () => {
    const blocks = [img("b1", "new")];
    const result = applyPublishedImages(blocks, {}, { b1: bare("new", "old") });
    expect(result.blocks).toBe(blocks);
    expect(result.unresolved).toEqual(["new"]);
  });

  it("un segundo take (aviso repetido) ya no cambia nada", () => {
    const first = applyPublishedImages([img("b1", "old")], {}, { b1: info("new", "old") });
    const again = applyPublishedImages(first.blocks, first.images, { b1: info("new", "old") });
    expect(again.blocks).toBe(first.blocks);
    expect(again.changes).toEqual([]);
  });

  it("un bloque sin archivo solo acepta un aviso con fromAssetId null", () => {
    const blocks = [img("b1", null)];
    expect(applyPublishedImages(blocks, {}, { b1: bare("new", "old") }).blocks).toBe(blocks);
    expect(
      applyPublishedImages(blocks, {}, { b1: bare("new", null) }).blocks[0]?.content.asset_id,
    ).toBe("new");
  });
});

describe("retargetSnapshot", () => {
  it("las fotos viejas del historial que tenían la imagen reemplazada pasan a la nueva", () => {
    const snapshot = [img("b1", "old", { caption: "viejo" }), img("b2", "old")];
    const result = retargetSnapshot(snapshot, [{ blockId: "b1", from: "old", to: "new" }]);
    expect(result[0]?.content).toEqual({ asset_id: "new", caption: "viejo" });
    // Otro bloque con el mismo archivo no se toca
    expect(result[1]).toBe(snapshot[1]);
  });

  it("una foto anterior a la subida (otra imagen o ninguna) se queda como estaba", () => {
    const snapshot = [img("b1", null)];
    expect(retargetSnapshot(snapshot, [{ blockId: "b1", from: "old", to: "new" }])).toBe(snapshot);
    const other = [img("b1", "otra")];
    expect(retargetSnapshot(other, [{ blockId: "b1", from: "old", to: "new" }])).toBe(other);
  });

  it("sin cambios devuelve la misma foto", () => {
    const snapshot = [img("b1", "old")];
    expect(retargetSnapshot(snapshot, [])).toBe(snapshot);
  });

  it("con from = null no reescribe nada (no hay imagen que reemplazar)", () => {
    const snapshot = [img("b1", null)];
    expect(retargetSnapshot(snapshot, [{ blockId: "b1", from: null, to: "new" }])).toBe(snapshot);
  });
});
