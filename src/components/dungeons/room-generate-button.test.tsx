import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { RoomGenerateButtonView } from "./room-generate-button";

const noop = () => {};
const render = (pending = false) =>
  renderToStaticMarkup(<RoomGenerateButtonView pending={pending} onClick={noop} />);

describe("RoomGenerateButtonView", () => {
  it("es un botón «Generar contenido» que no envía el formulario", () => {
    const html = render();
    const button = html.match(/<button[^>]*data-room-generate[^>]*>/)?.[0] ?? "";
    expect(button).toContain('type="button"');
    expect(button).not.toMatch(/\sdisabled[=\s>]/);
    expect(html).toContain(es.dungeons.roomForm.generate);
    expect(es.dungeons.roomForm.generate).toBe("Generar contenido");
  });

  it("mientras trabaja queda desactivado y lo dice", () => {
    const html = render(true);
    expect(html.match(/<button[^>]*data-room-generate[^>]*>/)?.[0]).toMatch(/\sdisabled[=\s>]/);
    expect(html).toContain(es.dungeons.roomForm.generating);
    expect(html).not.toContain(es.dungeons.roomForm.generate);
  });

  it("la confirmación avisa que se pierden los pines resueltos y «visible para jugadores»", () => {
    const text = es.dungeons.roomForm.generateConfirm;
    expect(text).toContain("pines resueltos");
    expect(text).toContain("todas las partidas");
    expect(text).toContain("Visible para jugadores");
  });
});
