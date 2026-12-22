import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PeopleGroup, Person } from "@/lib/people/people";
import { PeopleView } from "./people-view";

const person = (over: Partial<Person>): Person => ({
  id: "1",
  name: "Nube",
  href: "/w/x/fichas/1",
  note: "Pau · Maga",
  image: null,
  life: null,
  hidden: false,
  ...over,
});
const group = (people: Person[]): PeopleGroup => ({
  key: "p",
  kind: "playthrough",
  title: "Partida: Brisa",
  people,
  folders: [],
});

describe("PeopleView", () => {
  for (const asList of [false, true]) {
    it(`${asList ? "en lista" : "en tarjetas"}: enlace, quién lo juega y vida con nombre accesible`, () => {
      const html = renderToStaticMarkup(
        <PeopleView
          asList={asList}
          groups={[group([person({ life: { label: "Vida", current: 5, max: 10 } })])]}
        />,
      );
      expect(html).toContain('href="/w/x/fichas/1"');
      expect(html).toContain("Pau · Maga");
      expect(html).toContain('aria-label="Vida: 5 de 10"');
      expect(html).toContain("width:50%");
    });
  }

  it("sin vida no dibuja una barra, y sin marca no dice que está oculto", () => {
    const html = renderToStaticMarkup(<PeopleView asList={false} groups={[group([person({})])]} />);
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain("Oculto");
  });
});
