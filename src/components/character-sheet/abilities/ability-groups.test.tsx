import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import type { SheetAbility } from "@/lib/sheets/abilities";
import { AbilityGroups, type AbilityGroupsProps } from "./ability-groups";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const ability = (name: string, category: string | null, description = ""): SheetAbility => ({
  id: name,
  name,
  category,
  level: null,
  rangeText: null,
  description,
  pageId: null,
  costs: [],
  usesMax: null,
  usesCurrent: null,
  recovery: "manual",
  isActive: true,
  starred: false,
  isHidden: false,
  notify: "all",
  useName: null,
  useKind: null,
  useRounds: null,
  useMode: "renew",
  catalogAbilityId: null,
  position: "a0",
  passiveLines: [],
  useLines: [],
});

const list = [
  ability("Chispa", "Trucos", "Primera línea\nSegunda línea"),
  ability("Eco", "Trucos por aprender"),
  ability("Guardián", "Ayudantes / Fijos"),
];

const render = (over: Partial<AbilityGroupsProps> = {}) =>
  renderToStaticMarkup(
    <AbilityGroups
      sheetId="s"
      sheetHref="/w/eldoria/fichas/s"
      abilities={list}
      categories={["Trucos", "Ayudantes / Fijos", "Trucos por aprender"]}
      costContext={{ fields: [], items: [] }}
      use={null}
      onStar={null}
      images={{}}
      {...over}
    />,
  );

describe("AbilityGroups", () => {
  test("los subgrupos van dentro de su categoría", () => {
    const html = render();
    const at = (label: string) => html.indexOf(`<section aria-label="${label}"`);
    expect(at("Trucos")).toBeGreaterThan(-1);
    expect(at("Por aprender")).toBeGreaterThan(at("Trucos"));
    expect(at("Ayudantes")).toBeGreaterThan(at("Por aprender"));
    expect(at("Fijos")).toBeGreaterThan(at("Ayudantes"));
    expect(at("Trucos por aprender")).toBe(-1);
  });

  test("por defecto son tarjetas abiertas con toda la descripción y botón para comprimir", () => {
    const html = render();
    expect(html).toContain("Primera línea\nSegunda línea");
    expect(html).toContain(`aria-label="${es.abilities.look.collapse("Chispa")}"`);
    expect(html).toContain("/habilidad/Chispa");
  });

  test("en lista arrancan cerradas", () => {
    const html = render({ list: true });
    expect(html).toContain(`aria-label="${es.abilities.look.expand("Chispa")}"`);
    expect(html).not.toContain("Segunda línea");
  });

  test("solo lo muy largo ofrece «Ver más»", () => {
    expect(render()).not.toContain(es.abilities.look.seeMore);
    const long = [ability("Largo", "Trucos", Array(14).fill("renglón").join("\n"))];
    const html = render({ abilities: long });
    expect(html).toContain(es.abilities.look.seeMore);
    expect(html).toContain("line-clamp-10");
  });

  test("con root muestra solo lo de adentro y no repite su título", () => {
    const html = render({ root: "Ayudantes" });
    expect(html).not.toContain('<section aria-label="Ayudantes"');
    expect(html).toContain('<section aria-label="Fijos"');
    expect(html).not.toContain("Chispa");
    expect(render({ root: "Ayudantes / Fijos" })).toContain("Guardián");
  });

  test("un root sin nada avisa", () => {
    expect(render({ root: "Otra" })).toContain(es.abilities.empty);
    expect(render({ root: "Trucos", query: "zzz" })).toContain(es.abilities.noResults);
  });
});

describe("el orden que eligió el jugador", () => {
  const places = (html: string, names: string[]) => names.map((name) => html.indexOf(`>${name}<`));
  const sorted = (list: number[]) => list.every((one, i) => i === 0 || one > list[i - 1]!);

  test("ordena los grupos y las habilidades de cada uno", () => {
    const html = render({
      abilities: [...list, ability("Brisa", "Trucos")],
      order: { categoryOrder: ["Ayudantes", "Trucos"], abilityOrder: ["Brisa", "Chispa"] },
    });
    expect(sorted(places(html, ["Ayudantes", "Guardián", "Trucos", "Brisa", "Chispa"]))).toBe(true);
  });

  test("sin acomodar no hay asas", () => {
    expect(render()).not.toContain("Mover ");
  });

  test("lo que el GM oculta no se puede mover: el orden guardado lo delataría", () => {
    const html = render({
      abilities: [
        ...list,
        ability("Brisa", "Trucos"),
        { ...ability("Secreta", "Trucos"), isHidden: true },
        { ...ability("Traición", "Pactos"), isHidden: true },
      ],
      onOrder: () => {},
    });
    expect(html).toContain("Mover Chispa, 1 de 2");
    expect(html).toContain("Mover Trucos");
    expect(html).not.toContain("Mover Secreta");
    expect(html).not.toContain("Mover Pactos");
    expect(html).not.toContain('data-sort-row="Pactos"');
  });
});
