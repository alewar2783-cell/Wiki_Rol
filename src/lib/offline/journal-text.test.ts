import { describe, expect, it } from "vitest";
import { docOfText, isPlainDoc, journalLines, withText } from "./journal-text";

const bold = [{ type: "bold" }];
const doc = (...content: object[]) => ({ type: "doc", content: [{ type: "paragraph", content }] });
const text = (value: string, marks?: { type: string }[]) => ({
  type: "text",
  text: value,
  ...(marks ? { marks } : {}),
});

it("cada línea es un párrafo, un título o un elemento de lista, con los atajos de la web", () => {
  expect(
    journalLines("# Día 5\n\nLlegamos.\r\n- cuerda\n2. dormir\n[ ] pagar\n#sin espacio\n- "),
  ).toEqual([
    { type: "heading_1", text: "Día 5" },
    { type: "paragraph", text: "Llegamos." },
    { type: "bulleted_item", text: "cuerda" },
    { type: "numbered_item", text: "dormir" },
    { type: "todo_item", text: "pagar" },
    { type: "paragraph", text: "#sin espacio" },
    { type: "paragraph", text: "-" },
  ]);
});

describe("withText", () => {
  it("conserva la negrita de lo que no cambió", () => {
    const before = doc(text("El "), text("dragón", bold), text(" duerme"));
    expect(withText(before, "El dragón rojo despierta")).toEqual(
      doc(text("El "), text("dragón", bold), text(" rojo despierta")),
    );
    expect(withText(before, "¡El dragón duerme!")).toEqual(
      doc(text("¡El "), text("dragón", bold), text(" duerme!")),
    );
  });

  it("con un texto largo y todo distinto, no compara de más", () => {
    const long = (word: string) => `${word} `.repeat(1_600).trim();
    expect(withText(doc(text(long("uno"), bold)), long("dos"))).toEqual(doc(text(long("dos"))));
  });

  it("dentro de una palabra en negrita, lo nuevo también va en negrita", () => {
    expect(withText(doc(text("dragn", bold)), "dragón")).toEqual(doc(text("dragón", bold)));
  });

  it("conserva los saltos de línea y los párrafos", () => {
    const before = {
      type: "doc",
      content: [
        { type: "paragraph", content: [text("Uno"), { type: "hardBreak" }, text("dos")] },
        { type: "paragraph", content: [text("tres")] },
      ],
    };
    expect(withText(before, "Uno\ndos\ntres")).toEqual(before);
    expect(withText(before, "Uno\ndos\ntres\ncuatro")).toEqual({
      type: "doc",
      content: [...before.content, { type: "paragraph", content: [text("cuatro")] }],
    });
  });
});

it("lo que tiene una mención o un botón de dados no se cambia sin conexión", () => {
  expect(isPlainDoc(doc(text("a", bold), { type: "hardBreak" }))).toBe(true);
  expect(isPlainDoc(doc(text("a"), { type: "mention", attrs: {} }))).toBe(false);
  expect(isPlainDoc(doc({ type: "dice_button", attrs: {} }))).toBe(false);
  expect(isPlainDoc(docOfText("uno\ndos"))).toBe(true);
});
