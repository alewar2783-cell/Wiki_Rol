// Pruebas de la mudanza con una bóveda FALSA inventada (pruebas/boveda-falsa). Sin base de datos.
// Se corren con: node --test scripts/mudanza-obsidian/pruebas/
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { crearResolvedor, separarFrontmatter } from "../../../src/lib/obsidian-import/boveda.mjs";
import { leerBoveda } from "../lib/leer.mjs";
import {
  archivoPublico,
  destinoPermitido,
  opsDeBloques,
  partirFicha,
  reemplazar,
} from "../lib/ejecutar.mjs";
import { armarFicha, extraerPares } from "../../../src/lib/obsidian-import/ficha.mjs";
import { objetoDe } from "../../../src/lib/obsidian-import/inventario.mjs";
import { lienzoATablero } from "../../../src/lib/obsidian-import/lienzo.mjs";
import {
  aContenido,
  aNodos,
  indiceTitulos,
  parsearBloques,
} from "../../../src/lib/obsidian-import/markdown.mjs";
import { FICHA_VIRTUAL, planificar } from "../../../src/lib/obsidian-import/plan.mjs";
import { leerArgumentos } from "../mudanza.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FALSA = path.join(AQUI, "boveda-falsa", "Ixia - Prueba");

const ctxSimple = (destinos = {}) => {
  const conteos = {};
  return {
    conteos,
    contar: (k) => (conteos[k] = (conteos[k] ?? 0) + 1),
    enlace: (destino, ancla) => {
      const r = destinos[destino];
      return r ? { ...r, blockId: ancla ? r.anclas?.[ancla] : undefined } : { roto: true };
    },
  };
};

test("frontmatter: textos, listas, booleanos y números", () => {
  const { fm, cuerpo } = separarFrontmatter(
    '---\nA: "x"\nB: true\nC: 5\nTipo:\n  - Uno\n  - Dos\n---\nTexto',
  );
  assert.deepEqual(fm, { A: "x", B: true, C: 5, Tipo: ["Uno", "Dos"] });
  assert.equal(cuerpo, "Texto");
  assert.deepEqual(separarFrontmatter("sin frontmatter").fm, {});
});

test("markdown: títulos, listas anidadas, callout, código y separador", () => {
  const bloques = parsearBloques(
    "# Uno\n\nTexto\ncon salto\n\n- a\n    - b\n- [x] hecho\n1. num\n\n> [!note] 📌\n> adentro\n\n```js\nx = 1\n```\n\n---\n#### Profundo",
  );
  assert.deepEqual(
    bloques.map((b) => b.tipo),
    [
      "heading_1",
      "paragraph",
      "bulleted_item",
      "todo_item",
      "numbered_item",
      "callout",
      "code",
      "divider",
      "heading_3",
    ],
  );
  assert.equal(bloques[2].hijos.length, 1);
  assert.equal(bloques[3].marcado, true);
  assert.equal(bloques[5].icono, "📌");
  assert.equal(bloques[5].hijos.length, 1);
  assert.equal(bloques[6].codigo, "x = 1");
});

test("markdown: una línea sangrada sigue siendo del ítem", () => {
  const [item] = parsearBloques("- Día 1\n\n    Sábado\n\n    otra línea");
  assert.equal(item.tipo, "bulleted_item");
  assert.match(item.texto, /Sábado/);
  assert.match(item.texto, /otra línea/);
});

test("markdown: una tabla pasa a tabla real, con celdas de texto plano y encabezado", () => {
  const avisos = {};
  const bloques = parsearBloques(
    "| a | 1 |\n| - | - |\n| **b** | [[Gnomos|los gnomos]] |\n\n| X | Y | Z |\n| - | - | - |\n| 1 | 2 | 3 |",
    avisos,
  );
  assert.equal(avisos.tablas, undefined);
  assert.deepEqual(
    bloques.map((b) => b.tipo),
    ["table", "table"],
  );
  assert.deepEqual(bloques[0].filas, [
    ["a", "1"],
    ["b", "los gnomos"],
  ]);
  const c = aContenido(bloques[0], ctxSimple());
  assert.equal(c.content.header, false); // «Clave | Valor»: la primera fila es un dato
});

