import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { WorldMini } from "@/lib/sheets/minis";
import { InvokeMini } from "./invoke-mini";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/minis", () => ({ takeWorldMini: vi.fn() }));

const model = (name: string): WorldMini => ({
  id: `id-${name}`,
  name,
  templateName: "Compañero",
  primaryResourceLabel: null,
});

describe("InvokeMini", () => {
  test("lista los modelos con su botón Invocar", () => {
    const html = renderToStaticMarkup(
      <InvokeMini
        worldSlug="eldoria"
        playthroughId="pt"
        ownerParticipationId="p1"
        models={[model("Lobo"), model("Búho")]}
      />,
    );
    expect(html).toContain("Invocar del catálogo");
    expect(html).toContain("Lobo");
    expect(html).toContain("Búho");
    expect(html.match(/>Invocar</g)?.length).toBe(2);
  });

  test("sin modelos no pinta nada", () => {
    expect(
      renderToStaticMarkup(
        <InvokeMini worldSlug="eldoria" playthroughId="pt" ownerParticipationId="p1" models={[]} />,
      ),
    ).toBe("");
  });
});
