import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { esCombat } from "@/i18n/combat";
import { emptyTally } from "@/lib/combat/compare";
import type { SavedFight } from "@/lib/combat/saved-fights";
import { CompareResults } from "./compare-results";
import { CompareView, parseSeed } from "./compare-view";
import { SavedView } from "./saved-view";
import { SimTabs } from "./sim-tabs";
import { Simulator } from "./simulator";

vi.mock("@/server/actions/combat", () => ({ loadCombatant: vi.fn() }));

const noop = () => undefined;
const fight: SavedFight = {
  id: "g1",
  name: "Puente viejo",
  savedAt: 0,
  seed: 9,
  result: "Gana Bando 1 en la ronda 3.",
  setup: { sides: [] },
};

describe("Simulator", () => {
  it("abre en «Armar», con las cuatro pestañas", () => {
    const html = renderToStaticMarkup(
      <Simulator worldSlug="w" worldId="m" userId="u" roster={[]} />,
    );
    for (const label of Object.values(esCombat.tabs).slice(1, 5)) expect(html).toContain(label);
    expect(html).toContain(esCombat.tabs.noFight);
  });

  it("marca la pestaña elegida", () => {
    const html = renderToStaticMarkup(<SimTabs tab="compare" onSelect={noop} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});

describe("Comparar", () => {
  it("sin las dos variantes no se puede comparar", () => {
    const html = renderToStaticMarkup(
      <CompareView saved={[]} current={() => "no"} fromSaved={() => "no"} />,
    );
    const end = html.indexOf(`${esCombat.compare.run}</button>`);
    expect(html.slice(html.lastIndexOf("<button", end), end)).toContain(" disabled=");
  });

  it("muestra los promedios de A y B", () => {
    const tally = (wins: number) => ({ ...emptyTally(), runs: 4, rounds: 10, wins: [wins, 0] });
    const html = renderToStaticMarkup(
      <CompareResults
        tallies={[tally(3), tally(1)]}
        sideNames={[
          ["Norte", "Sur"],
          ["Norte", "Sur"],
        ]}
        seed={5}
      />,
    );
    expect(html).toContain(esCombat.compare.wins("Norte"));
    expect(html).toContain("75 %");
    expect(html).toContain("25 %");
    expect(html).toContain("2,5");
  });

  it("solo acepta semillas enteras de 32 bits", () => {
    expect(parseSeed(" 42 ")).toBe(42);
    for (const bad of ["", "-1", "1.5", "4294967296", "x"]) expect(parseSeed(bad)).toBeNull();
  });
});

describe("Guardadas", () => {
  const render = (saved: SavedFight[]) =>
    renderToStaticMarkup(<SavedView saved={saved} onOpen={noop} onReplay={noop} onRemove={noop} />);

  it("dice que se guardan solo en este navegador", () => {
    const html = render([]);
    expect(html).toContain(esCombat.saved.local);
    expect(html).toContain(esCombat.saved.empty);
  });

  it("cada pelea se abre, se repite (si tiene semilla) o se borra", () => {
    const html = render([fight]);
    expect(html).toContain(fight.result);
    expect(html).toContain(esCombat.saved.replayLabel(fight.name));
    expect(render([{ ...fight, seed: null }])).not.toContain(
      esCombat.saved.replayLabel(fight.name),
    );
  });
});