test("markdown: una tabla larga se parte en tablas de 50 filas con su encabezado; una ancha va como texto", () => {
  const filas = Array.from({ length: 120 }, (_, i) => `| f${i} | v |`).join("\n");
  const largas = parsearBloques(`| N | V |\n| - | - |\n${filas}`, {});
  assert.deepEqual(
    largas.map((b) => b.filas.length),
    [50, 50, 23],
  );
  assert.ok(largas.every((b) => b.filas[0][0] === "N"));
  const avisos = {};
  const cols = Array.from({ length: 13 }, (_, i) => `c${i}`);
  const ancha = parsearBloques(
    `| ${cols.join(" | ")} |\n| ${cols.map(() => "-").join(" | ")} |\n| ${cols.join(" | ")} |`,
    avisos,
  );
  assert.equal(avisos.tablas, 1);
  assert.ok(ancha.every((b) => b.tipo === "paragraph"));
});

test("markdown: columnas del complemento se aplanan y se quita su id", () => {
  const avisos = {};
  const bloques = parsearBloques("```columns\nid: ZZZ\n===\nUno\n===\nDos\n```", avisos);
  assert.equal(avisos.columnas, 1);
  assert.deepEqual(
    bloques.map((b) => b.texto),
    ["Uno", "Dos"],
  );
});

test("texto en línea: negrita, cursiva, tachado, código, enlace web y salto de línea", () => {
  const nodos = aNodos("**n** *c* ~~t~~ `k` [w](https://x.org) a\nb", ctxSimple());
  const marcas = nodos.filter((n) => n.marks).map((n) => n.marks[0].type);
  assert.deepEqual(marcas, ["bold", "italic", "strike", "code", "link"]);
  assert.ok(nodos.some((n) => n.type === "hardBreak"));
});

test("enlaces: mención con título, alias perdido contado, roto como texto, imágenes descartadas", () => {
  const ctx = ctxSimple({ Villa: { pageId: "P1", titulo: "Villa" } });
  const nodos = aNodos("Voy a [[Villa|el pueblo]], a [[Nada|nadie]] ![[foto.png]]", ctx);
  assert.deepEqual(nodos.find((n) => n.type === "mention").attrs, { page_id: "P1" });
  assert.equal(ctx.conteos.alias_perdido, 1, "«el pueblo» no es el título «Villa»: se cuenta");
  assert.ok(nodos.some((n) => n.type === "text" && n.text === "nadie"));
  assert.equal(ctx.conteos.enlace_roto, 1);
  assert.equal(ctx.conteos.imagen_sin_archivo, 1);
});

test("enlaces a un título: la mención lleva el id del bloque", () => {
  const [h] = parsearBloques("## Rasgos");
  const indice = indiceTitulos([h]);
  const ctx = ctxSimple({
    Gnomos: { pageId: "P2", titulo: "Gnomos", anclas: { Rasgos: indice.get("rasgos") } },
  });
  const [m] = aNodos("[[Gnomos#Rasgos]]", ctx);
  assert.equal(m.attrs.block_id, h.id);
});

test("aContenido: un párrafo con solo imágenes se descarta", () => {
  const [b] = parsearBloques("![[a.png]]");
  assert.equal(aContenido(b, ctxSimple()), null);
});

test("resolver: por nombre sin acentos, por ruta parcial y distingue lo inexistente", () => {
  const r = crearResolvedor([
    { rel: "Wiki/Lugares/Villa Inventada.md", nombre: "Villa Inventada", ext: "md" },
    { rel: "Wiki/Villa Inventada.base", nombre: "Villa Inventada", ext: "base" },
  ]);
  assert.equal(r("villa inventada").archivo.ext, "md");
  assert.equal(
    r("Otra/Raiz/Wiki/Lugares/Villa Inventada").archivo.rel,
    "Wiki/Lugares/Villa Inventada.md",
  );
  assert.equal(r("Nadie").archivo, null);
});

