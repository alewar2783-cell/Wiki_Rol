// De las notas de personaje de la bóveda al archivo `wikirol-ficha/1` (el mismo que usa
// «Trabajar mi ficha con mi propia IA» → import_sheet). Lógica pura.
import { textoPlano } from "./markdown.mjs";
import { claveCampo, limpiarEtiqueta, normalizar, parRecurso, primerNumero } from "./texto.mjs";

export const FORMATO = "wikirol-ficha/1";

/** Qué campo del molde Rolleandou es cada etiqueta (ya normalizada). `tipo` es el de la ficha. */
const CAMPOS = {
  raza: ["raza", "text"],
  clase: ["clase", "text"],
  nivel: ["nivel", "number"],
  titulo: ["titulo", "text"],
  idiomas: ["idiomas", "text"],
  cansancio: ["cansancio", "number"],
  velocidad: ["velocidad", "dice"],
  precision: ["precision", "dice"],
  rango: ["rango", "number"],
  "r invocaciones": ["rango_invocaciones", "number"],
  "rango invocaciones": ["rango_invocaciones", "number"],
  fuerza: ["fuerza", "dice"],
  dano: ["dano", "dice"],
  "dano magico": ["dano_magico", "dice"],
  "dano a distancia": ["dano_distancia", "dice"],
  "dano distancia": ["dano_distancia", "dice"],
  voluntad: ["voluntad", "number"],
  suerte: ["suerte", "number"],
  karma: ["karma", "number"],
  talento: ["talento", "number"],
  miedo: ["miedo", "number"],
  inteligencia: ["inteligencia", "number"],
  "mano derecha": ["mano_derecha", "number"],
  "mano izquierda": ["mano_izquierda", "number"],
  "manejo magico": ["manejo_magico", "number"],
  "magia invocacion": ["magia_invocacion", "number"],
  hechiceria: ["hechiceria", "number"],
  "magia espiritual": ["magia_espiritual", "text"],
  "aspecto fisico": ["apariencia", "text"],
  apariencia: ["apariencia", "text"],
  personalidad: ["personalidad", "text"],
  historia: ["historia", "text"],
  platino: ["platino", "number"],
  oro: ["oro", "number"],
  plata: ["plata", "number"],
  cobre: ["cobre", "number"],
};

/** Barras de la ficha: «vida max» + «vida actual 65/65». */
const RECURSOS = { vida: "vida", mana: "mana" };

/** Datos sueltos que el molde no tiene: se agregan como campo nuevo en ese módulo. */
const NUEVOS = {
  edad: ["Edad", "text", "identidad"],
  altura: ["Altura", "text", "identidad"],
  peso: ["Peso", "text", "identidad"],
  alineamiento: ["Alineamiento", "text", "identidad"],
};

/** Etiquetas que no son un dato de la ficha: el nombre y el jugador salen de la partida. */
const IGNORAR = new Set(["nombre", "jugador", "manejos", "estadisticas principales"]);

/** Un valor solo («25», «D20»), sin signo: «+1» es un agregado, no el valor. */
const VALOR_SOLO = /^(?:\d+(?:[.,]\d+)?|\d*d\d+(?:[+-]\d+)?)$/i;

/**
 * Qué columna de una tabla trae el valor que vale hoy. Manda la que se llama «Actual»; sin encabezado, la
 * última, pero solo si la nota distingue el valor base («90 (Base)») del actual.
 */
function valorDeFila(fila, columnaActual, distingueBase) {
  if (columnaActual > 0) return fila[columnaActual] || fila[1];
  const ultimo = limpiarEtiqueta(fila.at(-1));
  return distingueBase && fila.length > 2 && VALOR_SOLO.test(ultimo) ? ultimo : fila[1];
}

const vacio = (v) => /^[\s\-–—]*$/.test(v ?? "");

