import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { ModeCapsule } from "./mode-capsule";

const render = (editing: boolean, directing: boolean) =>
  renderToStaticMarkup(<ModeCapsule editing={editing} directing={directing} onMode={() => {}} />);
const button = (html: string, name: string) =>
  html.match(new RegExp(`<button[^>]*data-${name}-toggle[^>]*>`))?.[0] ?? "";

describe("ModeCapsule", () => {
  it("mirando, «Ver» está prendido y se ofrecen Editar y Dirigir", () => {
    const html = render(false, false);
    expect(button(html, "view")).toContain('aria-pressed="true"');
    expect(button(html, "edit")).toContain('aria-pressed="false"');
    expect(button(html, "direct")).toContain('aria-pressed="false"');
    expect(html).toContain(esDungeons.edit);
    expect(html).toContain(esDungeons.play.direct);
  });

  it("editando, el botón dice Listo y está prendido", () => {
    const html = render(true, false);
    expect(button(html, "edit")).toContain('aria-pressed="true"');
    expect(button(html, "view")).toContain('aria-pressed="false"');
    expect(html).toContain(esDungeons.done);
  });

  it("dirigiendo, el botón dice Listo y está prendido", () => {
    const html = render(false, true);
    expect(button(html, "direct")).toContain('aria-pressed="true"');
    expect(html).toContain(esDungeons.play.directDone);
  });

  it("Dirigir se ve también en pantallas chicas; Editar no", () => {
    const html = render(false, false);
    expect(button(html, "edit")).toContain("hidden!");
    expect(button(html, "direct")).not.toContain("hidden!");
  });
});
