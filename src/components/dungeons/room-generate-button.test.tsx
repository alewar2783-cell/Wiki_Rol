import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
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
    expect(html).toContain(esDungeons.roomForm.generate);
    expect(esDungeons.roomForm.generate).toBe("Generar contenido");
  });

  it("mientras trabaja queda desactivado y lo dice", () => {
    const html = render(true);
    expect(html.match(/<button[^>]*data-room-generate[^>]*>/)?.[0]).toMatch(/\sdisabled[=\s>]/);
    expect(html).toContain(esDungeons.roomForm.generating);
    expect(html).not.toContain(esDungeons.roomForm.generate);
  });
});