/** Todo par «etiqueta → valor» que aparece en tablas o en líneas «Etiqueta: valor». */
export function extraerPares(cuerpo) {
  const pares = [];
  const distingueBase = /\|[^|\n]*\(\s*base\s*\)[^|\n]*\|/i.test(cuerpo);
  let seccion = "";
  const lineas = cuerpo.replace(/\r\n/g, "\n").split("\n");
  const celdas = (l) =>
    l
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim());
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const h = /^#{1,6}\s+(.*?)\s*:?\s*$/.exec(l);
    if (h) seccion = normalizar(h[1]);
    if (/^\s*\|/.test(l)) {
      const bloque = [];
      while (i < lineas.length && /^\s*\|/.test(lineas[i])) {
        bloque.push(lineas[i]);
        i++;
      }
      i--;
      const filas = bloque
        .filter((f) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(f) || /[\p{L}\p{N}]/u.test(f))
        .map(celdas);
      const [cab, ...cuerpoTabla] = filas;
      if (!cab) continue;
      const columnaActual = cab.findIndex(
        (c, k) =>
          k > 0 &&
          !/^\W*\d/.test(cuerpoTabla[0]?.[0] ?? "") &&
          /^(valor )?(actual|total|final)$/.test(normalizar(c)),
      );
      const horizontal =
        columnaActual < 0 &&
        cuerpoTabla.length === 1 &&
        cab.length >= 2 &&
        primerNumero(cab[1]) === null;
      if (horizontal) {
        cab.forEach((c, k) =>
          pares.push({ etiqueta: limpiarEtiqueta(c), valor: cuerpoTabla[0][k] ?? "", seccion }),
        );
      } else {
        for (const f of columnaActual > 0 ? cuerpoTabla : filas) {
          if (f.length >= 2)
            pares.push({
              etiqueta: limpiarEtiqueta(f[0]),
              valor: valorDeFila(f, columnaActual, distingueBase) ?? "",
              seccion,
            });
        }
      }
      continue;
    }
    // Los ítems de lista y las citas son texto, no datos
    if (/^\s*([-*+>]|\d+[.)])\s/.test(l)) continue;
    // «==**RAZA:** Semi Elfo | ==» o «Edad: 20»
    const sinAdorno = l.replace(/^[\s=]+/, "").replace(/[\s=|]+$/, "");
    const m = /^\**([^:*|\n]{1,40}?)\**\s*[:：]\**\s*(.*)$/.exec(sinAdorno);
    if (m && !/^https?$/i.test(m[1]) && m[2] !== undefined) {
      pares.push({
        etiqueta: limpiarEtiqueta(m[1]),
        valor: limpiarEtiqueta(m[2]).replace(/\s*\|\s*$/, ""),
        seccion,
      });
    }
  }
  return pares;
}

/** Un valor suelto según el tipo del campo; null si no se puede. */
function valorPara(tipo, crudo) {
  const texto = String(crudo ?? "").trim();
  switch (tipo) {
    case "number": {
      const n = primerNumero(texto);
      return n === null ? null : { number: n };
    }
    case "dice":
      return texto === ""
        ? null
        : {
            // «D20 (Base)»: la aclaración no es parte del dado
            notation: (texto.replace(/\([^)]*\)/g, "").trim() || texto)
              .replace(/\s+/g, "")
              .toLowerCase()
              .replace(/^d(\d)/, "1d$1"),
          };
    case "text":
      return { text: texto };
    default:
      return null;
  }
}

/** Secciones «## Título» de un texto, para las notas. */
export function seccionesDe(cuerpo) {
  const partes = [];
  let actual = { titulo: "", lineas: [] };
  for (const l of cuerpo.replace(/\r\n/g, "\n").split("\n")) {
    const h = /^#{1,6}\s+(.*?)\s*:?\s*$/.exec(l);
    if (h) {
      if (actual.lineas.join("").trim() || actual.titulo) partes.push(actual);
      actual = { titulo: h[1], lineas: [] };
    } else {
      actual.lineas.push(l);
    }
  }
  partes.push(actual);
  return partes
    .map((p) => ({ titulo: p.titulo, texto: p.lineas.join("\n").trim() }))
    .filter((p) => p.texto !== "");
}

