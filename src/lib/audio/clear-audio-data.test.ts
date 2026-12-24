import { afterEach, describe, expect, it, vi } from "vitest";
import { AUDIO_CACHE_NAME, IMAGE_CACHE_NAME, clearAudioData } from "./clear-audio-data";

afterEach(() => vi.unstubAllGlobals());

describe("clearAudioData", () => {
  it("borra la caché de audios y lo que el reproductor recordaba", async () => {
    const deleted: string[] = [];
    const removed: string[] = [];
    vi.stubGlobal("caches", { delete: async (name: string) => deleted.push(name) });
    vi.stubGlobal("localStorage", { removeItem: (key: string) => removed.push(key) });
    await clearAudioData();
    expect(deleted).toEqual([AUDIO_CACHE_NAME, IMAGE_CACHE_NAME]);
    expect(removed).toEqual(["wiki.audio.v1"]);
  });

  it("sin Cache API ni localStorage no tira", async () => {
    vi.stubGlobal("caches", undefined);
    vi.stubGlobal("localStorage", undefined);
    await expect(clearAudioData()).resolves.toBeUndefined();
  });

  it("si el almacenamiento falla, igual termina", async () => {
    vi.stubGlobal("caches", {
      delete: async () => {
        throw new Error("sin permiso");
      },
    });
    vi.stubGlobal("localStorage", {
      removeItem: () => {
        throw new Error("bloqueado");
      },
    });
    await expect(clearAudioData()).resolves.toBeUndefined();
  });
});
