import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HubWorld } from "@/server/queries/hub";
import { hubSessionLine, hubSubtitle, HubView } from "./hub-view";
import { inviteCodeFrom } from "./join-by-link";

const base: HubWorld = {
  id: "w1",
  name: "Costa Gris",
  slug: "costa-gris",
  myRole: "player",
  imageUrl: null,
  playthroughCount: 0,
  playthrough: { name: "Mesa del jueves", character: "Mara" },
  companions: [],
  lastSession: null,
};

describe("hubSubtitle", () => {
  it("el GM ve cuántas partidas tiene", () => {
    expect(hubSubtitle({ ...base, myRole: "gm", playthrough: null, playthroughCount: 2 })).toBe(
      "Eres el GM · 2 partidas",
    );
  });

  it("el jugador ve con quién juega y la partida; la sesión va en la fila de abajo", () => {
    const live = { number: 4, title: null, live: true, at: "2026-12-18T21:00:00Z" };
    expect(hubSubtitle({ ...base, lastSession: live })).toBe("Juegas como Mara · Mesa del jueves");
    expect(hubSessionLine({ ...base, lastSession: live })).toBe("Sesión 4 en curso");
    expect(hubSessionLine({ ...base, lastSession: null })).toBe("Sin sesiones todavía");
  });

  it("sin partida activa lo dice", () => {
    expect(hubSubtitle({ ...base, playthrough: null })).toBe("Todavía sin partida");
  });
});

describe("HubView", () => {
  it("una tarjeta por mundo con su imagen y sus compañeros", () => {
    const html = renderToStaticMarkup(
      <HubView
        canCreate
        worlds={[
          {
            ...base,
            imageUrl: "/w/costa-gris/imagen/e1d00000-0000-4000-8000-000000000f77",
            companions: [{ id: "p2", name: "Tobías", portraitUrl: null }],
          },
        ]}
        joinForm={null}
      />,
    );
    expect(html).toContain("¿Adónde ir?");
    expect(html).toContain('href="/w/costa-gris"');
    expect(html).toContain("/w/costa-gris/imagen/e1d00000-0000-4000-8000-000000000f77");
    expect(html).toContain('title="Tobías"');
    expect(html).toContain("Nuevo mundo");
  });

  it("sin mundos invita a crear uno o a unirse", () => {
    const html = renderToStaticMarkup(<HubView worlds={[]} canCreate joinForm={null} />);
    expect(html).toContain("Todavía no tienes mundos");
  });

  it("a quien no está habilitado no le ofrece crear mundos", () => {
    const html = renderToStaticMarkup(<HubView worlds={[]} canCreate={false} joinForm={null} />);
    expect(html).not.toContain("/mundos/nuevo");
    expect(html).toContain("Únete con el enlace");
  });
});

describe("inviteCodeFrom", () => {
  it("saca el código del enlace pegado o acepta el código solo", () => {
    expect(inviteCodeFrom("https://wiki.example/unirse/ABCD2345")).toBe("ABCD2345");
    expect(inviteCodeFrom("  ABCD2345 ")).toBe("ABCD2345");
    expect(inviteCodeFrom("hola mundo")).toBeNull();
    expect(inviteCodeFrom("https://wiki.example/otra/cosa")).toBeNull();
  });
});
