// El plan de la mudanza: de la bóveda a todo lo que se va a crear, SIN tocar la base.
// Cada página, objeto y bloque ya trae su id (se crea con ese id), así todo queda registrado de antemano.
import { crearResolvedor } from "./boveda.mjs";
import { armarFicha } from "../../../src/lib/obsidian-import/ficha.mjs";
import { esObjeto, objetoDe } from "./inventario.mjs";
import { lienzoATablero } from "./lienzo.mjs";
import {
  aContenido,
  bloqueFoto,
  contarBloques,
  indiceTitulos,
  parsearBloques,
} from "./markdown.mjs";
import { normalizar } from "../../../src/lib/obsidian-import/texto.mjs";

const randomUUID = () => globalThis.crypto.randomUUID();

/** Id «virtual» de la ficha: al ejecutar se cambia por el de la página de ficha de verdad. */
export const FICHA_VIRTUAL = "00000000-0000-4000-8000-00000000f1c4";

const FOTOS = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"]);

const esPlantilla = (a) => /^[-–]\s/.test(a.nombre) || normalizar(a.nombre).includes("plantilla");

/** Orden natural y estable, el que usa el árbol. */
const porNombre = (a, b) => a.localeCompare(b, "es", { numeric: true });

/**
 * @param boveda  lo que devuelve leerBoveda
 * @param opciones { carpetaRaiz, personaje }
 */
