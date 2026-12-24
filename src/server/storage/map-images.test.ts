import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { MAX_MAP_BYTES } from "@/lib/maps/limits";
import { createMapImageUpload, finalizeMapImage, getMapImageUrls } from "./map-images";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  createSignedUploadUrl: vi.fn(),
  info: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  updateEq: vi.fn(),
  maybeSingle: vi.fn(),
  eq: vi.fn(),
  is: vi.fn(),
}));

vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => {
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.eq = (...args: unknown[]) => {
      mocks.eq(...args);
      return query;
    };
    query.is = (...args: unknown[]) => {
      mocks.is(...args);
      return query;
    };
    query.maybeSingle = mocks.maybeSingle;
    query.insert = mocks.insert;
    query.update = (values: unknown) => {
      mocks.update(values);
      return { eq: mocks.updateEq };
    };
    return {
      rpc: mocks.rpc,
      from: () => query,
      storage: {
        from: () => ({
          createSignedUploadUrl: mocks.createSignedUploadUrl,
          info: mocks.info,
          remove: mocks.remove,
          createSignedUrl: mocks.createSignedUrl,
        }),
      },
    };
  },
}));

const WORLD = "e1d00000-0000-4000-8000-000000000001";
const ASSET = "e1d00000-0000-4000-8000-000000000f91";
const MB = 1024 * 1024;
const path = `${WORLD}/${ASSET}.webp`;
const thumbPath = `${WORLD}/${ASSET}_thumb.webp`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.createSignedUploadUrl.mockImplementation(async (p: string) => ({
    data: { signedUrl: "https://storage/upload", token: `tok:${p}`, path: p },
    error: null,
  }));
  mocks.info.mockImplementation(async (p: string) => ({
    data:
      p === path
        ? { size: 5 * MB, contentType: "image/webp" }
        : { size: 20_000, contentType: "image/webp" },
    error: null,
  }));
  mocks.remove.mockResolvedValue({ data: [], error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.updateEq.mockResolvedValue({ error: null });
  mocks.createSignedUrl.mockImplementation(async (p: string) => ({
    data: { signedUrl: `https://signed/${p}` },
    error: null,
  }));
  mocks.maybeSingle.mockResolvedValue({
    data: { storage_path: path, thumb_path: thumbPath },
    error: null,
  });
});

