import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { BlockView } from "./block-view";
import { AudioBlockEditorView } from "./audio-block";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ usePathname: () => "/w/eldoria/p/la-taberna-aabbccdd" }));

const ID = "e1d00000-0000-4000-8000-000000000f91";
const noop = () => {};
const base = {
  worldSlug: "eldoria",
  blockId: "b1",
  uploading: false,
  warning: null,
  error: null,
  coverUploading: false,
  onPick: noop,
  onTitle: noop,
  onLoop: noop,
  onPickCover: noop,
};

describe("AudioBlockEditorView (editor del GM)", () => {
  test("sin audio ofrece elegir uno, con los cuatro formatos", () => {
    const html = renderToStaticMarkup(<AudioBlockEditorView {...base} content={{}} />);
    expect(html).toContain(es.audio.pick);
    expect(html).toContain('type="file"');
    for (const ext of [".mp3", ".ogg", ".wav", ".m4a"]) expect(html).toContain(ext);
  });

  test("subiendo muestra el estado y el aviso de peso", () => {
    const html = renderToStaticMarkup(
      <AudioBlockEditorView {...base} content={{}} uploading warning={es.audio.warnBig} />,
    );
    expect(html).toContain(es.audio.uploading);
    expect(html).toContain(es.audio.warnBig);
  });

  test("con un error lo muestra", () => {
    const html = renderToStaticMarkup(
      <AudioBlockEditorView {...base} content={{}} error={es.audio.errors.tooBig} />,
    );
    expect(html).toContain(es.audio.errors.tooBig);
  });

  test("con audio: título editable vacío, Repetir, portada y los controles", () => {
    const html = renderToStaticMarkup(
      <AudioBlockEditorView {...base} content={{ asset_id: ID, loop: true }} />,
    );
    expect(html).toContain(`placeholder="${es.audio.titlePlaceholder}"`);
    expect(html).toContain(es.audio.loopLabel);
    expect(html).toContain("checked");
    expect(html).toContain(es.audio.cover);
    expect(html).toContain(`aria-label="${es.audio.play}"`);
  });
});

describe("BlockView con un bloque de audio", () => {
  const block = (content: Record<string, unknown>) => ({
    id: "b1",
    type: "audio",
    content,
    props: {},
    position: "a0",
    knownByActive: true,
    visibility: null,
    visibleTo: [],
    updatedAt: "",
    children: [],
  });
  const view = (content: Record<string, unknown>) =>
    renderToStaticMarkup(<BlockView blocks={[block(content)]} images={{}} worldSlug="eldoria" />);

  test("sin asset no dibuja nada", () => {
    expect(view({})).not.toContain(es.audio.play);
  });

  test("con asset muestra el título y el botón Reproducir", () => {
    const html = view({ asset_id: ID, title: "Taberna" });
    expect(html).toContain("Taberna");
    expect(html).toContain(`aria-label="${es.audio.play}"`);
  });

  test("sin título muestra «Audio»", () => {
    expect(view({ asset_id: ID })).toContain(es.audio.untitled);
  });
});
