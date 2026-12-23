// Ejecuta el plan contra una base, SIEMPRE con la sesión de una persona (el GM y, si se da, la dueña
// de la ficha): así valen los mismos permisos que en la web. Nunca usa la clave de servicio.
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { generateKeyBetween } from "fractional-indexing";
import { claveCampo } from "../../../src/lib/obsidian-import/texto.mjs";
import { FICHA_VIRTUAL } from "../../../src/lib/obsidian-import/plan.mjs";

const TANDA_OPS = 150;

/** Destinos permitidos sin más: el Supabase de pruebas (wiki-rol-test, 56321). */
export function destinoPermitido(url, { permitirDestino = false } = {}) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new Error("La URL de la base no es válida.");
  }
  if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") {
    if (!permitirDestino)
      throw new Error("Solo se corre contra una base local sin --permitir-destino.");
    return;
  }
  if (u.port !== "56321" && !permitirDestino) {
    throw new Error(
      `El puerto ${u.port} no es el de la base de pruebas (56321). Para otra base local hay que pasar --permitir-destino.`,
    );
  }
}

async function entrar(url, anonKey, { email, password }) {
  const sb = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`No pude entrar como ${email}: ${error.message}`);
  return { sb, userId: data.user.id };
}

const ok = ({ data, error }, que) => {
  if (error) throw new Error(`${que}: ${error.message}${error.hint ? ` (${error.hint})` : ""}`);
  return data;
};

/** Cambia los ids virtuales (ficha, objetos) por los de verdad en cualquier JSON del plan. */
export function reemplazar(valor, mapa) {
  let texto = JSON.stringify(valor);
  for (const [virtual, real] of mapa) texto = texto.split(virtual).join(real);
  return JSON.parse(texto);
}

/** Ids de posición entre hermanos: a0, a1… como pide la base (fractional-indexing). */
function posiciones(n) {
  const salida = [];
  let anterior = null;
  for (let i = 0; i < n; i++) {
    anterior = generateKeyBetween(anterior, null);
    salida.push(anterior);
  }
  return salida;
}

/** Aplana el árbol de bloques en operaciones `insert` (padres antes que hijos). */
export function opsDeBloques(entrada, mapa, parentId = null) {
  const ops = [];
  // Un bloque puede traer otros que lo siguen (un código muy largo, partido)
  const bloques = entrada.flatMap((b) => [b, ...(b.extras ?? [])]);
  const pos = posiciones(bloques.length);
  bloques.forEach((b, i) => {
    const b2 = reemplazar({ content: b.content }, mapa);
    ops.push({
      op: "insert",
      id: b.id,
      parent_id: parentId,
      type: b.type,
      content: b2.content,
      position: pos[i],
    });
    ops.push(...opsDeBloques(b.hijos, mapa, b.id));
  });
  return ops;
}

async function aplicarBloques(sb, pageId, bloques, mapa) {
  const ops = opsDeBloques(bloques, mapa);
  for (let i = 0; i < ops.length; i += TANDA_OPS) {
    ok(
      await sb.rpc("apply_block_ops", { p_page_id: pageId, p_ops: ops.slice(i, i + TANDA_OPS) }),
      "Guardar bloques",
    );
  }
  return ops.length;
}

/** Guarda el manifiesto cada vez que cambia algo: si se corta, igual se puede deshacer. */
function guardador(archivo, manifiesto) {
  return () => fs.writeFileSync(archivo, JSON.stringify(manifiesto, null, 2));
}

/**
 * @param plan lo que devuelve planificar()
 * @param cfg  { url, anonKey, gm, owner?, mundo, campana, partida, personaje, jugadorId?, crearEstructura?,
 *               crearFicha?, padreId?, visibilidad, salida }
 */