test("ficha: tablas, líneas, barras, entrenamientos, dinero y campos nuevos", () => {
  const f = armarFicha(
    {
      principal:
        "==**RAZA:** Gnomo | ==\n==**NIVEL:** 3 | ==\n\n| Vida actual: | 30/40 |\n| - | - |\n| Maná actual: | 80/120 (x2) |\n| Chispa | 3/5 |\n\n## Notas\n\nuna nota",
      estadisticas:
        "| **VIDA MAX** | 40 |\n| - | - |\n| **MANA MAX** | 120 |\n| **Velocidad** | 18 |\n| **Rango** | 2t |\n\n## Entrenamientos\n\n| HP | 0,5/1 |\n| - | - |\n| Voluntad | 0/? |",
      basica:
        "Edad: 31\nIdiomas: Común\n\nAspecto Físico:\n\n> Verde.\n\n## Personalidad:\n\n- Curiosa",
      inventario: "| Platino | Oro |\n| - | - |\n| 0 | 12 (Bolsillo) |\n\nAnillos: 20",
    },
    { fichaId: "F" },
  );
  const v = f.archivo.valores;
  assert.deepEqual(v.raza, { text: "Gnomo" });
  assert.deepEqual(v.nivel, { number: 3 });
  assert.deepEqual(v.vida, { current: 30, max: 40 });
  assert.deepEqual(v.mana, { current: 80, max: 120 });
  assert.deepEqual(v.velocidad, { notation: "18" });
  assert.deepEqual(v.rango, { number: 2 });
  assert.deepEqual(v.ent_hp, { current: 0.5, target: 1 });
  assert.deepEqual(v.ent_voluntad, { current: 0, target: null });
  assert.deepEqual(v.oro, { number: 12 });
  assert.deepEqual(v.apariencia, { text: "Verde." });
  assert.match(v.personalidad.text, /Curiosa/);
  assert.equal(v.anillos, undefined, "los espacios no se importan");
  assert.ok(f.archivo.nuevos.some((n) => n.nombre === "Chispa" && n.tipo === "resource"));
  assert.ok(f.archivo.nuevos.some((n) => n.nombre === "Edad"));
  assert.deepEqual(f.archivo.notas.map((n) => n.titulo).sort(), [
    "Aclaraciones de valores",
    "Notas",
  ]);
  assert.equal(f.archivo.ficha_id, "F");
});

test("ficha: los ítems de lista no son pares «clave: valor»", () => {
  assert.deepEqual(extraerPares("- Curiosa: mucho\n> Cita: algo\nReal: sí"), [
    { etiqueta: "Real", valor: "sí", seccion: "" },
  ]);
});

test("objetos: rareza del molde, datos extra, tipo suelto y descripción larga", () => {
  const avisos = [];
  const o = objetoDe(
    {
      nombre: "Frasco",
      rel: "x.md",
      fm: {
        Equipado: false,
        Cantidad: 4,
        Usos: 3,
        Tipo: "Consumible",
        Rareza: "Epico",
        Día: 12,
        Descripción: "d",
      },
    },
    avisos,
  );
  assert.equal(o.rareza, "Épico");
  assert.deepEqual(o.tipos, ["Consumible"]);
  assert.equal(o.usos, 3);
  assert.match(o.descripcion, /Día: 12/);
  const raro = objetoDe(
    {
      nombre: "X",
      rel: "y.md",
      fm: { Cantidad: 1, Rareza: "Legendario", Descripción: "x".repeat(2100) },
    },
    avisos,
  );
  assert.equal(raro.rareza, "Legendario");
  assert.equal(raro.descripcion.length, 2000);
  assert.deepEqual(avisos.map((a) => a.tipo).sort(), [
    "datos_extra",
    "descripcion_larga",
    "rareza_fuera_del_molde",
  ]);
});

test("lienzo: tarjetas con página, notas, grupos como nota, imágenes fuera y conexiones válidas", () => {
  const texto = JSON.stringify({
    nodes: [
      { id: "g", type: "group", x: 0, y: 0, label: "Grupo" },
      { id: "a", type: "file", file: "A.md", x: 1, y: 2 },
      { id: "i", type: "file", file: "yo.png", x: 1, y: 2 },
      { id: "t", type: "text", text: "hola", x: 9e9, y: -9e9 },
    ],
    edges: [
      { id: "1", fromNode: "a", toNode: "t", label: "x" },
      { id: "2", fromNode: "a", toNode: "i" },
    ],
  });
  const r = lienzoATablero(texto, (ruta) => (ruta === "A.md" ? { pageId: "PA" } : null));
  assert.deepEqual(
    r.nodos.map((n) => n.pageId ?? n.nota),
    ["Grupo", "PA", "hola"],
  );
  assert.equal(r.nodos[2].x, 100000);
  assert.equal(r.conexiones.length, 1);
  assert.deepEqual(r.avisos.map((a) => a.tipo).sort(), [
    "conexion_perdida",
    "grupo_como_nota",
    "imagen_sin_archivo",
  ]);
});

