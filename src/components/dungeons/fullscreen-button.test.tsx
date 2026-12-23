import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { FullscreenButtonView } from "./fullscreen-button";

const render = (supported: boolean, active: boolean) =>
  renderToStaticMarkup(
    <FullscreenButtonView supported={supported} active={active} onToggle={() => {}} />,
  );

describe("FullscreenButtonView", () => {
  it("se oculta si el navegador no soporta la pantalla completa", () => {
    expect(render(false, false)).toBe("");
  });

  it("ofrece «Pantalla completa» y, ya en ella, «Salir de pantalla completa»", () => {
    const enter = render(true, false);
    expect(enter).toContain(esDungeons.player.fullscreen);
    expect(enter).toContain('aria-pressed="false"');
    const exit = render(true, true);
    expect(exit).toContain(esDungeons.player.exitFullscreen);
    expect(exit).toContain('aria-pressed="true"');
  });

  it("es un botón de verdad", () => {
    expect(render(true, false)).toContain('type="button"');
  });
});
