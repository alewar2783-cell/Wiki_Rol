import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildFolder } from "./folder";
import { freeSongUrl, freeTrack, MOMENT_KEYS, parseCatalog, searchSongs } from "./free-music";
import { freshMusic, loadMusic, musicScope, saveMusic, sceneChanged } from "./saved";
import { renderEffect, renderLoop } from "./sounds";
import { BUILT_TRACKS, EFFECTS, LOOPS, trackOrigin } from "./tracks";

const songs = parseCatalog(JSON.parse(readFileSync("public/musica/incompetech.json", "utf8")));

describe("pistas", () => {
  it("el id dice de dónde sale, y lo raro no es nada", () => {
    expect(trackOrigin("built:rain")).toEqual({ kind: "built", key: "rain" });
    expect(trackOrigin("pc:Jefes/Uno: dos.mp3")).toEqual({
      kind: "pc",
      path: "Jefes/Uno: dos.mp3",
    });
    expect(trackOrigin("web:The Britons.mp3")).toEqual({ kind: "web", file: "The Britons.mp3" });
    for (const id of ["", "rain", "built:nada", "pc:", "web:../x.mp3", "web:x.exe", "http://x.mp3"])
      expect(trackOrigin(id)).toBeNull();
  });
});

describe("sonidos incluidos", () => {
  it("todos suenan y ninguno satura", () => {
    const all = [...LOOPS.map(renderLoop), ...EFFECTS.map(renderEffect)];
    for (const samples of all) {
      let peak = 0;
      for (const one of samples) peak = Number.isFinite(one) ? Math.max(peak, Math.abs(one)) : 9;
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(1);
    }
  });
});

describe("música libre", () => {
  it("cada momento tiene de dónde elegir, sin ser todo el catálogo", () => {
    expect(songs.length).toBeGreaterThan(1000);
    for (const moment of MOMENT_KEYS) {
      const found = searchSongs(songs, "", moment).length;
      expect(found, moment).toBeGreaterThan(10);
      expect(found, moment).toBeLessThan(500);
    }
  });
  it("busca sin tildes, en español y por título", () => {
    expect(searchSongs(songs, "BRITONS", null).map((one) => one.title)).toContain("The Britons");
    expect(searchSongs(songs, "épico", null).length).toBeGreaterThan(10);
    expect(searchSongs(songs, "constructor", null)).toHaveLength(0);
  });
  it("arma la dirección del sitio con cualquier nombre", () => {
    expect(freeSongUrl("A & B #1.mp3")).toBe(
      "https://incompetech.com/music/royalty-free/mp3-royaltyfree/A%20%26%20B%20%231.mp3",
    );
    for (const song of songs) expect(trackOrigin(freeTrack(song, "x").id)?.kind).toBe("web");
  });
});

describe("carpeta", () => {
  it("se queda con el audio, ordenado, y agrupa por subcarpeta", () => {
    const load = () => Promise.reject(new Error("no se lee hasta que suena"));
    const folder = buildFolder(
      "Música",
      ["tapa.jpg", "Jefes/10 Final.mp3", "Jefes/2 Ogro.OGG", "sola.flac"].map((path) => ({
        path,
        load,
      })),
    );
    expect(folder.tracks).toEqual([
      { id: "pc:Jefes/2 Ogro.OGG", name: "2 Ogro", group: "Jefes" },
      { id: "pc:Jefes/10 Final.mp3", name: "10 Final", group: "Jefes" },
      { id: "pc:sola.flac", name: "sola", group: "Sueltas" },
    ]);
  });
});

describe("lo guardado", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };
  it("vuelve igual, y cada persona y mundo tiene lo suyo", () => {
    const storage = memory();
    const music = { ...freshMusic(), master: 0.3, scenes: freshMusic().scenes.slice(0, 1) };
    expect(saveMusic(storage, musicScope("ana", "eldoria"), music)).toBe(true);
    expect(loadMusic(storage, musicScope("ana", "eldoria"))).toEqual(music);
    expect(loadMusic(storage, musicScope("ana", "otro"))).toEqual(freshMusic());
    expect(loadMusic(storage, musicScope("beto", "eldoria"))).toEqual(freshMusic());
  });
  it("con algo roto arranca de nuevo, y sin lugar avisa", () => {
    expect(loadMusic({ getItem: () => '{"scenes":[{}]}' }, "x")).toEqual(freshMusic());
    expect(loadMusic(null, "x")).toEqual(freshMusic());
    expect(saveMusic(null, "x", freshMusic())).toBe(false);
  });
  it("una escena cambió si cambian sus pistas o un volumen, no el orden", () => {
    const scene = freshMusic().scenes[0]!;
    expect(sceneChanged(scene, [...scene.tracks].reverse())).toBe(false);
    expect(sceneChanged(scene, scene.tracks.slice(1))).toBe(true);
    expect(
      sceneChanged(
        scene,
        scene.tracks.map((one) => ({ ...one, volume: 1 })),
      ),
    ).toBe(true);
    expect(sceneChanged(scene, [...scene.tracks, { ...BUILT_TRACKS[8]!, volume: 1 }])).toBe(true);
  });
});
