import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeView } from "./code-block";
import { TableView } from "./table-view";

describe("tabla y código para quien lee", () => {
  it("la tabla con encabezado usa <th> en la primera fila", () => {
    const html = renderToStaticMarkup(
      <TableView
        table={{
          header: true,
          rows: [
            ["Objeto", "Peso"],
            ["Daga", "1"],
          ],
        }}
      />,
    );
    expect(html).toContain("<thead>");
    expect(html).toContain(">Objeto</th>");
    expect(html).toContain(">Daga</td>");
  });

  it("sin encabezado todas las filas son de datos", () => {
    const html = renderToStaticMarkup(<TableView table={{ header: false, rows: [["a", "b"]] }} />);
    expect(html).not.toContain("<thead>");
    expect(html).toContain(">a</td>");
  });

  it("el texto de una celda no se interpreta como HTML", () => {
    const html = renderToStaticMarkup(
      <TableView table={{ header: false, rows: [["<img src=x onerror=alert(1)>"]] }} />,
    );
    expect(html).not.toContain("<img");
  });

  it("el código se muestra tal cual, con el lenguaje como etiqueta", () => {
    const html = renderToStaticMarkup(<CodeView code={"a < b"} language="ts" />);
    expect(html).toContain("a &lt; b");
    expect(html).toContain(">ts<");
  });
});