/** El texto que sigue a una etiqueta («Aspecto Físico:») o a un título («## Personalidad») hasta el próximo corte. */
export function textoDe(cuerpo, etiqueta) {
  const lineas = cuerpo.replace(/\r\n/g, "\n").split("\n");
  const objetivo = normalizar(etiqueta);
  for (let i = 0; i < lineas.length; i++) {
    const m = /^\s*(?:#{1,6}\s+)?\**([^:*\n]{1,40}?)\**\s*:?\**\s*$/.exec(lineas[i]);
    if (!m || normalizar(m[1]) !== objetivo) continue;
    // «**Historia:**» termina en la etiqueta que sigue («**Personalidad:**»)
    const enNegrita = /:\*\*\s*$/.test(lineas[i]);
    const salida = [];
    for (let j = i + 1; j < lineas.length; j++) {
      const l = lineas[j];
      if (/^(```|===|#{1,6}\s)/.test(l.trim())) break;
      if (enNegrita && /^\s*\*\*[^*]{1,40}:\*\*/.test(l)) break;
      salida.push(l.replace(/^\s*>\s?/, ""));
    }
    // La raya que separa de lo que sigue no es parte del texto
    while (salida.length > 0 && /^\s*(?:-{3,}|\*{3,}|_{3,})?\s*$/.test(salida.at(-1))) salida.pop();
    const texto = salida.join("\n").trim();
    if (texto !== "") return texto;
  }
  return null;
}

/** Lo que entra en los recordatorios de una ficha (la base pone el mismo tope). */
const MAX_RECORDATORIOS = 30;

/** Los renglones de una lista de pendientes, sin viñetas ni etiquetas; null si es un texto para leer. */
function renglonesCortos(texto) {
  const renglones = texto
    .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)|<[^>]+>/g, "")
    .split("\n")
    .map((r) => textoPlano(r.replace(/^[\s>]*(?:[-*+]|\d+[.)])?\s*(?:\[[ xX]\]\s*)?/, "")))
    .filter(Boolean);
  if (renglones.length === 0) return [];
  return renglones.length <= MAX_RECORDATORIOS && renglones.every((r) => r.length <= 200)
    ? renglones
    : null;
}

/**
 * Arma el archivo de importación.
 * `fuentes`: { principal, estadisticas, basica, inventario } con el texto (cuerpo) de cada nota, o null.
 * Devuelve { archivo, resumen } donde resumen cuenta lo que entró y lo que quedó sin lugar.
 */
export function armarFicha(fuentes, { fichaId }) {
  const valores = {};
  const nuevos = [];
  const notas = [];
  const sinLugar = [];
  const detalles = [];
  const recursos = { vida: {}, mana: {} };
  const vistos = new Set();

  const agregarNuevo = (nombre, tipo, valor, modulo) => {
    const k = normalizar(nombre);
    if (vistos.has(`n:${k}`)) return;
    vistos.add(`n:${k}`);
    nuevos.push({ nombre, tipo, valor, ...(modulo ? { modulo } : {}) });
  };

  const procesar = (cuerpo, origen) => {
    for (const { etiqueta, valor, seccion } of extraerPares(cuerpo)) {
      const k = normalizar(etiqueta);
      if (k === "" || IGNORAR.has(k) || k === "id") continue;
      if (vacio(valor)) continue;
      // De la nota de inventario solo importa el dinero: los espacios ya vienen en el molde
      if (origen === "inventario" && !/^(platino|oro|plata|cobre)$/.test(k)) continue;

      // Entrenamientos: «61/260» es avance y meta de ese campo (ent_*)
      if (seccion === "entrenamientos") {
        const par = parRecurso(valor.replace(/\?/g, "0"));
        const meta = /\/\s*\?/.test(valor) ? null : par?.max;
        const campoEnt = { hp: "ent_hp", mana: "ent_mana" }[k] ?? `ent_${claveCampo(k)}`;
        if (par) valores[campoEnt] = { current: par.current, target: meta ?? null };
        else sinLugar.push({ etiqueta, origen, motivo: "entrenamiento_ilegible" });
        continue;
      }
      // Barras: «vida max», «vida actual», «mana actual», «mana max»
      const barra = /^(vida|mana)\s+(max|maximo|maxima|actual)$/.exec(k);
      if (barra) {
        const r = recursos[RECURSOS[barra[1]]];
        const par = parRecurso(valor);
        if (barra[2] === "actual") {
          if (par) Object.assign(r, par);
          else if (primerNumero(valor) !== null) r.current = primerNumero(valor);
        } else if (primerNumero(valor) !== null) {
          r.max = primerNumero(valor);
        }
        continue;
      }
      // Armadura y otros recursos propios con barra: «Armadura actual 21/50», «Poder Demoníaco 5/5»
      const par = parRecurso(valor);
      if (par && !CAMPOS[k]) {
        const nombre = etiqueta.replace(/\s+actual$/i, "").trim();
        agregarNuevo(nombre, "resource", par, "recursos");
        continue;
      }
      if (k === "armadura") {
        // Una armadura sin «actual» es el máximo: se suma a la barra de armadura si existe
        const n = primerNumero(valor);
        if (n !== null) {
          const previo = nuevos.find((x) => normalizar(x.nombre) === "armadura");
          if (previo) previo.valor.max = n;
          else agregarNuevo("Armadura", "resource", { current: n, max: n }, "recursos");
        }
        continue;
      }
      if (NUEVOS[k]) {
        agregarNuevo(NUEVOS[k][0], NUEVOS[k][1], { text: valor.trim() }, NUEVOS[k][2]);
        continue;
      }
      const campo = CAMPOS[k];
      if (campo) {
        const v = valorPara(campo[1], valor);
        // «96 (Estómago Dimensional)»: el número entra, la aclaración va a una nota
        if (campo[1] === "number" && /[\p{L}]{2,}/u.test(valor))
          detalles.push(`${etiqueta}: ${valor.trim()}`);
        if (v && !(campo[0] in valores)) valores[campo[0]] = v;
        else if (!v) sinLugar.push({ etiqueta, valor, origen, motivo: "no_es_del_tipo" });
        continue;
      }
      // «Manejo de Espada»: el molde no tiene un campo por arma, se agrega
      if (/^manejo (?!s\b)/.test(k) && primerNumero(valor) !== null) {
        agregarNuevo(etiqueta, "number", { number: primerNumero(valor) }, "manejos");
        if (/[\p{L}]{2,}/u.test(valor)) detalles.push(`${etiqueta}: ${valor.trim()}`);
        continue;
      }
      sinLugar.push({ etiqueta, valor, origen, motivo: "sin_campo" });
    }
  };

  for (const [origen, cuerpo] of Object.entries(fuentes)) {
    if (cuerpo) procesar(cuerpo, origen);
  }

  // Textos largos que no son «Clave: valor»: van a su campo de texto del molde
  for (const [clave, etiquetas] of [
    ["apariencia", ["Aspecto Físico", "Apariencia"]],
    ["personalidad", ["Personalidad"]],
    ["historia", ["Historia", "Trasfondo"]],
  ]) {
    if (clave in valores) continue;
    for (const cuerpo of Object.values(fuentes)) {
      const t = cuerpo ? etiquetas.map((e) => textoDe(cuerpo, e)).find(Boolean) : null;
      if (t) {
        valores[clave] = { text: t.slice(0, 20000) };
        break;
      }
    }
  }

  // Si «Armadura actual» llegó antes que el máximo, el máximo ya está en la barra; si el máximo
  // vino solo, la barra queda llena (arriba). Las barras de vida y maná van al molde.
  for (const [clave, r] of Object.entries(recursos)) {
    if (Object.keys(r).length === 0) continue;
    const current = r.current ?? r.max;
    const max = r.max ?? r.current;
    valores[clave] = { current, max };
  }

  // «## Notas» del archivo principal: si son renglones sueltos («1 tirada gratis») son recordatorios; si
  // es un texto largo, una nota. Las aclaraciones de un número también se recuerdan.
  const recordatorios = [];
  if (fuentes.principal) {
    for (const s of seccionesDe(fuentes.principal)) {
      if (normalizar(s.titulo) !== "notas") continue;
      const cortos = renglonesCortos(s.texto);
      if (cortos) recordatorios.push(...cortos);
      else notas.push({ titulo: "Notas", texto: s.texto });
    }
  }
  if (sinLugar.length > 0) {
    notas.push({
      titulo: "Datos de la ficha sin campo propio",
      texto: sinLugar.map((x) => `${x.etiqueta}: ${x.valor}`).join("\n"),
    });
  }

  recordatorios.push(...detalles.map((d) => textoPlano(d).slice(0, 200)));

  return {
    archivo: { formato: FORMATO, ficha_id: fichaId, valores, nuevos, notas },
    recordatorios: [...new Set(recordatorios)].slice(0, MAX_RECORDATORIOS),
    resumen: {
      valores: Object.keys(valores).length,
      nuevos: nuevos.length,
      notas: notas.length,
      sinLugar: sinLugar.map((x) => ({ etiqueta: x.etiqueta, origen: x.origen, motivo: x.motivo })),
    },
  };
}
