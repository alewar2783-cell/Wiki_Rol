import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { createAudioUpload, finalizeAudioUpload, getAudioSignedUrl } from "./audio";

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
}));

vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => {
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "is"]) query[method] = () => query;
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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.createSignedUploadUrl.mockResolvedValue({
    data: { signedUrl: "https://storage/upload", token: "tok", path: "x" },
    error: null,
  });
  mocks.info.mockResolvedValue({ data: { size: 5 * MB, contentType: "audio/mpeg" }, error: null });
  mocks.remove.mockResolvedValue({ data: [], error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.updateEq.mockResolvedValue({ error: null });
  mocks.createSignedUrl.mockResolvedValue({
    data: { signedUrl: "https://signed/audio" },
    error: null,
  });
  mocks.maybeSingle.mockResolvedValue({
    data: { storage_path: `${WORLD}/${ASSET}.mp3` },
    error: null,
  });
});

describe("createAudioUpload", () => {
  test("un formato que no es audio permitido no pide ninguna URL", async () => {
    const result = await createAudioUpload({
      worldId: WORLD,
      name: "a.flac",
      mime: "audio/flac",
      size: 100,
    });
    expect(result).toEqual({ error: es.audio.errors.type });
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("un audio de más de 20 MB se rechaza", async () => {
    const result = await createAudioUpload({
      worldId: WORLD,
      name: "a.mp3",
      mime: "audio/mpeg",
      size: 21 * MB,
    });
    expect(result).toEqual({ error: es.audio.errors.tooBig });
  });

  test("un mundo que no es uuid se rechaza", async () => {
    const result = await createAudioUpload({
      worldId: "no",
      name: "a.mp3",
      mime: "audio/mpeg",
      size: 100,
    });
    expect(result).toEqual({ error: es.audio.errors.failed });
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  test("caso feliz: ruta {mundo}/{asset}.mp3 y token de subida", async () => {
    const result = await createAudioUpload({
      worldId: WORLD,
      name: "a.mp3",
      mime: "audio/mpeg",
      size: 1000,
    });
    if (result.error !== null) throw new Error("debía salir bien");
    expect(result).toMatchObject({ mime: "audio/mpeg", token: "tok" });
    expect(result.path).toBe(`${WORLD}/${result.assetId}.mp3`);
    expect(mocks.createSignedUploadUrl).toHaveBeenCalledWith(result.path);
  });

  test("si Storage no da la URL (no es GM), devuelve el error genérico", async () => {
    mocks.createSignedUploadUrl.mockResolvedValue({ data: null, error: new Error("denegado") });
    const result = await createAudioUpload({
      worldId: WORLD,
      name: "a.mp3",
      mime: "audio/mpeg",
      size: 1000,
    });
    expect(result).toEqual({ error: es.audio.errors.failed });
  });
});

describe("finalizeAudioUpload", () => {
  // Storage solo deja LEER un objeto si ya hay una fila en `assets` (can_read_world_object): por eso la fila se
  // crea primero (con tamaño 0) y recién después se comprueba el objeto real.
  const input = { worldId: WORLD, assetId: ASSET, mime: "audio/mpeg" as const, durationS: 61.5 };
  const path = `${WORLD}/${ASSET}.mp3`;
  const sizeUpdates = () =>
    mocks.update.mock.calls.filter(([values]) => "size_bytes" in (values as object));

  test("si el objeto real pesa más de 20 MB lo borra, descarta la fila y no deja el tamaño", async () => {
    mocks.info.mockResolvedValue({
      data: { size: 25 * MB, contentType: "audio/mpeg" },
      error: null,
    });
    const result = await finalizeAudioUpload(input);
    expect(result).toEqual({ error: es.audio.errors.tooBig });
    expect(mocks.remove).toHaveBeenCalledWith([path]);
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
    expect(sizeUpdates()).toHaveLength(0);
  });

  test("si el tipo guardado no es el declarado lo borra", async () => {
    mocks.info.mockResolvedValue({ data: { size: 1000, contentType: "audio/ogg" }, error: null });
    expect(await finalizeAudioUpload(input)).toEqual({ error: es.audio.errors.type });
    expect(mocks.remove).toHaveBeenCalledWith([path]);
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
  });

  test("si el objeto no existe en Storage descarta la fila", async () => {
    mocks.info.mockResolvedValue({ data: null, error: new Error("no existe") });
    expect(await finalizeAudioUpload(input)).toEqual({ error: es.audio.errors.failed });
    expect(mocks.update).toHaveBeenCalledWith({ deleted_at: expect.any(String) });
  });

  test("caso feliz: registra el asset de audio (sin miniatura) y le pone el tamaño real", async () => {
    expect(await finalizeAudioUpload(input)).toEqual({ error: null, assetId: ASSET });
    expect(mocks.insert).toHaveBeenCalledWith({
      id: ASSET,
      world_id: WORLD,
      storage_path: path,
      kind: "audio",
      mime: "audio/mpeg",
      size_bytes: 0,
      duration_s: 61.5,
    });
    expect(mocks.update).toHaveBeenCalledWith({ size_bytes: 5 * MB });
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  test("una duración inválida se guarda como nula", async () => {
    await finalizeAudioUpload({ ...input, durationS: 0 });
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ duration_s: null }));
  });

  test("si no se puede crear la fila no sigue y NO toca el objeto (puede ser de un audio ya registrado)", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "ya existe" } });
    expect(await finalizeAudioUpload(input)).toEqual({ error: es.audio.errors.failed });
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.info).not.toHaveBeenCalled();
  });
});

describe("getAudioSignedUrl", () => {
  test("devuelve la URL firmada de una hora", async () => {
    expect(await getAudioSignedUrl(ASSET)).toBe("https://signed/audio");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(`${WORLD}/${ASSET}.mp3`, 3600);
  });

  test("si RLS no deja ver el asset, null", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await getAudioSignedUrl(ASSET)).toBeNull();
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  test("si Storage no firma, null", async () => {
    mocks.createSignedUrl.mockResolvedValue({ data: null, error: new Error("x") });
    expect(await getAudioSignedUrl(ASSET)).toBeNull();
  });
});
