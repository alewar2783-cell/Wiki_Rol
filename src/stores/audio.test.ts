import { beforeEach, describe, expect, test } from "vitest";
import {
  type AudioOrigin,
  type AudioTrack,
  audioUrl,
  isCurrent,
  selectMiniVisible,
  useAudioStore,
} from "./audio";

const A: AudioTrack = {
  worldSlug: "eldoria",
  assetId: "e1d00000-0000-4000-8000-000000000f91",
  title: "Taberna",
  coverAssetId: null,
};
const B: AudioTrack = { ...A, assetId: "e1d00000-0000-4000-8000-000000000f92", title: "Batalla" };
const originA: AudioOrigin = {
  href: "/w/eldoria/p/1#b-1",
  label: "La taberna",
  viewKey: "block:1",
};
const originB: AudioOrigin = { href: "/w/eldoria/p/2#b-2", label: "El campo", viewKey: "block:2" };

const store = () => useAudioStore.getState();

beforeEach(() => {
  useAudioStore.setState(useAudioStore.getInitialState(), true);
});

describe("play (una sola pista, AUD-04)", () => {
  test("reproducir otra pista reemplaza la actual y empieza de cero", () => {
    store().play(A, originA);
    store().tick(42, 100);
    store().play(B, originB);
    expect(store().track).toEqual(B);
    expect(store().origin).toEqual(originB);
    expect(store().time).toBe(0);
    expect(store().playing).toBe(true);
    expect(store().failed).toBe(false);
  });

  test("reproducir la misma pista desde el mismo lugar la reanuda sin reiniciarla", () => {
    store().play(A, originA);
    store().tick(42, 100);
    store().pause();
    store().play(A, originA);
    expect(store().time).toBe(42);
    expect(store().playing).toBe(true);
  });

  test("el mismo audio desde otro bloque cuenta como pista nueva", () => {
    store().play(A, originA);
    store().tick(42, 100);
    store().play(A, originB);
    expect(store().time).toBe(0);
    expect(store().origin).toEqual(originB);
    // el <audio> no cambia de archivo, así que hay que pedirle que vuelva al principio
    expect(store().pendingSeek).toBe(0);
  });

  test("tras un error, volver a pulsar play recarga el archivo para reintentar", () => {
    store().play(A, originA);
    store().fail();
    const before = store().reloads;
    store().play(A, originA);
    expect(store().failed).toBe(false);
    expect(store().playing).toBe(true);
    expect(store().reloads).toBe(before + 1);
  });

  test("el bucle del bloque se aplica al empezar y un fallo anterior se borra", () => {
    store().play(A, originA);
    store().fail();
    store().play(B, originB, { loop: true });
    expect(store().loop).toBe(true);
    expect(store().failed).toBe(false);
  });
});

describe("controles", () => {
  test("toggle alterna y sin pista no hace nada", () => {
    store().toggle();
    expect(store().playing).toBe(false);
    store().play(A, originA);
    store().toggle();
    expect(store().playing).toBe(false);
    store().toggle();
    expect(store().playing).toBe(true);
  });

  test("el volumen se recorta a 0–1", () => {
    store().setVolume(2);
    expect(store().volume).toBe(1);
    store().setVolume(-1);
    expect(store().volume).toBe(0);
    store().setVolume(0.4);
    expect(store().volume).toBe(0.4);
  });

  test("seek pide un salto y lo deja anotado hasta que el reproductor lo hace", () => {
    store().play(A, originA);
    store().seek(30);
    expect(store().time).toBe(30);
    expect(store().pendingSeek).toBe(30);
    store().clearSeek();
    expect(store().pendingSeek).toBeNull();
  });

  test("close limpia la pista y el origen", () => {
    store().play(A, originA);
    store().close();
    expect(store().track).toBeNull();
    expect(store().origin).toBeNull();
    expect(store().playing).toBe(false);
  });

  test("fail corta la reproducción y lo anota", () => {
    store().play(A, originA);
    store().fail();
    expect(store().failed).toBe(true);
    expect(store().playing).toBe(false);
  });
});

describe("vistas montadas y mini-reproductor", () => {
  test("sin pista no hay mini-reproductor", () => {
    expect(selectMiniVisible(store())).toBe(false);
  });

  test("con la pista y sin su bloque a la vista, aparece", () => {
    store().play(A, originA);
    expect(selectMiniVisible(store())).toBe(true);
  });

  test("con el bloque de origen montado, se esconde", () => {
    store().play(A, originA);
    store().registerView("block:1");
    expect(selectMiniVisible(store())).toBe(false);
  });

  test("dos vistas con la misma clave: hasta que se va la última, sigue escondido", () => {
    store().play(A, originA);
    const off1 = store().registerView("block:1");
    const off2 = store().registerView("block:1");
    expect(store().views["block:1"]).toBe(2);
    off1();
    expect(selectMiniVisible(store())).toBe(false);
    off2();
    expect(selectMiniVisible(store())).toBe(true);
  });

  test("una vista de otro origen no esconde el mini", () => {
    store().play(A, originA);
    store().registerView("block:2");
    expect(selectMiniVisible(store())).toBe(true);
  });

  test("isCurrent compara la pista y la vista de origen", () => {
    store().play(A, originA);
    expect(isCurrent(store(), A.assetId, "block:1")).toBe(true);
    expect(isCurrent(store(), A.assetId, "block:2")).toBe(false);
    expect(isCurrent(store(), B.assetId, "block:1")).toBe(false);
  });
});

describe("restore", () => {
  const saved = {
    volume: 0.3,
    track: {
      worldSlug: "eldoria",
      assetId: A.assetId,
      title: "Taberna",
      coverAssetId: null,
      originHref: "/w/eldoria/p/1#b-1",
      originLabel: "La taberna",
      viewKey: "block:1",
      time: 12,
    },
  };

  test("deja la pista en pausa en su minuto, con su origen", () => {
    store().restore(saved);
    expect(store().volume).toBe(0.3);
    expect(store().track).toEqual(A);
    expect(store().origin).toEqual(originA);
    expect(store().time).toBe(12);
    expect(store().playing).toBe(false);
    expect(store().pendingSeek).toBe(12);
  });

  test("sin pista guardada solo restaura el volumen", () => {
    store().restore({ volume: 0.5, track: null });
    expect(store().volume).toBe(0.5);
    expect(store().track).toBeNull();
  });
});

describe("audioUrl", () => {
  test("es la dirección estable del audio dentro de su mundo", () => {
    expect(audioUrl(A)).toBe(`/w/eldoria/audio/${A.assetId}`);
  });
});