describe("createMapImageUpload", () => {
  test("un mundo que no es uuid se rechaza sin pedir URL", async () => {
    const result = await createMapImageUpload({ worldId: "no", size: 1000, thumbSize: null });
    expect(result).toEqual({ error: es.maps.errors.failed });
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("más de 30 MB se rechaza sin pedir URL", async () => {
    const result = await createMapImageUpload({
      worldId: WORLD,
      size: MAX_MAP_BYTES + 1,
      thumbSize: null,
    });
    expect(result).toEqual({ error: es.maps.errors.tooBig });
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("tamaño cero, negativo o no numérico se rechaza sin pedir URL", async () => {
    for (const size of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = await createMapImageUpload({ worldId: WORLD, size, thumbSize: null });
      expect("error" in result && result.error).toBeTruthy();
      expect(result.error).not.toBeNull();
    }
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("una miniatura de tamaño inválido se rechaza sin pedir URL", async () => {
    for (const thumbSize of [0, -1, Number.NaN, MAX_MAP_BYTES + 1]) {
      const result = await createMapImageUpload({ worldId: WORLD, size: 1000, thumbSize });
      expect(result.error).not.toBeNull();
    }
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("caso feliz sin miniatura: ruta {mundo}/{asset}.webp y token", async () => {
    const result = await createMapImageUpload({ worldId: WORLD, size: 1000, thumbSize: null });
    if (result.error !== null) throw new Error("debía salir bien");
    expect(result.path).toBe(`${WORLD}/${result.assetId}.webp`);
    expect(result.token).toBe(`tok:${result.path}`);
    expect(result.thumb).toBeNull();
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledTimes(1);
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledWith(result.path);
  });

  test("caso feliz con miniatura: pide también {mundo}/{asset}_thumb.webp", async () => {
    const result = await createMapImageUpload({ worldId: WORLD, size: 1000, thumbSize: 20_000 });
    if (result.error !== null) throw new Error("debía salir bien");
    const expectedThumb = `${WORLD}/${result.assetId}_thumb.webp`;
    expect(result.thumb).toEqual({ path: expectedThumb, token: `tok:${expectedThumb}` });
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledWith(result.path);
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledWith(expectedThumb);
  });

  test("si Storage no da la URL (no es GM: un jugador no sube), devuelve el error genérico", async () => {
    mocks.createSignedUploadUrl.mockResolvedValue({ data: null, error: new Error("denegado") });
    const result = await createMapImageUpload({ worldId: WORLD, size: 1000, thumbSize: 20_000 });
    expect(result).toEqual({ error: es.maps.errors.failed });
  });

  test("si falla la URL de la miniatura, falla todo", async () => {
    mocks.createSignedUploadUrl.mockImplementation(async (p: string) =>
      p.endsWith("_thumb.webp")
        ? { data: null, error: new Error("x") }
        : { data: { token: "tok", signedUrl: "u", path: p }, error: null },
    );
    const result = await createMapImageUpload({ worldId: WORLD, size: 1000, thumbSize: 20_000 });
    expect(result).toEqual({ error: es.maps.errors.failed });
  });
});

describe("finalizeMapImage", () => {
  // Storage solo deja LEER un objeto si ya hay una fila en `assets` (can_read_world_object): por eso la fila se
  // crea primero (con tamaño 0) y recién después se comprueba el objeto real.
  const input = { worldId: WORLD, assetId: ASSET, width: 4000, height: 3000, withThumb: true };
  const sizeUpdates = () =>
    mocks.update.mock.calls.filter(([values]) => "size_bytes" in (values as object));

  test("caso feliz: crea la fila primero (con miniatura), lee los objetos y deja la suma real", async () => {
    expect(await finalizeMapImage(input)).toEqual({ error: null, assetId: ASSET });
    expect(mocks.insert).toHaveBeenCalledWith({
      id: ASSET,
      world_id: WORLD,
      storage_path: path,
      kind: "map",
      mime: "image/webp",
      size_bytes: 0,
      width: 4000,
      height: 3000,
      thumb_path: thumbPath,
    });
    const [insertOrder = Number.POSITIVE_INFINITY] = mocks.insert.mock.invocationCallOrder;
    const [infoOrder = 0] = mocks.info.mock.invocationCallOrder;
    expect(insertOrder).toBeLessThan(infoOrder);
    expect(mocks.update).toHaveBeenCalledWith({ size_bytes: 5 * MB + 20_000 });
    expect(mocks.updateEq).toHaveBeenCalledWith("id", ASSET);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  test("sin miniatura no manda thumb_path ni mira la miniatura", async () => {
    expect(await finalizeMapImage({ ...input, withThumb: false })).toEqual({
      error: null,
      assetId: ASSET,
    });
    const row = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(row).not.toHaveProperty("thumb_path");
    expect(mocks.info).toHaveBeenCalledTimes(1);
    expect(mocks.info).toHaveBeenCalledWith(path);
    expect(mocks.update).toHaveBeenCalledWith({ size_bytes: 5 * MB });
  });

  test("si el objeto real pesa más de 30 MB descarta la fila, borra los objetos y no deja el tamaño", async () => {
    mocks.info.mockImplementation(async (p: string) => ({
      data: { size: p === path ? MAX_MAP_BYTES + 1 : 1000, contentType: "image/webp" },
      error: null,
    }));
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.tooBig });
    expect(mocks.remove).toHaveBeenCalledWith([path, thumbPath]);
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
    expect(sizeUpdates()).toHaveLength(0);
  });

  test("si el tipo guardado no es image/webp lo descarta", async () => {
    mocks.info.mockResolvedValue({ data: { size: 1000, contentType: "image/png" }, error: null });
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.type });
    expect(mocks.remove).toHaveBeenCalledWith([path, thumbPath]);
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
    expect(sizeUpdates()).toHaveLength(0);
  });

  test("si el objeto no existe en Storage descarta la fila", async () => {
    mocks.info.mockResolvedValue({ data: null, error: new Error("no existe") });
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.failed });
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
    expect(mocks.remove).toHaveBeenCalledWith([path, thumbPath]);
  });

  test("si la miniatura declarada no está bien, descarta todo (imagen y miniatura)", async () => {
    mocks.info.mockImplementation(async (p: string) =>
      p === path
        ? { data: { size: 1000, contentType: "image/webp" }, error: null }
        : { data: null, error: new Error("no existe") },
    );
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.failed });
    expect(mocks.remove).toHaveBeenCalledWith([path, thumbPath]);
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
  });

  test("sin miniatura, al descartar solo se borra la imagen", async () => {
    mocks.info.mockResolvedValue({ data: { size: 1000, contentType: "image/png" }, error: null });
    await finalizeMapImage({ ...input, withThumb: false });
    expect(mocks.remove).toHaveBeenCalledWith([path]);
  });

  test("si no se pudo guardar el tamaño real, descarta", async () => {
    mocks.updateEq.mockResolvedValueOnce({ error: { message: "x" } });
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.failed });
    expect(mocks.remove).toHaveBeenCalledWith([path, thumbPath]);
  });

  test("si no se puede crear la fila no sigue y NO toca los objetos (pueden ser de un mapa ya registrado)", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "ya existe" } });
    expect(await finalizeMapImage(input)).toEqual({ error: es.maps.errors.failed });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  test("ids que no son uuid se rechazan sin tocar nada", async () => {
    for (const bad of [{ worldId: "x" }, { assetId: "x" }]) {
      expect(await finalizeMapImage({ ...input, ...bad })).toEqual({
        error: es.maps.errors.failed,
      });
    }
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  test("ancho o alto fuera de 1–8000 (o no enteros) se rechazan sin tocar nada", async () => {
    const bad = [
      { width: 0 },
      { height: 0 },
      { width: 8001 },
      { height: 8001 },
      { width: -3 },
      { width: 100.5 },
      { height: Number.NaN },
    ];
    for (const patch of bad) {
      expect(await finalizeMapImage({ ...input, ...patch })).toEqual({
        error: es.maps.errors.decode,
      });
    }
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  test("sin kind registra el asset como 'map' (las llamadas actuales no cambian)", async () => {
    await finalizeMapImage(input);
    const row = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(row.kind).toBe("map");
  });

  test("con kind 'image' registra el asset como 'image'", async () => {
    expect(await finalizeMapImage({ ...input, kind: "image" })).toEqual({
      error: null,
      assetId: ASSET,
    });
    const row = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(row.kind).toBe("image");
  });

  test("un kind desconocido ('audio') devuelve error y no toca nada", async () => {
    const result = await finalizeMapImage({
      ...input,
      kind: "audio" as unknown as "image",
    });
    expect(result).toEqual({ error: es.maps.errors.failed });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  test("el límite exacto de 8000 px se acepta", async () => {
    expect(await finalizeMapImage({ ...input, width: 8000, height: 1 })).toEqual({
      error: null,
      assetId: ASSET,
    });
  });
});

describe("getMapImageUrls", () => {
  test("firma la imagen y la miniatura (una hora) de un mapa no borrado", async () => {
    expect(await getMapImageUrls(ASSET)).toEqual({
      url: `https://signed/${path}`,
      thumbUrl: `https://signed/${thumbPath}`,
    });
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(path, 3600);
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(thumbPath, 3600);
    expect(mocks.eq).toHaveBeenCalledWith("kind", "map");
    expect(mocks.is).toHaveBeenCalledWith("deleted_at", null);
  });

  test("sin miniatura, la miniatura es la imagen completa", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { storage_path: path, thumb_path: null },
      error: null,
    });
    expect(await getMapImageUrls(ASSET)).toEqual({
      url: `https://signed/${path}`,
      thumbUrl: `https://signed/${path}`,
    });
    expect(mocks.createSignedUrl).not.toHaveBeenCalledWith(thumbPath, expect.anything());
  });

  test("si RLS no deja ver el asset, null y no se firma nada", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await getMapImageUrls(ASSET)).toBeNull();
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  test("si Storage no firma la imagen, null", async () => {
    mocks.createSignedUrl.mockResolvedValue({ data: null, error: new Error("x") });
    expect(await getMapImageUrls(ASSET)).toBeNull();
  });

  test("si Storage no firma solo la miniatura, se usa la imagen completa", async () => {
    mocks.createSignedUrl.mockImplementation(async (p: string) =>
      p === thumbPath
        ? { data: null, error: new Error("x") }
        : { data: { signedUrl: `https://signed/${p}` }, error: null },
    );
    expect(await getMapImageUrls(ASSET)).toEqual({
      url: `https://signed/${path}`,
      thumbUrl: `https://signed/${path}`,
    });
  });
});
