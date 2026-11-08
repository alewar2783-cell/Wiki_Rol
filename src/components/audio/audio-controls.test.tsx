import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { es } from "@/i18n/es";
import { AudioControlsView } from "./audio-controls";
import { MiniPlayerView } from "./mini-player";

const noop = () => {};
const base = {
  title: "Taberna",
  connected: false,
  playing: false,
  time: 0,
  duration: 0,
  loop: false,
  onPress: noop,
  onSeek: noop,
  onLoop: noop,
};

describe("AudioControlsView", () => {
  test("si no es la pista actual: botón Reproducir, título y sin barra de progreso", () => {
    const html = renderToStaticMarkup(<AudioControlsView {...base} />);
    expect(html).toContain(`aria-label="${es.audio.play}"`);
    expect(html).toContain("Taberna");
    expect(html).not.toContain(`aria-label="${es.audio.progress}"`);
  });

  test("sin título muestra «Audio»", () => {
    const html = renderToStaticMarkup(<AudioControlsView {...base} title="" />);
    expect(html).toContain(es.audio.untitled);
  });

  test("si es la pista actual y suena: Pausa, barra de progreso y bucle conectados", () => {
    const html = renderToStaticMarkup(
      <AudioControlsView {...base} connected playing time={75} duration={200} loop />,
    );
    expect(html).toContain(`aria-label="${es.audio.pause}"`);
    expect(html).toContain('type="range"');
    expect(html).toContain(`aria-label="${es.audio.progress}"`);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("1:15");
  });

  test("si es la actual pero en pausa, el botón sigue siendo Reproducir", () => {
    const html = renderToStaticMarkup(<AudioControlsView {...base} connected duration={200} />);
    expect(html).toContain(`aria-label="${es.audio.play}"`);
    expect(html).toContain(`aria-label="${es.audio.progress}"`);
  });

  test("en modo compacto no muestra el título", () => {
    const html = renderToStaticMarkup(<AudioControlsView {...base} compact />);
    expect(html).not.toContain("Taberna");
    expect(html).toContain(`aria-label="${es.audio.play}"`);
  });
});

const mini = {
  title: "Batalla",
  coverUrl: null,
  originHref: "/w/eldoria/p/1#b-1",
  originLabel: "La taberna",
  playing: true,
  time: 10,
  duration: 100,
  volume: 0.5,
  loop: false,
  failed: false,
  onToggle: noop,
  onSeek: noop,
  onVolume: noop,
  onLoop: noop,
  onClose: noop,
};

describe("MiniPlayerView", () => {
  test("tiene título, volver al origen, volumen, progreso, bucle y cerrar", () => {
    const html = renderToStaticMarkup(<MiniPlayerView {...mini} />);
    expect(html).toContain(`aria-label="${es.audio.player}"`);
    expect(html).toContain("Batalla");
    expect(html).toContain('href="/w/eldoria/p/1#b-1"');
    expect(html).toContain(es.audio.back);
    expect(html).toContain(`aria-label="${es.audio.volume}"`);
    expect(html).toContain(`aria-label="${es.audio.progress}"`);
    expect(html).toContain(`aria-label="${es.audio.loop}"`);
    expect(html).toContain(`aria-label="${es.audio.close}"`);
    expect(html).toContain(`aria-label="${es.audio.pause}"`);
  });

  test("sin título usa «Audio» y con portada la dibuja", () => {
    const html = renderToStaticMarkup(
      <MiniPlayerView {...mini} title="" coverUrl="/w/eldoria/imagen/x?t=thumb" playing={false} />,
    );
    expect(html).toContain(es.audio.untitled);
    expect(html).toContain("/w/eldoria/imagen/x?t=thumb");
    expect(html).toContain(`aria-label="${es.audio.play}"`);
  });

  test("si falló, avisa en una región aria-live", () => {
    const html = renderToStaticMarkup(<MiniPlayerView {...mini} failed />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain(es.audio.failed);
  });
});