export async function ejecutar(plan, cfg, log = () => {}) {
  destinoPermitido(cfg.url, cfg);
  fs.mkdirSync(cfg.salida, { recursive: true });
  const sello = new Date().toISOString().replace(/[:.]/g, "-");
  const archivoManifiesto = path.join(cfg.salida, `manifiesto-${sello}.json`);
  const manifiesto = {
    version: 1,
    creado: new Date().toISOString(),
    destino: cfg.url,
    paginas: [],
    objetos: [],
    importaciones: [],
    tableros: [],
    estructura: {},
  };
  const guardar = guardador(archivoManifiesto, manifiesto);
  guardar();

  const { sb, userId } = await entrar(cfg.url, cfg.anonKey, cfg.gm);

  // --- Dónde: mundo, campaña, partida, personaje ---------------------------------------------------
  let mundo = ok(
    await sb.from("worlds").select("id, slug").eq("slug", cfg.mundo).maybeSingle(),
    "Buscar el mundo",
  );
  if (!mundo && cfg.crearEstructura) {
    mundo = { id: crypto.randomUUID() };
    ok(
      await sb
        .from("worlds")
        .insert({ id: mundo.id, name: cfg.mundo, slug: cfg.mundo, owner_id: userId }),
      "Crear el mundo de prueba",
    );
    manifiesto.estructura.mundoCreado = mundo.id;
    guardar();
  }
  if (!mundo) throw new Error("No existe ese mundo (o no sos su GM).");
  const worldId = mundo.id;
  manifiesto.worldId = worldId;

  let campana = ok(
    await sb
      .from("campaigns")
      .select("id")
      .eq("world_id", worldId)
      .eq("name", cfg.campana)
      .maybeSingle(),
    "Buscar la campaña",
  );
  if (!campana && cfg.crearEstructura) {
    campana = { id: crypto.randomUUID() };
    ok(
      await sb.from("campaigns").insert({ id: campana.id, world_id: worldId, name: cfg.campana }),
      "Crear campaña",
    );
    manifiesto.estructura.campanaCreada = campana.id;
  }
  if (!campana) throw new Error("No existe esa campaña.");
  let partida = ok(
    await sb
      .from("playthroughs")
      .select("id")
      .eq("campaign_id", campana.id)
      .eq("name", cfg.partida)
      .maybeSingle(),
    "Buscar la partida",
  );
  if (!partida && cfg.crearEstructura) {
    partida = { id: crypto.randomUUID() };
    ok(
      await sb
        .from("playthroughs")
        .insert({ id: partida.id, world_id: worldId, campaign_id: campana.id, name: cfg.partida }),
      "Crear partida",
    );
    manifiesto.estructura.partidaCreada = partida.id;
  }
  if (!partida) throw new Error("No existe esa partida.");
  manifiesto.playthroughId = partida.id;

  let personaje = ok(
    await sb
      .from("characters")
      .select("id")
      .eq("world_id", worldId)
      .eq("name", cfg.personaje)
      .maybeSingle(),
    "Buscar el personaje",
  );
  // Personaje sin jugador: lo crea el GM con la función de la base (personaje + participación + ficha).
  let creadoSinJugador = null;
  if (!personaje && cfg.sinJugador) {
    const filas = ok(
      await sb.rpc("create_unassigned_character", {
        p_playthrough_id: partida.id,
        p_name: cfg.personaje,
      }),
      "Crear personaje sin jugador",
    );
    creadoSinJugador = Array.isArray(filas) ? filas[0] : filas;
    personaje = { id: creadoSinJugador.character_id };
    manifiesto.estructura.personajeCreado = personaje.id;
    manifiesto.estructura.participacionCreada = creadoSinJugador.participation_id;
    manifiesto.estructura.fichaCreada = creadoSinJugador.sheet_id;
    guardar();
  }
  if (!personaje && cfg.crearEstructura) {
    personaje = { id: crypto.randomUUID() };
    ok(
      await sb.from("characters").insert({
        id: personaje.id,
        world_id: worldId,
        name: cfg.personaje,
        player_user_id: cfg.jugadorId ?? null,
      }),
      "Crear personaje",
    );
    manifiesto.estructura.personajeCreado = personaje.id;
  }
  if (!personaje) throw new Error("No existe ese personaje en el mundo.");
  let part = ok(
    await sb
      .from("participations")
      .select("id")
      .eq("playthrough_id", partida.id)
      .eq("character_id", personaje.id)
      .maybeSingle(),
    "Buscar la participación",
  );
  if (!part && cfg.crearEstructura) {
    part = { id: crypto.randomUUID() };
    ok(
      await sb.from("participations").insert({
        id: part.id,
        world_id: worldId,
        playthrough_id: partida.id,
        character_id: personaje.id,
      }),
      "Crear participación",
    );
    manifiesto.estructura.participacionCreada = part.id;
  }
  if (!part) throw new Error("Ese personaje no participa en esa partida.");
  manifiesto.participationId = part.id;
  guardar();

  // --- La ficha (la página de ficha y su hoja) ----------------------------------------------------
  let hoja = ok(
    await sb
      .from("character_sheets")
      .select("id, page_id")
      .eq("participation_id", part.id)
      .maybeSingle(),
    "Buscar la ficha",
  );
  if (!hoja && cfg.crearFicha) {
    const molde = ok(
      await sb
        .from("sheet_templates")
        .select("id")
        .eq("world_id", worldId)
        .eq("preset", "rolleandou")
        .maybeSingle(),
      "Buscar el molde Rolleandou",
    );
    if (!molde) throw new Error("El mundo no tiene el molde Rolleandou.");
    ok(
      await sb.rpc("create_participation_sheet", {
        p_participation_id: part.id,
        p_template_id: molde.id,
      }),
      "Crear la ficha",
    );
    hoja = ok(
      await sb
        .from("character_sheets")
        .select("id, page_id")
        .eq("participation_id", part.id)
        .maybeSingle(),
      "Buscar la ficha",
    );
    manifiesto.estructura.fichaCreada = hoja?.id ?? true;
  }
  if (!hoja)
    throw new Error(
      "El personaje no tiene ficha en esa partida (usá --crear-ficha solo en pruebas).",
    );
  manifiesto.sheetId = hoja.id;
  guardar();

  const mapa = new Map([[FICHA_VIRTUAL, hoja.page_id]]);
  const visibilidad =
    cfg.visibilidad === "gm"
      ? { visibility: "gm", visible_to: [] }
      : { visibility: "custom", visible_to: [part.id] };

  // --- Páginas: primero todas (para que las menciones tengan a quién apuntar), después el texto --
  const raizId = crypto.randomUUID();
  const filas = [
    {
      id: raizId,
      parent_id: cfg.padreId ?? null,
      kind: "folder",
      title: plan.carpetaRaiz.slice(0, 200),
      aliases: [],
    },
    ...plan.paginas.map((p) => ({
      id: p.id,
      parent_id: p.padreId ?? raizId,
      kind: p.tipo,
      title: p.titulo,
      aliases: p.alias,
    })),
  ];
  const hermanos = new Map();
  for (const f of filas) {
    const k = f.parent_id ?? "raiz";
    hermanos.set(k, (hermanos.get(k) ?? 0) + 1);
  }
  const usados = new Map();
  const conPosicion = filas.map((f) => {
    const k = f.parent_id ?? "raiz";
    const i = usados.get(k) ?? 0;
    usados.set(k, i + 1);
    return { ...f, _i: i, _k: k };
  });
  const posPorPadre = new Map([...hermanos].map(([k, n]) => [k, posiciones(n)]));
  const creadas = new Set();
  let pendientes = conPosicion;
  while (pendientes.length > 0) {
    const nivel = pendientes.filter(
      (f) =>
        f.parent_id === null || f.parent_id === (cfg.padreId ?? null) || creadas.has(f.parent_id),
    );
    if (nivel.length === 0) throw new Error("El árbol de páginas tiene un padre que no existe.");
    ok(
      await sb.from("pages").insert(
        nivel.map((f) => ({
          id: f.id,
          world_id: worldId,
          playthrough_id: partida.id,
          parent_id: f.parent_id,
          kind: f.kind,
          title: f.title,
          aliases: f.aliases,
          position: posPorPadre.get(f._k)[f._i],
          ...visibilidad,
        })),
      ),
      "Crear páginas",
    );
    for (const f of nivel) {
      creadas.add(f.id);
      manifiesto.paginas.push(f.id);
    }
    pendientes = pendientes.filter((f) => !creadas.has(f.id));
    guardar();
  }
  manifiesto.paginaRaiz = raizId;
  log(`Páginas creadas: ${manifiesto.paginas.length}`);

  // --- Objetos de la ficha (con su página, si tienen texto) ---------------------------------------
  const conTexto = [];
  for (const o of plan.objetos) {
    const id = ok(
      await sb.rpc("create_sheet_item", { p_sheet_id: hoja.id, p_name: o.nombre }),
      `Crear el objeto «${o.nombre}»`,
    );
    manifiesto.objetos.push(id);
    guardar();
    const patch = {
      quantity: o.cantidad,
      types: o.tipos,
      description: o.descripcion,
      rarity: o.rareza,
    };
    if (o.usos !== null) patch.uses = o.usos;
    ok(
      await sb.rpc("update_sheet_item", { p_item_id: id, p_patch: patch }),
      `Datos del objeto «${o.nombre}»`,
    );
    if (o.equipado)
      ok(
        await sb.rpc("set_sheet_item_equipped", { p_item_id: id, p_equipped: true }),
        `Equipar «${o.nombre}»`,
      );
    // La página del objeto se crea siempre: otras notas pueden enlazarla
    const pagina = ok(
      await sb.rpc("ensure_item_page", { p_item_id: id }),
      `Página del objeto «${o.nombre}»`,
    );
    mapa.set(o.virtualId, pagina);
    manifiesto.paginas.push(pagina);
    conTexto.push({ o, pagina });
  }
  guardar();
  log(`Objetos creados: ${manifiesto.objetos.length}`);

  // --- El texto de cada página --------------------------------------------------------------------
  let nBloques = 0;
  for (const p of plan.paginas) nBloques += await aplicarBloques(sb, p.id, p.bloques, mapa);
  for (const { o, pagina } of conTexto)
    nBloques += await aplicarBloques(sb, pagina, o.bloques, mapa);
  log(`Bloques guardados: ${nBloques}`);

  // --- Lienzos → tableros (solo si la base ya los tiene) ------------------------------------------
  for (const l of plan.lienzos) {
    const sonda = await sb.from("boards").select("id").limit(1);
    if (sonda.error) {
      manifiesto.tablerosPendientes = (manifiesto.tablerosPendientes ?? 0) + 1;
      log(`Lienzo «${l.nombre}»: la base todavía no tiene tableros; queda sin crear.`);
      continue;
    }
    const tablero = { id: crypto.randomUUID() };
    ok(
      await sb.from("boards").insert({
        id: tablero.id,
        world_id: worldId,
        kind: "canvas",
        name: l.nombre.slice(0, 120),
      }),
      "Crear el tablero",
    );
    manifiesto.tableros.push(tablero.id);
    guardar();
    const idsNodo = new Map();
    // Una página va una sola vez por tablero: otra tarjeta que apunta a la misma usa esa tarjeta
    const nodoDePagina = new Map();
    const filasNodo = l.nodos.flatMap((n) => {
      const real = n.pageId ? reemplazar(n.pageId, mapa) : null;
      if (real && nodoDePagina.has(real)) {
        idsNodo.set(n.id, nodoDePagina.get(real));
        return [];
      }
      const id = crypto.randomUUID();
      idsNodo.set(n.id, id);
      if (real) nodoDePagina.set(real, id);
      return {
        id,
        world_id: worldId,
        board_id: tablero.id,
        x: n.x,
        y: n.y,
        ...(real ? { ref_page_id: real } : { note: n.nota }),
      };
    });
    if (filasNodo.length > 0)
      ok(await sb.from("board_nodes").insert(filasNodo), "Crear tarjetas del tablero");
    const filasConexion = l.conexiones.map((c) => ({
      world_id: worldId,
      board_id: tablero.id,
      from_node_id: idsNodo.get(c.desde),
      to_node_id: idsNodo.get(c.hacia),
      label: c.etiqueta,
      directed: c.dirigida,
    }));
    if (filasConexion.length > 0)
      ok(await sb.from("board_edges").insert(filasConexion), "Crear conexiones");
  }
  guardar();

  // --- La ficha: se arma el archivo y, si hay sesión de la dueña, se importa ----------------------
  const archivoFicha = { ...plan.ficha.archivo, ficha_id: hoja.id };
  // El script no escribe los recordatorios de la ficha: van como una nota, para no perderlos
  if (plan.ficha.recordatorios.length > 0)
    archivoFicha.notas = [
      ...archivoFicha.notas,
      { titulo: "Recordatorios", texto: plan.ficha.recordatorios.join("\n") },
    ];
  const rutaFicha = path.join(cfg.salida, `ficha-${sello}.json`);
  fs.writeFileSync(rutaFicha, JSON.stringify(archivoPublico(archivoFicha), null, 2));
  manifiesto.archivoFicha = rutaFicha;
  // Quién importa: la dueña si se da su sesión; si el personaje no tiene jugador, el propio GM.
  const duenoPj = ok(
    await sb.from("characters").select("player_user_id").eq("id", personaje.id).maybeSingle(),
    "Ver el jugador del personaje",
  );
  const sinJugadorAun = duenoPj && duenoPj.player_user_id == null;
  if (cfg.owner || sinJugadorAun) {
    const dueno = cfg.owner ? await entrar(cfg.url, cfg.anonKey, cfg.owner) : { sb };
    manifiesto.importoGm = !cfg.owner;
    const tandas = partirFicha(archivoFicha);
    for (const t of tandas) {
      const importId = crypto.randomUUID();
      const { revisar } = await importarFicha(dueno.sb, hoja.id, importId, t);
      manifiesto.importaciones.push(importId);
      if (revisar.length > 0)
        manifiesto.fichaParaRevisar = [...(manifiesto.fichaParaRevisar ?? []), ...revisar];
      guardar();
    }
    log(
      `Ficha importada en ${tandas.length} tanda(s); líneas que no entraron: ${(manifiesto.fichaParaRevisar ?? []).length}.`,
    );
  } else {
    log(
      "Ficha: el personaje ya tiene jugador y falta su sesión. El archivo quedó listo para importar desde su pantalla.",
    );
  }
  guardar();
  return { manifiesto, archivoManifiesto, rutaFicha };
}