test("plan sobre la bóveda falsa: árbol, enlaces, ficha, objetos y lo que no tiene lugar", () => {
  const boveda = leerBoveda(FALSA);
  const plan = planificar(boveda, { personaje: "Ixia", carpetaRaiz: "Notas de Ixia" });
  const titulos = plan.paginas.map((p) => p.titulo);

  // Carpeta con su nota adentro: una sola página/carpeta; las notas «solo imagen» no dejan carpetas vacías
  assert.ok(titulos.includes("Brunilda") && titulos.includes("Villa Inventada"));
  assert.equal(
    titulos.filter((t) => t === "Aliados").length,
    1,
    "la carpeta y su nota son una sola página",
  );
  assert.ok(
    plan.paginas.every((p) => p.tipo === "page" || plan.paginas.some((h) => h.padreId === p.id)),
    "no quedan carpetas vacías",
  );
  assert.ok(!titulos.some((t) => /Plantilla/.test(t)), "la plantilla no es una página");
  assert.ok(!titulos.includes("Estadísticas"), "Estadísticas va a la ficha");
  assert.ok(plan.sinLugar.some((s) => s.motivo === "plantilla_de_obsidian"));
  assert.equal(plan.sinLugar.filter((s) => s.motivo === "vista_de_base_de_datos").length, 2);

  // Padres antes que hijos
  const vistos = new Set();
  for (const p of plan.paginas) {
    assert.ok(p.padreId === null || vistos.has(p.padreId), `${p.titulo}: su padre va antes`);
    vistos.add(p.id);
  }
  assert.equal(new Set(plan.paginas.map((p) => p.id)).size, plan.paginas.length);

  // Alias y enlaces
  const brunilda = plan.paginas.find((p) => p.titulo === "Brunilda");
  assert.deepEqual(brunilda.alias, ["La Herrera"]);
  const villa = plan.paginas.find((p) => p.titulo === "Villa Inventada");
  const json = JSON.stringify(brunilda.bloques);
  assert.ok(json.includes(villa.id), "Brunilda menciona a la villa");
  const diario = plan.paginas.find((p) => p.titulo === "Capítulo 1");
  assert.ok(JSON.stringify(diario.bloques).includes(brunilda.id));
  const habilidades = plan.paginas.find((p) => p.titulo === "Habilidades");
  const gnomos = plan.paginas.find((p) => p.titulo === "Gnomos");
  const hab = JSON.stringify(habilidades.bloques);
  assert.ok(
    hab.includes(gnomos.id) && hab.includes("block_id"),
    "el enlace a un título lleva el bloque",
  );
  assert.equal(plan.avisos.conteos.enlace_roto, 1);

  // Ficha y objetos
  const v = plan.ficha.archivo.valores;
  assert.deepEqual(v.vida, { current: 30, max: 40 });
  assert.deepEqual(v.oro, { number: 12 });
  assert.equal(plan.objetos.length, 2);
  const anillo = plan.objetos.find((o) => o.nombre === "Anillo de chispas");
  assert.equal(anillo.rareza, "Épico");
  assert.ok(
    JSON.stringify(anillo.bloques).includes(FICHA_VIRTUAL),
    "enlace a la ficha usa el id virtual",
  );
  assert.ok(
    JSON.stringify(anillo.bloques).includes(
      plan.objetos.find((o) => o.nombre === "Frasco de prueba").virtualId,
    ),
  );
  const frasco = plan.objetos.find((o) => o.nombre === "Frasco de prueba");
  assert.equal(frasco.bloques[0].type, "callout");

  // Lienzo
  assert.equal(plan.lienzos[0].nodos.length, 4); // grupo + villa + estadísticas(ficha) + nota
  assert.equal(plan.lienzos[0].conexiones.length, 1);
});

