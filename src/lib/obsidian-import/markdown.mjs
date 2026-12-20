// Markdown de Obsidian → bloques de la wiki (src/lib/blocks/schema.ts). Lógica pura.
// Dos pasos, para poder enlazar a un título de OTRA página:
//   1. parsearBloques(texto): estructura, con id de bloque ya asignado.
//   2. aContenido(bloque, ctx): el texto con marcas y menciones, cuando ya se saben todos los destinos.
import { esSoloEmoji, normalizar } from "./texto.mjs";

const nuevoId = () => globalThis.crypto.randomUUID();

/** El texto de una línea sin las marcas de Markdown (para comparar títulos). */
export function textoPlano(raw) {
  return String(raw ?? "")
    .replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~=]+/g, "")
    .trim();
}

const ES_FENCE = /^\s*(```+|~~~+)\s*([\w-]*)\s*$/;
const ES_HR = /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/;
const ES_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
const ES_TABLA_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const sangria = (s) => s.replace(/\t/g, "    ").length;

function celdas(linea) {
  return linea
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

/**
 * Estructura de bloques de un texto. Cada bloque: { id, tipo, texto, hijos, ... }.
 * `avisos` cuenta lo que no se puede traer tal cual (tablas, columnas, bloques de código raros).
 */
export function parsearBloques(cuerpo, avisos = {}) {
  const sumar = (k, n = 1) => {
    avisos[k] = (avisos[k] ?? 0) + n;
  };
  const lineas = cuerpo.replace(/\r\n/g, "\n").split("\n");
  const raiz = [];
  let parrafo = null; // líneas acumuladas
  // Pila de listas: { nivel (sangría), bloque }
  let pila = [];

  const cerrarParrafo = () => {
    if (parrafo && parrafo.length > 0) {
      raiz.push({ id: nuevoId(), tipo: "paragraph", texto: parrafo.join("\n"), hijos: [] });
    }
    parrafo = null;
  };
  const empujar = (bloque) => {
    cerrarParrafo();
    pila = [];
    raiz.push(bloque);
  };

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];

    const fence = ES_FENCE.exec(linea);
    if (fence) {
      const marca = fence[1][0];
      const idioma = fence[2];
      const dentro = [];
      i++;
      while (i < lineas.length && !new RegExp(`^\\s*${marca}{3,}\\s*$`).test(lineas[i])) {
        dentro.push(lineas[i]);
        i++;
      }
      cerrarParrafo();
      pila = [];
      if (idioma === "columns") {
        // Complemento de columnas: secciones separadas por «===»; la primera lleva el id. No hay
        // columnas equivalentes con texto libre, así que van una tras otra.
        sumar("columnas");
        const secciones = dentro.join("\n").split(/^===\s*$/m);
        for (const s of secciones) {
          if (/^\s*id:\s*\S+\s*$/.test(s)) continue;
          raiz.push(...parsearBloques(s, avisos));
        }
      } else {
        raiz.push({
          id: nuevoId(),
          tipo: "code",
          codigo: dentro.join("\n"),
          lenguaje: idioma || undefined,
          texto: "",
          hijos: [],
        });
      }
      continue;
    }

    if (linea.trim() === "") {
      cerrarParrafo();
      continue;
    }

    const titulo = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(linea);
    if (titulo) {
      empujar({
        id: nuevoId(),
        tipo: `heading_${Math.min(titulo[1].length, 3)}`,
        texto: titulo[2],
        hijos: [],
      });
      continue;
    }

    if (ES_HR.test(linea)) {
      empujar({ id: nuevoId(), tipo: "divider", texto: "", hijos: [] });
      continue;
    }

    if (/^>/.test(linea)) {
      const junto = [];
      while (i < lineas.length && /^>/.test(lineas[i])) {
        junto.push(lineas[i].replace(/^>\s?/, ""));
        i++;
      }
      i--;
      const cita = /^\[!([\w-]+)\][+-]?\s*(.*)$/.exec(junto[0]);
      if (cita) {
        const titulo = cita[2] ?? "";
        const bloque = {
          id: nuevoId(),
          tipo: "callout",
          texto: esSoloEmoji(titulo) ? "" : titulo,
          icono: esSoloEmoji(titulo) ? titulo.trim() : undefined,
          variante: /warn|caution/i.test(cita[1])
            ? "warning"
            : /danger|error|bug/i.test(cita[1])
              ? "danger"
              : /success|check|done/i.test(cita[1])
                ? "success"
                : "info",
          hijos: parsearBloques(junto.slice(1).join("\n"), avisos),
        };
        empujar(bloque);
      } else {
        // Una cita por párrafo (separados por línea vacía)
        for (const p of junto.join("\n").split(/\n\s*\n/)) {
          if (p.trim() === "") continue;
          empujar({ id: nuevoId(), tipo: "quote", texto: p, hijos: [] });
        }
      }
      continue;
    }

    if (/^\s*\|/.test(linea) && i + 1 < lineas.length && ES_TABLA_SEP.test(lineas[i + 1])) {
      const filas = [celdas(linea)];
      i += 2;
      while (i < lineas.length && /^\s*\|/.test(lineas[i])) {
        filas.push(celdas(lineas[i]));
        i++;
      }
      i--;
      sumar("tablas");
      cerrarParrafo();
      pila = [];
      raiz.push(...tablaABloques(filas));
      continue;
    }

    const item = ES_ITEM.exec(linea);
    if (item) {
      cerrarParrafo();
      const nivel = sangria(item[1]);
      const tipo =
        item[3] !== undefined
          ? "todo_item"
          : /^\d/.test(item[2])
            ? "numbered_item"
            : "bulleted_item";
      const bloque = {
        id: nuevoId(),
        tipo,
        texto: item[4],
        marcado: item[3] !== undefined ? item[3].toLowerCase() === "x" : undefined,
        hijos: [],
      };
      while (pila.length > 0 && pila[pila.length - 1].nivel >= nivel) pila.pop();
      if (pila.length > 0) pila[pila.length - 1].bloque.hijos.push(bloque);
      else raiz.push(bloque);
      pila.push({ nivel, bloque });
      continue;
    }

    // Una línea sangrada justo después de un ítem sigue siendo de ese ítem
    if (pila.length > 0 && parrafo === null && sangria(/^\s*/.exec(linea)[0]) >= 2) {
      pila[pila.length - 1].bloque.texto += `\n${linea.trim()}`;
      continue;
    }

    pila = [];
    if (parrafo === null) parrafo = [];
    parrafo.push(linea.trim());
  }
  cerrarParrafo();
  return raiz;
}

/** Una tabla se vuelve texto: una línea por fila («Clave: valor» si son dos columnas). */
function tablaABloques(filas) {
  const [cabecera, ...resto] = filas;
  const dosColumnas = cabecera.length === 2;
  const bloques = [];
  const fila = (celdasFila, esCabecera) => {
    const texto =
      dosColumnas && !esCabecera
        ? `**${celdasFila[0]}:** ${celdasFila[1] ?? ""}`
        : esCabecera
          ? `**${celdasFila.join(" | ")}**`
          : celdasFila.join(" | ");
    return { id: nuevoId(), tipo: "paragraph", texto, hijos: [] };
  };
  // Con dos columnas, la cabecera suele ser la primera pareja clave-valor (tablas de ficha)
  if (dosColumnas && cabecera.every((c) => c !== "")) bloques.push(fila(cabecera, false));
  else if (!dosColumnas) bloques.push(fila(cabecera, true));
  for (const f of resto) bloques.push(fila(f, false));
  return bloques;
}

// ---------------------------------------------------------------------------
// Texto en línea
// ---------------------------------------------------------------------------

const IMAGENES = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"]);
export const esImagen = (destino) =>
  IMAGENES.has(String(destino).split(".").pop().toLowerCase().split("|")[0]);

const RE_TOKEN =
  /(!\[\[[^\]]*\]\])|(\[\[[^\]]*\]\])|(!\[[^\]]*\]\([^)]*\))|(\[([^\]]*)\]\((https?:\/\/[^)\s]+)\))|(`[^`\n]+`)|(\*\*[^*\n][\s\S]*?\*\*)|(~~[\s\S]+?~~)|(==[\s\S]+?==)|(\*[^*\n]+?\*)|((?<![\p{L}\p{N}])_[^_\n]+?_(?![\p{L}\p{N}]))|(\n)/u;

/** [[destino#ancla|alias]] → partes. */
export function partirEnlace(crudo) {
  const interior = crudo.replace(/^!?\[\[/, "").replace(/\]\]$/, "");
  const [sinAlias, ...restoAlias] = interior.split("|");
  const alias = restoAlias.length > 0 ? restoAlias.join("|").trim() : null;
  const almohadilla = sinAlias.indexOf("#");
  const destino = (almohadilla >= 0 ? sinAlias.slice(0, almohadilla) : sinAlias).trim();
  const ancla = almohadilla >= 0 ? sinAlias.slice(almohadilla + 1).trim() : null;
  return { destino, ancla, alias };
}

/**
 * Texto en línea → nodos de TipTap.
 * ctx.enlace(destino, ancla) → { pageId, blockId?, titulo } | { roto: true, motivo } | { ignorar: true }
 * ctx.contar(clave, detalle)
 */
export function aNodos(raw, ctx, marcas = []) {
  const nodos = [];
  const texto = (t) => {
    if (t === "") return;
    nodos.push({ type: "text", text: t, ...(marcas.length > 0 ? { marks: marcas } : {}) });
  };
  let resto = String(raw ?? "");
  while (resto.length > 0) {
    const m = RE_TOKEN.exec(resto);
    if (!m) {
      texto(resto);
      break;
    }
    texto(resto.slice(0, m.index));
    resto = resto.slice(m.index + m[0].length);
    const t = m[0];

    if (m[1]) {
      // ![[...]]: una imagen (no viene en la carpeta) o un trozo de otra nota
      const { destino, ancla } = partirEnlace(t);
      if (esImagen(destino)) {
        // En la web la foto viene en la carpeta: va como bloque de imagen después de este texto
        const ruta = ctx.imagen?.(destino);
        if (ruta) ctx.cola?.push({ ruta });
        else ctx.contar("imagen_sin_archivo", destino);
        continue;
      }
      const r = ctx.enlace(destino, ancla, { incrustado: true });
      if (r?.pageId) {
        ctx.contar("incrustado_como_enlace", destino);
        nodos.push(mencion(r));
      } else {
        ctx.contar("incrustado_sin_destino", destino);
      }
    } else if (m[2]) {
      const { destino, ancla, alias } = partirEnlace(t);
      const r = ctx.enlace(destino, ancla, { alias });
      if (r?.pageId) {
        nodos.push(mencion(r));
        if (alias && normalizar(alias) !== normalizar(r.titulo)) ctx.contar("alias_perdido", alias);
      } else {
        // Sin página a la que apuntar: queda el texto, sin enlace
        const visible = alias ?? (destino.split("/").pop() || ancla || "");
        ctx.contar(r?.imagen ? "enlace_a_imagen" : "enlace_roto", destino || ancla || "");
        texto(visible);
      }
    } else if (m[3]) {
      const destino = /^!\[[^\]]*\]\(([^)]*)\)$/.exec(t)?.[1]?.trim() ?? "";
      const ruta = /^https?:/i.test(destino) ? null : ctx.imagen?.(safeDecode(destino));
      if (ruta) ctx.cola?.push({ ruta });
      else ctx.contar("imagen_sin_archivo", "markdown");
    } else if (m[4]) {
      const enlace = { type: "link", attrs: { href: m[6] } };
      nodos.push(...aNodos(m[5], ctx, [...marcas, enlace]));
    } else if (m[7]) {
      nodos.push({ type: "text", text: t.slice(1, -1), marks: [...marcas, { type: "code" }] });
    } else if (m[8]) {
      nodos.push(...aNodos(t.slice(2, -2), ctx, [...marcas, { type: "bold" }]));
    } else if (m[9]) {
      nodos.push(...aNodos(t.slice(2, -2), ctx, [...marcas, { type: "strike" }]));
    } else if (m[10]) {
      // ==resaltado==: la wiki no lo tiene; queda el texto
      nodos.push(...aNodos(t.slice(2, -2), ctx, marcas));
    } else if (m[11] || m[12]) {
      nodos.push(...aNodos(t.slice(1, -1), ctx, [...marcas, { type: "italic" }]));
    } else if (m[13]) {
      nodos.push({ type: "hardBreak" });
    }
  }
  return nodos;
}

