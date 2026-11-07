import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { SheetMiniInfo, SheetView } from "@/lib/sheets/variables";
import { MiniHeader } from "./mini-header";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/server/actions/minis", () => ({
  assignMini: vi.fn(),
  deleteMini: vi.fn(),
  dismissMini: vi.fn(),
  releaseMini: vi.fn(),
  restoreMini: vi.fn(),
  updateMini: vi.fn(),
}));

const mini = (extra: Partial<SheetMiniInfo> = {}): SheetMiniInfo => ({
  name: "Lobo gris",
  ownerParticipationId: "p1",
  ownerCharacterName: "Lyra",
  durationKind: "rounds",
  roundsLeft: 3,
  dismissed: false,
  starred: false,
  templateName: "Compañero",
  ...extra,
});

const sheet = (extra: Partial<SheetMiniInfo> = {}, viewer: SheetView["viewer"] = "owner") =>
  ({
    id: "s1",
    worldId: "w",
    kind: "mini",
    participationId: null,
    mini: mini(extra),
    playthroughId: "pt",
    pageId: "pg",
    templateId: "t",
    appliedVersion: 1,
    viewer,
    character: { name: "Lobo gris", playerName: null, portraitAssetId: null },
    modules: [],
    fields: [],
  }) satisfies SheetView;

const participations = [
  { id: "p1", name: "Lyra" },
  { id: "p2", name: "Tork" },
];

function render(options: {
  sheet?: SheetView;
  isGm?: boolean;
  canEdit?: boolean;
  ownerSheetHref?: string | null;
}) {
  return renderToStaticMarkup(
    <MiniHeader
      worldSlug="eldoria"
      sheet={options.sheet ?? sheet()}
      ownerSheetHref={
        options.ownerSheetHref === undefined ? "/w/eldoria/fichas/owner" : options.ownerSheetHref
      }
      isGm={options.isGm ?? false}
      canEdit={options.canEdit ?? true}
      participations={participations}
    />,
  );
}

describe("MiniHeader", () => {
  test("el dueño puede despedir, soltar y borrar, pero no asignar", () => {
    const html = render({});
    expect(html).toContain("Despedir");
    expect(html).toContain("Soltar");
    expect(html).toContain("Borrar");
    expect(html).not.toContain("Asignar a");
    expect(html).not.toContain("Traer de vuelta");
  });

  test("el GM ve «Asignar a…» con los personajes de la partida", () => {
    const html = render({ isGm: true });
    expect(html).toContain("Asignar a");
    expect(html).toContain("Tork");
  });

  test("vuelve a la ficha del dueño", () => {
    const html = render({});
    expect(html).toContain("Volver a la ficha de Lyra");
    expect(html).toContain('href="/w/eldoria/fichas/owner"');
  });

  test("sin dueño vuelve a Fichas y no hay nada que soltar", () => {
    const html = render({
      sheet: sheet({ ownerParticipationId: null, ownerCharacterName: null }),
      ownerSheetHref: "/w/eldoria/fichas",
      isGm: true,
    });
    expect(html).toContain("Volver a Fichas");
    expect(html).not.toContain("Soltar");
    expect(html).toContain("Asignar a");
  });

  test("deja cambiar la duración: rondas, hasta descansar o ninguna", () => {
    const html = render({});
    expect(html).toContain(">Rondas<");
    expect(html).toContain("Hasta descansar");
    expect(html).toContain("Sin duración");
    expect(html).toContain('value="3"');
  });

  test("una despedida se puede traer de vuelta y no se edita", () => {
    const html = render({ sheet: sheet({ dismissed: true }) });
    expect(html).toContain("Traer de vuelta");
    expect(html).toContain("Despedida");
    expect(html).not.toContain("Despedir");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("aria-pressed");
  });

  test("el GM puede guardar la mini-ficha como modelo; el dueño no", () => {
    expect(render({ isGm: true })).toContain("Guardar como modelo");
    expect(render({})).not.toContain("Guardar como modelo");
  });

  test("un modelo solo vuelve al catálogo y no ofrece las acciones de una mini-ficha", () => {
    const model = {
      ...sheet({ ownerParticipationId: null, ownerCharacterName: null }),
      kind: "model",
    } as SheetView;
    const html = render({ sheet: model, isGm: true, ownerSheetHref: null });
    expect(html).toContain("Volver al catálogo");
    expect(html).toContain('href="/w/eldoria/catalogo?tab=minifichas"');
    expect(html).not.toContain("Despedir");
    expect(html).not.toContain("Soltar");
    expect(html).not.toContain("Borrar");
    expect(html).not.toContain("Asignar a");
  });

  test("un compañero no ve ninguna acción", () => {
    const html = render({ sheet: sheet({}, "mate"), canEdit: false });
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<select");
    expect(html).toContain("3 rondas");
  });
});
