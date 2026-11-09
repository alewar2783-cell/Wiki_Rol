import { describe, expect, it } from "vitest";
import { loadSavedPlayer, savePlayer, type SavedPlayer } from "./persist";

const ID = "e1d00000-0000-4000-8000-000000000b90";
const track = {
  worldSlug: "eldoria",
  assetId: ID,
  title: "Taberna",
  coverAssetId: null,
  originHref: "/w/eldoria/p/x",
  originLabel: "La taberna",
  viewKey: "block:b1",
  time: 12.5,
};
const storageWith = (value: string | null) => ({ getItem: () => value });

describe("loadSavedPlayer", () => {
  it("JSON roto: arranca vacío", () => {
    expect(loadSavedPlayer(storageWith("{no es json"))).toEqual({ volume: 1, track: null });
  });

  it("sin almacenamiento o sin datos: arranca vacío", () => {
    expect(loadSavedPlayer(null)).toEqual({ volume: 1, track: null });
    expect(loadSavedPlayer(storageWith(null))).toEqual({ volume: 1, track: null });
  });

  it("recorta el volumen a 0–1", () => {
    const load = (volume: number) =>
      loadSavedPlayer(storageWith(JSON.stringify({ volume, track: null }))).volume;
    expect(load(5)).toBe(1);
    expect(load(-2)).toBe(0);
  });

  it("descarta una pista sin assetId UUID pero conserva el volumen", () => {
    const bad = { volume: 0.4, track: { ...track, assetId: "x" } };
    expect(loadSavedPlayer(storageWith(JSON.stringify(bad)))).toEqual({ volume: 0.4, track: null });
    const missing = { volume: 0.4, track: { worldSlug: "eldoria" } };
    expect(loadSavedPlayer(storageWith(JSON.stringify(missing)))).toEqual({
      volume: 0.4,
      track: null,
    });
  });

  it("descarta una pista cuyo origen sale del sitio o cuyo mundo no es un slug", () => {
    for (const bad of [
      { ...track, originHref: "//malo.example/x" },
      { ...track, originHref: "https://malo.example/x" },
      { ...track, worldSlug: "../otro" },
    ]) {
      const saved = loadSavedPlayer(storageWith(JSON.stringify({ volume: 1, track: bad })));
      expect(saved.track).toBeNull();
    }
  });

  it("ida y vuelta", () => {
    let stored: string | null = null;
    const saved: SavedPlayer = { volume: 0.7, track };
    savePlayer({ setItem: (_key, value) => (stored = value) }, saved);
    expect(loadSavedPlayer(storageWith(stored))).toEqual(saved);
  });

  it("guardar sin almacenamiento o con almacenamiento roto no tira", () => {
    expect(() => savePlayer(null, { volume: 1, track: null })).not.toThrow();
    const broken = {
      setItem: () => {
        throw new Error("lleno");
      },
    };
    expect(() => savePlayer(broken, { volume: 1, track: null })).not.toThrow();
  });
});