export function planificar(boveda, opciones = {}) {
  // En la web (`web: true`) la nota principal y las estadísticas TAMBIÉN quedan como páginas (nada se
  // pierde), las fotos vienen en la carpeta y los objetos no son páginas: un enlace a un objeto queda como texto.
  const web = opciones.web === true;
  const avisos = { conteos: {}, detalle: [] };
  const contar = (k, detalle) => {
    avisos.conteos[k] = (avisos.conteos[k] ?? 0) + 1;
    if (detalle) avisos.detalle.push({ tipo: k, detalle });
  };
  const sinLugar = []; // { origen, motivo }
  const md = boveda.archivos.filter((a) => a.ext === "md");

  // --- Qué es cada nota -----------------------------------------------------------------------
  // Solo una nota suelta en la raíz es «la ficha»; con varias no se adivina cuál (cada una es una página)
  const raices = md.filter((a) => !a.rel.includes("/"));
  const principal = raices.length === 1 ? raices[0] : undefined;
  const fuente = (re) =>
    md.find(
      (a) => re.test(normalizar(a.nombre)) && /informacion/.test(normalizar(a.rel.split("/")[0])),
    );
  const estadisticas = fuente(/^estadisticas$/);
  const basica = fuente(/^informacion basica$/);
  const objetos = md.filter((a) => esObjeto(a) && a !== principal);
  const archivoInventario = md.find((a) => normalizar(a.nombre) === "inventario" && !esObjeto(a));
  const enPagina = [];
  for (const a of md) {
    if ((!web && (a === principal || a === estadisticas)) || objetos.includes(a)) continue;
    if (esPlantilla(a)) {
      sinLugar.push({ origen: a.rel, motivo: "plantilla_de_obsidian" });
      continue;
    }
    enPagina.push(a);
  }
  for (const a of boveda.archivos) {
    if (a.ext === "base") sinLugar.push({ origen: a.rel, motivo: "vista_de_base_de_datos" });
    else if (!["md", "canvas"].includes(a.ext))
      sinLugar.push({ origen: a.rel, motivo: "archivo_no_importable" });
  }

  // --- El árbol de páginas ---------------------------------------------------------------------
  // Cada carpeta es una página; la nota que se llama como la carpeta (dentro o al lado) es su texto.
  const carpetas = new Map(); // ruta → nodo
  const nodoCarpeta = (ruta) => {
    if (ruta === "") return null;
    if (!carpetas.has(ruta)) {
      const trozos = ruta.split("/");
      carpetas.set(ruta, {
        id: randomUUID(),
        ruta,
        titulo: trozos[trozos.length - 1],
        padre: nodoCarpeta(trozos.slice(0, -1).join("/")),
        archivos: [],
        alias: [],
      });
    }
    return carpetas.get(ruta);
  };
  const absorbidas = new Set();
  const dirsConPagina = new Set(
    enPagina.map((a) => a.rel.split("/").slice(0, -1).join("/")).filter(Boolean),
  );
  for (const d of [...dirsConPagina]) {
    // sus ancestros también tienen que existir
    const t = d.split("/");
    for (let i = 1; i <= t.length; i++) dirsConPagina.add(t.slice(0, i).join("/"));
  }
  for (const ruta of dirsConPagina) nodoCarpeta(ruta);
  for (const nodo of carpetas.values()) {
    const nombre = normalizar(nodo.titulo);
    const hermana = enPagina.find((a) => a.rel === `${nodo.ruta}.md`);
    const interna = enPagina.find(
      (a) =>
        a.rel.startsWith(`${nodo.ruta}/`) &&
        !a.rel.slice(nodo.ruta.length + 1).includes("/") &&
        normalizar(a.nombre) === nombre,
    );
    for (const a of [hermana, interna]) {
      if (a && !absorbidas.has(a)) {
        nodo.archivos.push(a);
        absorbidas.add(a);
      }
    }
  }
  const nodos = []; // { id, tipo, titulo, padre (nodo), archivos[], alias[] }
  for (const n of carpetas.values()) nodos.push({ ...n, esCarpeta: true });
  for (const a of enPagina) {
    if (absorbidas.has(a)) continue;
    const dir = a.rel.split("/").slice(0, -1).join("/");
    nodos.push({
      id: randomUUID(),
      titulo: a.nombre,
      padre: dir ? carpetas.get(dir) : null,
      archivos: [a],
      alias: [],
      esCarpeta: false,
    });
  }
  for (const n of nodos) {
    for (const a of n.archivos) {
      const al = a.fm?.aliases;
      for (const x of Array.isArray(al) ? al : al ? [al] : []) n.alias.push(String(x));
    }
  }

  // --- A qué página apunta cada archivo (para los [[enlaces]]) ----------------------------------
  const paginaDe = new Map(); // rel → { id, nodo }
  for (const n of nodos) for (const a of n.archivos) paginaDe.set(a.rel, n.id);
  if (principal && !web) paginaDe.set(principal.rel, FICHA_VIRTUAL);
  if (estadisticas && !web) paginaDe.set(estadisticas.rel, FICHA_VIRTUAL);
  const itemsPlan = objetos.map((a) => ({ archivo: a, virtualId: randomUUID() }));
  for (const it of itemsPlan) paginaDe.set(it.archivo.rel, it.virtualId);

  // --- Bloques de cada página -------------------------------------------------------------------
  const estructuras = new Map(); // nodo.id | item.virtualId → estructura de bloques
  const aviso = (k) => avisos.conteos[`md_${k}`] ?? 0;
  void aviso;
  const avMd = {};
  for (const n of nodos) {
    const e = [];
    for (const a of n.archivos) e.push(...parsearBloques(a.cuerpo, avMd));
    // Un primer `# Título` igual al de la página la repetiría arriba del texto: se saltea
    if (e[0]?.tipo === "heading_1" && normalizar(e[0].texto) === normalizar(n.titulo)) e.shift();
    estructuras.set(n.id, e);
  }
  for (const it of itemsPlan)
    estructuras.set(it.virtualId, parsearBloques(it.archivo.cuerpo, avMd));
  for (const [k, v] of Object.entries(avMd)) avisos.conteos[`md_${k}`] = v;
  const titulosPorPagina = new Map();
  for (const [id, est] of estructuras) titulosPorPagina.set(id, indiceTitulos(est));
  if (estadisticas) titulosPorPagina.set(FICHA_VIRTUAL, new Map());

  const resolver = crearResolvedor(boveda.archivos);
  const idsObjetos = new Set(itemsPlan.map((i) => i.virtualId));
  // Fotos de la carpeta (solo en la web): por nombre de archivo y por el final de su ruta
  const fotos = new Map();
  const fotosUsadas = new Set();
  if (web) {
    for (const a of boveda.archivos) if (FOTOS.has(a.ext)) fotos.set(normalizar(a.rel), a.rel);
  }
  const buscarFoto = (destino) => {
    const limpio = normalizar(
      String(destino)
        .split("|")[0]
        .replace(/^\.?\//, ""),
    );
    if (limpio === "") return null;
    let ruta = fotos.get(limpio);
    if (!ruta) {
      for (const [k, v] of fotos) {
        if (k === limpio || k.endsWith(` ${limpio}`) || limpio.endsWith(` ${k}`)) {
          ruta = v;
          break;
        }
      }
    }
    if (ruta) fotosUsadas.add(ruta);
    return ruta ?? null;
  };
  const crearCtx = (archivoActual, conFotos = true) => ({
    contar,
    ...(web && conFotos ? { imagen: buscarFoto } : {}),
    enlace(destino, ancla) {
      let archivo;
      if (destino === "") archivo = archivoActual;
      else {
        const r = resolver(destino);
        if (!r.archivo) return { roto: true, motivo: r.motivo };
        archivo = r.archivo;
        if (r.ambiguo) contar("enlace_ambiguo", destino);
      }
      if (!archivo || ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(archivo.ext))
        return { imagen: true };
      const pageId = paginaDe.get(archivo.rel);
      if (web && idsObjetos.has(pageId)) {
        contar("enlace_a_objeto", archivo.nombre);
        return { roto: true, motivo: "objeto" };
      }
      if (!pageId) {
        // Una base o un lienzo: no son páginas
        return { roto: true, motivo: archivo.ext };
      }
      const blockId = ancla ? titulosPorPagina.get(pageId)?.get(normalizar(ancla)) : undefined;
      if (ancla && !blockId && ancla !== "") contar("ancla_sin_titulo", ancla);
      return { pageId, blockId, titulo: archivo.nombre };
    },
  });

  // «Portada: "[[Mapa.png]]"» en la cabecera de la nota: es su primera imagen (la ficha la usa para
  // la sección). Si el texto ya la muestra, no se repite.
  const portadas = (archivos, bloques) => {
    const usadas = new Set();
    const juntar = (lista) => {
      for (const b of lista) {
        if (b.ruta) usadas.add(b.ruta);
        juntar(b.hijos ?? []);
        juntar(b.extras ?? []);
      }
    };
    juntar(bloques);
    const salida = [];
    for (const a of archivos) {
      const campo = Object.entries(a.fm ?? {}).find(([k]) =>
        /^(portada|cover|banner)$/.test(normalizar(k)),
      )?.[1];
      const nombre = String((Array.isArray(campo) ? campo[0] : campo) ?? "")
        .replace(/^!?\[\[|\]\]$/g, "")
        .trim();
      if (nombre === "" || /^https?:/i.test(nombre)) continue;
      const ruta = buscarFoto(nombre);
      if (!ruta) contar("imagen_sin_archivo", nombre.split("|")[0]);
      else if (!usadas.has(ruta)) {
        usadas.add(ruta);
        salida.push(bloqueFoto({ ruta }));
      }
    }
    return salida;
  };

  const paginas = [];
  for (const n of nodos) {
    const ctx = crearCtx(n.archivos[0] ?? null);
    const bloques = estructuras
      .get(n.id)
      .map((b) => aContenido(b, ctx))
      .filter(Boolean);
    if (web) bloques.unshift(...portadas(n.archivos, bloques));
    paginas.push({
      id: n.id,
      padreId: n.padre ? n.padre.id : null,
      tipo: n.esCarpeta && bloques.length === 0 ? "folder" : "page",
      titulo: n.titulo.slice(0, 200),
      alias: [...new Set(n.alias)].slice(0, 20),
      origen: n.archivos.map((a) => a.rel),
      bloques,
    });
  }
  // Las notas de donde sale la ficha se dejan (traen todo el texto original), pero en su propia carpeta:
  // así no compiten con la ficha en el árbol.
  const origenFicha = new Set(
    [estadisticas, basica, archivoInventario].filter(Boolean).map((a) => a.rel),
  );
  const carpetaOriginal = {
    id: globalThis.crypto.randomUUID(),
    padreId: null,
    tipo: "folder",
    titulo: "Original de Obsidian",
    alias: [],
    origen: [],
    bloques: [],
  };
  let hayOriginal = false;
  for (const p of paginas) {
    if (p.tipo === "page" && p.origen.some((rel) => origenFicha.has(rel))) {
      p.padreId = carpetaOriginal.id;
      hayOriginal = true;
    }
  }
  if (hayOriginal) paginas.push(carpetaOriginal);
  const objetosFicha = [];
  const avObj = [];
  for (const it of itemsPlan) {
    const ctx = crearCtx(it.archivo, false); // el objeto es una ficha, no una página: sin fotos
    const bloques = estructuras
      .get(it.virtualId)
      .map((b) => aContenido(b, ctx))
      .filter(Boolean);
    objetosFicha.push({ ...objetoDe(it.archivo, avObj), virtualId: it.virtualId, bloques });
  }

  // Carpetas sin nada adentro (ni texto ni hijos) no se crean
  const conHijos = new Set(paginas.map((p) => p.padreId).filter(Boolean));
  let podadas = true;
  while (podadas) {
    podadas = false;
    for (let i = paginas.length - 1; i >= 0; i--) {
      const p = paginas[i];
      if (p.tipo === "folder" && !conHijos.has(p.id)) {
        paginas.splice(i, 1);
        podadas = true;
      }
    }
    conHijos.clear();
    for (const p of paginas) if (p.padreId) conHijos.add(p.padreId);
  }
  // Padres antes que hijos, y orden estable entre hermanos
  const ordenados = [];
  const hijosDe = new Map();
  for (const p of paginas) {
    const k = p.padreId ?? "raiz";
    if (!hijosDe.has(k)) hijosDe.set(k, []);
    hijosDe.get(k).push(p);
  }
  const bajar = (k) => {
    for (const p of (hijosDe.get(k) ?? []).sort((a, b) => porNombre(a.titulo, b.titulo))) {
      ordenados.push(p);
      bajar(p.id);
    }
  };
  bajar("raiz");

  // --- Ficha -------------------------------------------------------------------------------------
  const ficha = armarFicha(
    {
      principal: principal?.cuerpo ?? null,
      estadisticas: estadisticas?.cuerpo ?? null,
      basica: basica?.cuerpo ?? null,
      inventario: archivoInventario?.cuerpo ?? null,
    },
    { fichaId: "__FICHA_ID__" },
  );

  // --- Lienzo ------------------------------------------------------------------------------------
  const lienzos = boveda.archivos
    .filter((a) => a.ext === "canvas")
    .map((a) => ({
      nombre: a.nombre,
      ...lienzoATablero(a.texto, (ruta) => {
        const r = resolver(ruta);
        const id = r.archivo ? paginaDe.get(r.archivo.rel) : null;
        return id ? { pageId: id } : null;
      }),
    }));

  return {
    personaje: opciones.personaje ?? null,
    carpetaRaiz: opciones.carpetaRaiz ?? boveda.nombre,
    paginas: ordenados,
    objetos: objetosFicha,
    avisosObjetos: avObj,
    ficha,
    lienzos,
    sinLugar: sinLugar.filter((x) => !fotosUsadas.has(x.origen)),
    fotosUsadas: [...fotosUsadas],
    avisos,
    resumen: {
      paginas: ordenados.length,
      carpetas: ordenados.filter((p) => p.tipo === "folder").length,
      bloques:
        ordenados.reduce((n, p) => n + contarBloques(p.bloques), 0) +
        objetosFicha.reduce((n, o) => n + contarBloques(o.bloques), 0),
      objetos: objetosFicha.length,
      lienzos: lienzos.length,
    },
  };
}