function safeDecode(texto) {
  try {
    return decodeURIComponent(texto);
  } catch {
    return texto;
  }
}

const mencion = (r) => ({
  type: "mention",
  attrs: { page_id: r.pageId, ...(r.blockId ? { block_id: r.blockId } : {}) },
});

const bloqueFoto = (foto) => ({
  id: globalThis.crypto.randomUUID(),
  type: "image",
  content: {},
  hijos: [],
  ruta: foto.ruta,
});
/** Un bloque con las fotos de su texto como bloques de imagen que lo siguen (`extras`). */
const conFotos = (bloque, fotos) =>
  fotos.length > 0 ? { ...bloque, extras: fotos.map(bloqueFoto) } : bloque;

/** Un bloque de la estructura → { type, content, props?, hijos } listo para guardar (o null si queda vacío). */
export function aContenido(bloque, ctx) {
  // Las fotos que aparecen dentro de un texto (solo en la web) se juntan acá y van después, como bloques
  let fotos = [];
  const rich = (texto) => {
    ctx.cola = fotos = [];
    const nodos = aNodos(texto, ctx);
    ctx.cola = null;
    // Saltos de línea al borde no aportan
    while (nodos.length > 0 && nodos[nodos.length - 1].type === "hardBreak") nodos.pop();
    while (nodos.length > 0 && nodos[0].type === "hardBreak") nodos.shift();
    return {
      nodos,
      doc: {
        type: "doc",
        content: [{ type: "paragraph", ...(nodos.length > 0 ? { content: nodos } : {}) }],
      },
    };
  };
  const hijos = bloque.hijos.map((h) => aContenido(h, ctx)).filter(Boolean);
  switch (bloque.tipo) {
    case "divider":
      return { id: bloque.id, type: "divider", content: {}, hijos: [] };
    case "code": {
      // El editor todavía no abre los bloques de código: va como texto con marca de código
      const lineas = bloque.codigo.split("\n");
      const nodos = lineas.flatMap((l, i) => [
        ...(i > 0 ? [{ type: "hardBreak" }] : []),
        ...(l === "" ? [] : [{ type: "text", text: l, marks: [{ type: "code" }] }]),
      ]);
      if (nodos.length === 0) return null;
      ctx.contar("codigo_como_texto");
      return {
        id: bloque.id,
        type: "paragraph",
        content: { rich: { type: "doc", content: [{ type: "paragraph", content: nodos }] } },
        hijos: [],
      };
    }
    case "callout": {
      const { doc } = rich(bloque.texto);
      return conFotos(
        {
          id: bloque.id,
          type: "callout",
          content: {
            rich: doc,
            ...(bloque.icono ? { icon: bloque.icono.slice(0, 16) } : {}),
            variant: bloque.variante,
          },
          hijos,
        },
        fotos,
      );
    }
    default: {
      const { nodos, doc } = rich(bloque.texto);
      if (nodos.length === 0 && hijos.length === 0) {
        // Solo había fotos (o nada)
        const [primera, ...resto] = fotos.map(bloqueFoto);
        return primera ? { ...primera, extras: resto } : null;
      }
      return conFotos(
        {
          id: bloque.id,
          type: bloque.tipo,
          content: {
            rich: doc,
            ...(bloque.marcado !== undefined ? { checked: bloque.marcado } : {}),
          },
          hijos,
        },
        fotos,
      );
    }
  }
}

/** Índice de títulos de una estructura: texto normalizado → id del bloque (el primero que aparece). */
export function indiceTitulos(bloques, indice = new Map()) {
  for (const b of bloques) {
    if (b.tipo.startsWith("heading_")) {
      const k = normalizar(textoPlano(b.texto));
      if (!indice.has(k)) indice.set(k, b.id);
    }
    indiceTitulos(b.hijos, indice);
  }
  return indice;
}

/** Cuántos bloques hay (con hijos), para el resumen. */
export function contarBloques(lista) {
  return lista.reduce((n, b) => n + 1 + contarBloques(b.hijos), 0);
}
