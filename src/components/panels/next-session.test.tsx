import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GameSession } from "@/server/queries/sessions";
import { NextSessionCard } from "./next-session";

const session = (over: Partial<GameSession>): GameSession => ({
  id: "s3",
  number: 3,
  title: "El faro",
  startedAt: "2026-12-10T21:00:00Z",
  endedAt: "2026-12-11T00:30:00Z",
  auto: false,
  playthroughId: "p1",
  summaryPageId: null,
  ...over,
});

const render = (sessions: GameSession[], report = false) =>
  renderToStaticMarkup(<NextSessionCard worldSlug="costa" sessions={sessions} report={report} />);

describe("NextSessionCard", () => {
  it("después de una sesión terminada anuncia la siguiente y dice cuál fue la última", () => {
    const html = render([session({})]);
    expect(html).toContain("Sesión 4");
    expect(html).toContain("La última fue Sesión 3: El faro");
    // sin resumen visible y sin ser el GM, no hay a dónde ir
    expect(html).not.toContain("<a");
  });

  it("una sesión sin terminar se marca en curso", () => {
    const html = render([session({ endedAt: null })]);
    expect(html).toContain("Sesión en curso");
    expect(html).toContain("Sesión 3: El faro");
  });

  it("lleva al resumen si se puede ver, o al informe si es el GM", () => {
    expect(render([session({ summaryPageId: "pg1" })])).toContain('href="/w/costa/');
    expect(render([session({})], true)).toContain('href="/w/costa/sesiones/s3"');
  });

  it("sin sesiones todavía", () => {
    const html = render([]);
    expect(html).toContain("Sesión 1");
    expect(html).toContain("Todavía no jugaron ninguna sesión.");
  });
});
