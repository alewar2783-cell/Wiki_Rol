import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type RollRow, toRollEntry } from "@/lib/dice/log";
import { RollItem } from "./roll-item";

const row: RollRow = {
  id: "r1",
  created_at: "2026-12-20T21:00:00Z",
  session_id: null,
  session_number: null,
  session_title: null,
  player_name: "Marta",
  character_name: "Mara",
  by_gm: false,
  mine: false,
  secret: false,
  visibility: "all",
  source_label: "Percepción",
  expression: "2d20kh1 + 2",
  original_formula: "1d20 + 2",
  modifiers: [{ op: "adv", value: 1 }],
  dice: [[4, 15]],
};
const html = (over: Partial<RollRow>, portraitUrl?: string) =>
  renderToStaticMarkup(
    <RollItem entry={toRollEntry({ ...row, ...over })} portraitUrl={portraitUrl} />,
  );

describe("RollItem", () => {
  it("muestra título, quién, fórmula, total y el descartado en el desglose", () => {
    const out = html({});
    expect(out).toContain("Percepción");
    expect(out).toContain("Mara (Marta)");
    expect(out).toContain("2d20kh1 + 2");
    expect(out).toContain(">17</strong>");
    expect(out).toContain("4 (descartado)");
    expect(out).toContain("1d20 + 2 → 2d20kh1 + 2");
  });

  it("la que se tiró sin internet lo dice sin abrirla, con su día y su hora; las demás no", () => {
    const summary = html({ offline: true }).split("</summary>")[0]!;
    expect(summary).toMatch(/Sin conexión, \d+\/12 \d+:00/);
    expect(html({})).not.toContain("Sin conexión");
  });

  it("el retrato reemplaza a la inicial", () => {
    expect(html({}, "/w/costa/imagen/x")).toContain("/w/costa/imagen/x");
    expect(html({})).toContain(">M</span>");
  });

  it("la secreta que ve el GM lleva la trama y su marca; la pública no", () => {
    const secret = html({ by_gm: true, character_name: null, visibility: "gm" });
    expect(secret).toContain("Secreta");
    expect(secret).toContain("border-dashed");
    expect(html({})).not.toContain("border-dashed");
  });

  it("la secreta que recibe un jugador solo dice que existió, con retrato o sin él", () => {
    const out = html(
      { secret: true, by_gm: true, visibility: "gm", character_name: null },
      "/w/costa/imagen/x",
    );
    expect(out).toContain("El GM tiró en secreto");
    for (const leak of ["Percepción", "2d20", "strong", "details", "/imagen/", "Marta"]) {
      expect(out).not.toContain(leak);
    }
  });
});