const MALAS = new Set(["no_reconocido", "revisar"]);

/**
 * Importa una tanda como lo hace la pantalla de la dueña: vista previa, se sacan las líneas que la base
 * marca para revisar (no frenan al resto: van a una nota «Para revisar»), y se guarda con lo que vio.
 * Devuelve las líneas que no entraron (clave y motivo, sin valores).
 */
export async function importarFicha(sb, sheetId, importId, tanda) {
  let data = tanda;
  const revisar = [];
  let vista = ok(
    await sb.rpc("preview_sheet_import", { p_sheet_id: sheetId, p_data: data }),
    "Vista previa de la ficha",
  );
  const malasValores = vista.valores.filter((l) => MALAS.has(l.estado));
  const malasNuevos = vista.nuevos.filter((l) => MALAS.has(l.estado));
  const malasNotas = vista.notas.filter((l) => MALAS.has(l.estado));
  if (malasValores.length + malasNuevos.length + malasNotas.length > 0) {
    const texto = [];
    const valores = { ...data.valores };
    for (const l of malasValores) {
      revisar.push({ clave: l.clave, motivo: l.motivo ?? l.estado });
      texto.push(`${l.clave}: ${JSON.stringify(valores[l.clave])}`);
      delete valores[l.clave];
    }
    const malos = new Set(malasNuevos.map((l) => l.indice));
    data.nuevos.forEach((n, i) => {
      if (!malos.has(i)) return;
      revisar.push({
        clave: n.nombre,
        motivo: malasNuevos.find((l) => l.indice === i).motivo ?? "revisar",
      });
      texto.push(`${n.nombre} (${n.tipo}): ${JSON.stringify(n.valor)}`);
    });
    const malasN = new Set(malasNotas.map((l) => l.indice));
    data = {
      valores,
      nuevos: data.nuevos.filter((_, i) => !malos.has(i)),
      notas: [
        ...data.notas.filter((_, i) => !malasN.has(i)),
        { titulo: "Para revisar", texto: texto.join("\n").slice(0, 20000) || "(sin detalle)" },
      ],
    };
    vista = ok(
      await sb.rpc("preview_sheet_import", { p_sheet_id: sheetId, p_data: data }),
      "Vista previa de la ficha",
    );
    if ([...vista.valores, ...vista.nuevos, ...vista.notas].some((l) => MALAS.has(l.estado))) {
      throw new Error("La ficha sigue teniendo líneas que no se pueden importar.");
    }
  }
  const vistos = {};
  for (const l of [...vista.valores, ...vista.nuevos]) if (l.campo_id) vistos[l.clave] = l.actual;
  ok(
    await sb.rpc("import_sheet", {
      p_sheet_id: sheetId,
      p_import_id: importId,
      p_data: { ...data, vistos },
    }),
    "Importar la ficha",
  );
  return { revisar };
}