test("reemplazar y opsDeBloques: ids virtuales fuera, padres antes que hijos, posiciones únicas", () => {
  const mapa = new Map([[FICHA_VIRTUAL, "REAL"]]);
  const bloques = [
    {
      id: "b1",
      type: "bulleted_item",
      content: {
        rich: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "mention", attrs: { page_id: FICHA_VIRTUAL } }],
            },
          ],
        },
      },
      hijos: [{ id: "b2", type: "paragraph", content: {}, hijos: [] }],
    },
    { id: "b3", type: "divider", content: {}, hijos: [] },
  ];
  const ops = opsDeBloques(bloques, mapa);
  assert.deepEqual(
    ops.map((o) => o.id),
    ["b1", "b2", "b3"],
  );
  assert.equal(ops[1].parent_id, "b1");
  assert.ok(
    JSON.stringify(ops[0]).includes("REAL") && !JSON.stringify(ops).includes(FICHA_VIRTUAL),
  );
  assert.notEqual(ops[0].position, ops[2].position);
  assert.deepEqual(reemplazar({ a: FICHA_VIRTUAL }, mapa), { a: "REAL" });
});

test("partirFicha: tandas de 50 campos nuevos y 40 notas; los valores solo en la primera", () => {
  const archivo = {
    formato: "wikirol-ficha/1",
    ficha_id: "F",
    valores: { a: { number: 1 } },
    nuevos: Array.from({ length: 120 }, (_, i) => ({
      nombre: `N${i}`,
      tipo: "text",
      valor: { text: "x" },
    })),
    notas: Array.from({ length: 45 }, (_, i) => ({ titulo: `T${i}`, texto: "t" })),
  };
  const tandas = partirFicha(archivo);
  assert.equal(tandas.length, 3);
  assert.deepEqual(
    tandas.map((t) => t.nuevos.length),
    [50, 50, 20],
  );
  assert.deepEqual(
    tandas.map((t) => t.notas.length),
    [40, 5, 0],
  );
  assert.deepEqual(Object.keys(tandas[1].valores), []);
  assert.equal(tandas[0].formato, undefined, "import_sheet no acepta formato ni ficha_id");
  assert.equal(tandas[0].nuevos[0].ref, "obsidian_n0");
  assert.equal(tandas[0].nuevos[0].modulo, undefined);
});

test("archivo público: sin «modulo» (el formato de la pantalla no lo admite)", () => {
  const a = archivoPublico({
    nuevos: [{ nombre: "A", tipo: "text", valor: {}, modulo: "recursos" }],
  });
  assert.deepEqual(Object.keys(a.nuevos[0]), ["nombre", "tipo", "valor"]);
});

test("destino: solo la base de pruebas, salvo permiso expreso", () => {
  destinoPermitido("http://127.0.0.1:56321");
  assert.throws(() => destinoPermitido("http://127.0.0.1:54321"));
  assert.throws(() => destinoPermitido("https://ejemplo.supabase.co"));
  destinoPermitido("http://127.0.0.1:54321", { permitirDestino: true });
});

test("argumentos: banderas y valores", () => {
  assert.deepEqual(leerArgumentos(["--ensayo", "--boveda", "x"]), { ensayo: true, boveda: "x" });
  assert.throws(() => leerArgumentos(["--boveda"]));
  assert.throws(() => leerArgumentos(["suelto"]));
});

test("un bloque de código pasa a un bloque de código del editor", () => {
  const ctx = ctxSimple();
  const [b] = parsearBloques("```js\nuno\ndos\n```");
  const c = aContenido(b, ctx);
  assert.equal(c.type, "code");
  assert.deepEqual(c.content, { code: "uno\ndos", language: "js" });
  assert.equal(ctx.conteos.codigo_como_texto, undefined);
});

test("un [[Alias]] de la cabecera resuelve a su nota, sin pisar a una nota con ese nombre", () => {
  const r = crearResolvedor([
    { rel: "Gente/Aldric.md", nombre: "Aldric", ext: "md", fm: { aliases: ["El Herrero", "Al"] } },
    { rel: "Gente/Al.md", nombre: "Al", ext: "md", fm: {} },
  ]);
  assert.equal(r("el herrero").archivo?.nombre, "Aldric");
  assert.equal(r("Al").archivo?.rel, "Gente/Al.md");
  assert.equal(r("Nadie").archivo, null);
});
