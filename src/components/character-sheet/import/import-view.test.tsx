import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { esSheetImport } from "@/i18n/sheet-import";
import { planSchema } from "@/lib/sheets/import/plan";
import { ImportView, type ImportViewProps } from "./import-view";

// Datos inventados. Se prueba la pantalla pura: lo que ve quien importa.
const noop = () => undefined;
const base: ImportViewProps = {
  text: "",
  error: null,
  busy: null,
  batch: null,
  plan: null,
  picks: new Set(),
  review: [],
  reviewPicks: new Set(),
  result: null,
  hasNext: false,
  history: [],
  undone: false,
  onText: noop,
  onFile: noop,
  onPreview: noop,
  onClear: noop,
  onTogglePick: noop,
  onToggleReview: noop,
  onApply: noop,
  onNext: noop,
  onUndo: noop,
  visible: {},
  onMore: noop,
};

const plan = planSchema.parse({
  valores: [
    {
      clave: "fuerza",
      estado: "pisa",
      nombre: "Fuerza",
      tipo: "number",
      actual: { number: 16 },
      nuevo: { number: 18 },
    },
    {
      clave: "vida",
      estado: "entra",
      nombre: "Vida",
      tipo: "resource",
      actual: { current: 0, max: 0 },
      nuevo: { current: 5, max: 9 },
    },
    {
      clave: "suerte",
      estado: "igual",
      nombre: "Suerte",
      tipo: "number",
      actual: { number: 2 },
      nuevo: { number: 2 },
    },
  ],
  nuevos: [
    {
      indice: 0,
      estado: "entra",
      nombre: "Monedas raras",
      tipo: "number",
      nuevo: { number: 3 },
      nombre_repetido: true,
    },
  ],
  notas: [{ indice: 0, estado: "entra", titulo: "Historia" }],
});

describe("ImportView", () => {
  it("al principio pide pegar o subir, y no muestra ninguna vista previa", () => {
    const html = renderToStaticMarkup(<ImportView {...base} />);
    expect(html).toContain(esSheetImport.pasteLabel);
    expect(html).toContain(esSheetImport.upload);
    expect(html).toContain(esSheetImport.historyEmpty);
    expect(html).not.toContain(esSheetImport.groups.enters);
  });

  it("muestra campo por campo lo de ahora y lo que quedaría", () => {
    const html = renderToStaticMarkup(
      <ImportView
        {...base}
        plan={plan}
        batch={{ at: 0, total: 2, name: "stats" }}
        picks={new Set(["v:vida", "n:0", "t:0"])}
      />,
    );
    expect(html).toContain("Fuerza");
    expect(html).toContain("16");
    expect(html).toContain("18");
    expect(html).toContain("5 / 9");
    expect(html).toContain(esSheetImport.groups.replaces);
    expect(html).toContain(esSheetImport.repeatedName);
    expect(html).toContain(esSheetImport.batchOf(1, 2));
    expect(html).toContain(esSheetImport.apply(3));
    // Lo que se pisa viene sin tildar
    expect(html).toMatch(/aria-label="Fuerza"(?![^>]*checked)/);
  });

  it("las líneas dudosas quedan aparte y no frenan nada", () => {
    const html = renderToStaticMarkup(
      <ImportView
        {...base}
        plan={plan}
        batch={{ at: 0, total: 1, name: null }}
        review={[{ id: "cv:0", name: "poder", reason: esSheetImport.reasons.invalido, raw: {} }]}
      />,
    );
    expect(html).toContain(esSheetImport.groups.review);
    expect(html).toContain(esSheetImport.reasons.invalido);
  });

  it("una lista larga muestra de a poco", () => {
    const many = planSchema.parse({
      valores: Array.from({ length: 100 }, (_, index) => ({
        clave: `c${index}`,
        estado: "entra",
        nombre: `Campo ${index}`,
        tipo: "number",
        nuevo: { number: index },
      })),
      nuevos: [],
      notas: [],
    });
    const html = renderToStaticMarkup(
      <ImportView {...base} plan={many} batch={{ at: 0, total: 1, name: null }} />,
    );
    expect(html).toContain("Campo 29");
    expect(html).not.toContain("Campo 30<");
    expect(html).toContain(esSheetImport.showMore(30));
  });

  it("después de importar ofrece seguir con la tanda siguiente, y las importaciones se deshacen de a una", () => {
    const html = renderToStaticMarkup(
      <ImportView
        {...base}
        result={{ fields: 2, created: 1, notes: 3 }}
        batch={{ at: 0, total: 3, name: null }}
        hasNext
        history={[
          {
            id: "a",
            createdAt: "2026-12-19T12:00:00Z",
            undone: false,
            undoable: true,
            fields: 2,
            created: 1,
            notes: 3,
            objects: 0,
          },
          {
            id: "b",
            createdAt: "2026-12-19T11:00:00Z",
            undone: false,
            undoable: false,
            fields: 1,
            created: 0,
            notes: 0,
            objects: 2,
          },
        ]}
      />,
    );
    expect(html).toContain(esSheetImport.done(2, 1, 3));
    expect(html).toContain(esSheetImport.next(2, 3));
    expect(html).toContain(esSheetImport.historyWait);
    expect(html.match(new RegExp(`>${esSheetImport.undo}<`, "g"))).toHaveLength(1);
  });

  it("un texto raro de la IA se muestra como texto, no como HTML", () => {
    const evil = planSchema.parse({
      valores: [],
      nuevos: [
        {
          indice: 0,
          estado: "entra",
          nombre: "<img src=x onerror=alert(1)>",
          tipo: "text",
          nuevo: { text: "<script>1</script>" },
        },
      ],
      notas: [],
    });
    const html = renderToStaticMarkup(
      <ImportView {...base} plan={evil} batch={{ at: 0, total: 1, name: null }} />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
  });
  it("muestra los objetos nuevos y los que ya estaban, sin jerga", () => {
    const withObjects = planSchema.parse({
      valores: [],
      nuevos: [],
      notas: [],
      objetos: [
        {
          indice: 0,
          estado: "entra",
          ref: "daga",
          nombre: "Daga de ejemplo",
          nuevo: { cantidad: 2, tipos: ["Poli", "Arma"], rareza: "Raro", equipado: true, usos: 5 },
          avisos: ["espacio_lleno", "tipo_fuera_de_lista"],
        },
        {
          indice: 1,
          estado: "pisa",
          ref: "escudo",
          nombre: "Escudo",
          item_id: "i1",
          actual: { nombre: "Escudo", cantidad: 1, tipos: [], rareza: null },
          nuevo: { nombre: "Escudo", cantidad: 4, tipos: [], rareza: null },
        },
      ],
    });
    const html = renderToStaticMarkup(
      <ImportView
        {...base}
        plan={withObjects}
        picks={new Set(["o:0"])}
        batch={{ at: 0, total: 1, name: null }}
      />,
    );
    expect(html).toContain(esSheetImport.groups.objects);
    expect(html).toContain(esSheetImport.groups.objectsUpdated);
    expect(html).toContain("Daga de ejemplo");
    expect(html).toContain("2 unidades · Poli, Arma · Raro · equipado · 5 usos");
    expect(html).toContain("Cantidad: 1 → 4");
    expect(html).toContain(esSheetImport.objectNotices.espacio_lleno);
    expect(html).toContain(esSheetImport.apply(1));
    expect(html).not.toMatch(/\bref\b|JSON/);
  });
});