/** El archivo para importar desde la pantalla de la dueña: el formato público no admite «modulo». */
export function archivoPublico(archivo) {
  return { ...archivo, nuevos: archivo.nuevos.map(({ modulo: _modulo, ...resto }) => resto) };
}

/**
 * Lo que recibe import_sheet (no lleva `formato` ni `ficha_id`). El importador acepta hasta 50 campos
 * nuevos y 40 notas por vez: el resto va en más tandas. Cada campo nuevo lleva un `ref` estable, así
 * volver a correr la mudanza no duplica campos.
 */
export function partirFicha(archivo, { nuevos = 50, notas = 40 } = {}) {
  const tandas = [];
  const n = Math.max(
    1,
    Math.ceil(archivo.nuevos.length / nuevos),
    Math.ceil(archivo.notas.length / notas),
  );
  const conRef = archivo.nuevos.map((c) => ({ ref: `obsidian_${claveCampo(c.nombre)}`, ...c }));
  for (let i = 0; i < n; i++) {
    tandas.push({
      valores: i === 0 ? archivo.valores : {},
      nuevos: conRef.slice(i * nuevos, (i + 1) * nuevos),
      notas: archivo.notas.slice(i * notas, (i + 1) * notas),
    });
  }
  return tandas;
}

/** Deshace una mudanza a partir de su manifiesto. Cada paso es independiente: sigue aunque uno falle. */
export async function deshacer(manifiesto, cfg, log = () => {}) {
  destinoPermitido(cfg.url, cfg);
  const fallas = [];
  const probar = async (que, fn) => {
    try {
      await fn();
    } catch (e) {
      fallas.push(`${que}: ${e.message}`);
    }
  };
  const { sb } = await entrar(cfg.url, cfg.anonKey, cfg.gm);
  for (const id of [...(manifiesto.tableros ?? [])].reverse()) {
    await probar("tablero", async () =>
      ok(await sb.from("boards").delete().eq("id", id), "Borrar tablero"),
    );
  }
  if ((manifiesto.importaciones ?? []).length > 0) {
    if (!cfg.owner && !manifiesto.importoGm)
      fallas.push("importaciones: falta la sesión de la dueña para deshacer la ficha");
    else {
      // Si importó el GM (personaje sin jugador), él mismo puede deshacer mientras no tenga jugador.
      const dueno = cfg.owner ? await entrar(cfg.url, cfg.anonKey, cfg.owner) : { sb };
      for (const id of [...manifiesto.importaciones].reverse()) {
        await probar("ficha", async () =>
          ok(
            await dueno.sb.rpc("undo_sheet_import", {
              p_sheet_id: manifiesto.sheetId,
              p_import_id: id,
            }),
            "Deshacer la importación",
          ),
        );
      }
    }
  }
  for (const id of [...(manifiesto.objetos ?? [])].reverse()) {
    await probar("objeto", async () =>
      ok(await sb.rpc("delete_sheet_item", { p_item_id: id }), "Borrar objeto"),
    );
  }
  if (manifiesto.paginaRaiz) {
    await probar("páginas", async () =>
      ok(await sb.rpc("trash_page", { p_page_id: manifiesto.paginaRaiz }), "Mandar a la papelera"),
    );
  }
  for (const id of [...(manifiesto.paginas ?? [])].reverse()) {
    await probar("página", async () => {
      await sb.rpc("trash_page", { p_page_id: id }); // los objetos tienen su página fuera del árbol
      ok(await sb.rpc("purge_page", { p_page_id: id }), "Borrar página");
    });
  }
  log(fallas.length === 0 ? "Todo deshecho." : `Quedaron ${fallas.length} pasos sin deshacer.`);
  return { fallas };
}
