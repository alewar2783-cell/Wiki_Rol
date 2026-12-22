import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { SheetField } from "@/lib/sheets/variables";
import { StatusChips } from "./status-chips";

const status = (id: string, on: boolean) =>
  ({ id, label: id, kind: "status", value: { on } }) as unknown as SheetField;

const render = (statuses: SheetField[], canEdit: boolean, showAll = false) =>
  renderToStaticMarkup(
    <StatusChips
      statuses={statuses}
      renderStatus={(field) => <b key={field.id}>{field.label}</b>}
      canEdit={canEdit}
      showAll={showAll}
    />,
  );

const some = [status("Mareado", true), status("Dormido", false)];

describe("StatusChips", () => {
  it("muestra solo los puestos y deja agregar los demás", () => {
    const html = render(some, true);
    expect(html).toContain("Mareado");
    expect(html).not.toContain("Dormido");
    expect(html).toContain(es.sheets.statuses.add);
  });

  it("quien solo mira no tiene botón para agregar", () => {
    expect(render(some, false)).not.toContain("<button");
    expect(render([status("Dormido", false)], false)).toContain(es.sheets.statuses.none);
  });

  it("al acomodar se ven todos", () => {
    expect(render(some, true, true)).toContain("Dormido");
  });
});
