import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esDungeons } from "@/i18n/dungeons";
import { DoorMenu } from "./door-menu";

const noop = () => {};
const render = (kind: "normal" | "locked" | "secret", pending = false) =>
  renderToStaticMarkup(
    <DoorMenu kind={kind} pending={pending} onKind={noop} onDelete={noop} onClose={noop} />,
  );

describe("DoorMenu", () => {
  it("ofrece los tres tipos y borrar", () => {
    const html = render("normal");
    expect(html).toContain("data-door-menu");
    for (const kind of ["normal", "locked", "secret"] as const) {
      expect(html).toContain(`data-door-kind="${kind}"`);
      expect(html).toContain(esDungeons.doorKinds[kind]);
    }
    expect(html).toContain("data-door-delete");
    expect(html).toContain(esDungeons.doorMenu.delete);
  });

  it("marca el tipo actual de la puerta", () => {
    expect(render("locked")).toMatch(/data-door-kind="locked"[^>]*aria-pressed="true"/);
    expect(render("locked")).toMatch(/data-door-kind="normal"[^>]*aria-pressed="false"/);
  });

  it("mientras guarda deshabilita los botones", () => {
    expect(render("normal", true)).toMatch(/data-door-delete=""[^>]*disabled/);
  });
});
