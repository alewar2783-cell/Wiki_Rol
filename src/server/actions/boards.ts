"use server";

import { generateKeyBetween } from "fractional-indexing";
import type { z } from "zod";
import { type Starter, STARTER_DEFINITIONS, STARTERS } from "@/lib/boards/starters";
import {
  connectInput,
  createBoardInput,
  destinationInput,
  editNodeInput,
  idInput,
  moveNodesInput,
  nodeIdsInput,
  placedInput,
  updateBoardInput,
  updateEdgeInput,
  visibilityInput,
  type CardType,
  type Destination,
  type Placed,
  type VisibilityInput,
} from "@/lib/boards/types";
import {
  done,
  fail,
  gmWorld,
  invalid,
  notFound,
  settle,
  type BoardsResult,
} from "@/server/boards-write";
import { createSupabaseServerClient } from "@/server/supabase";

// Tableros, sus tarjetas y conexiones, y `place`. Solo el GM escribe: cada acción valida la FORMA,
// comprueba que quien llama es GM (y no está en «Ver como…») y escribe filtrando por el mundo; la
// base lo vuelve a vigilar. Quitar un nodo o borrar un tablero nunca borra lo referenciado.

const ok = (id: string) => idInput.safeParse(id).success;

const visibilityColumns = (v: z.output<typeof visibilityInput> | undefined) =>
  v ? { visibility: v.visibility, visible_to: v.visibleTo } : {};

const REF_COLUMN = {
  page: "ref_page_id",
  map: "ref_map_id",
  dungeon: "ref_dungeon_id",
  board: "ref_board_id",
} as const satisfies Record<CardType, string>;

const TARGET_COLUMN = {
  page: "target_page_id",
  map: "target_map_id",
  dungeon: "target_dungeon_id",
  board: "target_board_id",
} as const satisfies Record<CardType, string>;

// ---------------------------------------------------------------------------
// Tableros
// ---------------------------------------------------------------------------
export async function createBoard(
  worldSlug: string,
  input: z.input<typeof createBoardInput>,
): Promise<BoardsResult> {
  const parsed = createBoardInput.safeParse(input);
  if (!parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("boards")
    .insert({ world_id: gm.world.id, ...parsed.data })
    .select("id")
    .single();
  if (error) return fail(error.code);
  return done(data.id);
}

/**
 * Un lienzo nuevo con las notas y conexiones de ejemplo de su punto de partida. Usa las mismas acciones que la pantalla:
 * todo nace como el lienzo (solo el GM). Si un ejemplo falla, el lienzo queda igual y se abre con lo que haya.
 */
export async function createBoardFromStarter(
  worldSlug: string,
  input: { starter: Starter; name: string },
): Promise<BoardsResult> {
  if (!STARTERS.includes(input.starter)) return invalid();
  const { kind, template, notes, edges } = STARTER_DEFINITIONS[input.starter];
  const board = await createBoard(worldSlug, { kind, template, name: input.name });
  if (!board.ok || !board.id) return board;
  const boardId = board.id;
  const nodeIds: (string | undefined)[] = [];
  for (const { text, x, y } of notes) {
    const node = await place(worldSlug, { type: "board", boardId, x, y }, { type: "note", text });
    nodeIds.push(node.ok ? node.id : undefined);
  }
  for (const { from, to, ...edge } of edges) {
    const [a, b] = [nodeIds[from], nodeIds[to]];
    if (a && b) await connect(worldSlug, boardId, { ...edge, from: a, to: b });
  }
  return board;
}

/** Renombrar (o cambiar la plantilla de un árbol). */
export async function updateBoard(
  worldSlug: string,
  boardId: string,
  input: z.input<typeof updateBoardInput>,
): Promise<BoardsResult> {
  const parsed = updateBoardInput.safeParse(input);
  if (!ok(boardId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("boards")
      .update(parsed.data)
      .eq("id", boardId)
      .eq("world_id", gm.world.id)
      .is("deleted_at", null)
      .select("id"),
  );
}

export async function setBoardVisibility(
  worldSlug: string,
  boardId: string,
  input: VisibilityInput,
): Promise<BoardsResult> {
  const parsed = visibilityInput.safeParse(input);
  if (!ok(boardId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("boards")
      .update(visibilityColumns(parsed.data))
      .eq("id", boardId)
      .eq("world_id", gm.world.id)
      .is("deleted_at", null)
      .select("id"),
  );
}

export async function trashBoard(worldSlug: string, boardId: string): Promise<BoardsResult> {
  if (!ok(boardId)) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("boards")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", boardId)
      .eq("world_id", gm.world.id)
      .is("deleted_at", null)
      .select("id"),
  );
}

export async function restoreBoard(worldSlug: string, boardId: string): Promise<BoardsResult> {
  if (!ok(boardId)) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("boards")
      .update({ deleted_at: null })
      .eq("id", boardId)
      .eq("world_id", gm.world.id)
      .not("deleted_at", "is", null)
      .select("id"),
  );
}

/** Borrado definitivo, solo desde la papelera. */
export async function deleteBoard(worldSlug: string, boardId: string): Promise<BoardsResult> {
  if (!ok(boardId)) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("boards")
      .delete()
      .eq("id", boardId)
      .eq("world_id", gm.world.id)
      .not("deleted_at", "is", null)
      .select("id"),
  );
}

// ---------------------------------------------------------------------------
// Poner una tarjeta en algún lado
// ---------------------------------------------------------------------------
/**
 * La única entrada para poner algo en algún lado (arrastrar, «+», selector, «Anclar en otro lado»).
 * Si la tarjeta ya estaba ahí, devuelve la que había (no la mueve ni cambia su visibilidad).
 * Sin `visibility`, la base decide: sigue al contenedor si está oculto, y nace oculta si ya se ve.
 */
export async function place(
  worldSlug: string,
  destination: Destination,
  placed: Placed,
  visibility?: VisibilityInput,
): Promise<BoardsResult> {
  const to = destinationInput.safeParse(destination);
  const what = placedInput.safeParse(placed);
  const vis = visibilityInput.optional().safeParse(visibility);
  if (!to.success || !what.success || !vis.success) return invalid();
  // Una nota suelta solo vive en un tablero
  if (to.data.type === "page" && what.data.type === "note") return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const world = { world_id: gm.world.id };
  const extra = visibilityColumns(vis.data);

  if (to.data.type === "board") {
    const { boardId, x, y, id } = to.data;
    const content =
      what.data.type === "note"
        ? { note: what.data.text }
        : { [REF_COLUMN[what.data.type]]: what.data.id };
    const { data, error } = await supabase
      .from("board_nodes")
      .insert({ ...world, ...(id ? { id } : {}), board_id: boardId, x, y, ...content, ...extra })
      .select("id")
      .single();
    if (!error) return done(data.id);
    if (error.code !== "23505" || what.data.type === "note") return fail(error.code);
    const existing = await supabase
      .from("board_nodes")
      .select("id")
      .eq("board_id", boardId)
      .eq(REF_COLUMN[what.data.type], what.data.id)
      .maybeSingle();
    return existing.data ? done(existing.data.id) : fail(error.code);
  }

  if (what.data.type === "note") return invalid();
  const { pageId } = to.data;
  const last = await supabase
    .from("anchors")
    .select("position")
    .eq("container_page_id", pageId)
    .order("position", { ascending: false })
    .limit(1);
  if (last.error) return fail(last.error.code);
  const column = TARGET_COLUMN[what.data.type];
  const { data, error } = await supabase
    .from("anchors")
    .insert({
      ...world,
      container_page_id: pageId,
      position: generateKeyBetween(last.data?.[0]?.position ?? null, null),
      [column]: what.data.id,
      ...extra,
    })
    .select("id")
    .single();
  if (!error) return done(data.id);
  if (error.code !== "23505") return fail(error.code);
  const existing = await supabase
    .from("anchors")
    .select("id")
    .eq("container_page_id", pageId)
    .eq(column, what.data.id)
    .maybeSingle();
  return existing.data ? done(existing.data.id) : fail(error.code);
}

// ---------------------------------------------------------------------------
// Tarjetas y notas de un tablero
// ---------------------------------------------------------------------------
/** Mueve varias a la vez. Si alguna ya no está en el tablero, avisa (las demás quedan movidas). */
export async function moveNodes(
  worldSlug: string,
  boardId: string,
  nodes: z.input<typeof moveNodesInput>,
): Promise<BoardsResult> {
  const parsed = moveNodesInput.safeParse(nodes);
  if (!ok(boardId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const board = await supabase
    .from("boards")
    .select("id")
    .eq("id", boardId)
    .eq("world_id", gm.world.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (board.error) return fail(board.error.code);
  if (!board.data) return notFound();
  const { data, error } = await supabase.rpc("move_board_nodes", {
    p_board_id: boardId,
    p_nodes: parsed.data,
  });
  if (error) return fail(error.code);
  if (data !== new Set(parsed.data.map((n) => n.id)).size) return notFound();
  return done();
}

/** Texto de una nota suelta y/o quién ve el nodo. */
export async function editNode(
  worldSlug: string,
  nodeId: string,
  input: z.input<typeof editNodeInput>,
): Promise<BoardsResult> {
  const parsed = editNodeInput.safeParse(input);
  if (!ok(nodeId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { note, visibility } = parsed.data;
  const update = supabase
    .from("board_nodes")
    .update({ ...(note === undefined ? {} : { note }), ...visibilityColumns(visibility) })
    .eq("id", nodeId)
    .eq("world_id", gm.world.id);
  // el texto solo se cambia en una nota: una tarjeta no puede volverse nota
  return settle(await (note === undefined ? update : update.not("note", "is", null)).select("id"));
}

export async function removeNodes(worldSlug: string, nodeIds: string[]): Promise<BoardsResult> {
  const parsed = nodeIdsInput.safeParse(nodeIds);
  if (!parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("board_nodes")
      .delete()
      .in("id", parsed.data)
      .eq("world_id", gm.world.id)
      .select("id"),
  );
}

// ---------------------------------------------------------------------------
// Conexiones
// ---------------------------------------------------------------------------
export async function connect(
  worldSlug: string,
  boardId: string,
  input: z.input<typeof connectInput>,
): Promise<BoardsResult> {
  const parsed = connectInput.safeParse(input);
  if (!ok(boardId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { id, from, to, label, color, directed, type, bothWays, visibility } = parsed.data;
  const { data, error } = await supabase
    .from("board_edges")
    .insert({
      ...(id ? { id } : {}),
      world_id: gm.world.id,
      board_id: boardId,
      from_node_id: from,
      to_node_id: to,
      label,
      color,
      directed,
      type,
      both_ways: bothWays,
      ...visibilityColumns(visibility),
    })
    .select("id")
    .single();
  if (error) return fail(error.code);
  return done(data.id);
}

export async function updateEdge(
  worldSlug: string,
  edgeId: string,
  input: z.input<typeof updateEdgeInput>,
): Promise<BoardsResult> {
  const parsed = updateEdgeInput.safeParse(input);
  if (!ok(edgeId) || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { swap, visibility, label, color, directed, type, bothWays } = parsed.data;

  let ends = {};
  if (swap) {
    const edge = await supabase
      .from("board_edges")
      .select("from_node_id, to_node_id")
      .eq("id", edgeId)
      .eq("world_id", gm.world.id)
      .maybeSingle();
    if (edge.error) return fail(edge.error.code);
    if (!edge.data) return notFound();
    ends = { from_node_id: edge.data.to_node_id, to_node_id: edge.data.from_node_id };
  }
  const changes = {
    ...(label === undefined ? {} : { label }),
    ...(color === undefined ? {} : { color }),
    ...(directed === undefined ? {} : { directed }),
    // sin punta no hay «ambas puntas»
    ...(bothWays === undefined && directed !== false
      ? {}
      : { both_ways: directed === false ? false : bothWays }),
    ...(type === undefined ? {} : { type }),
    ...visibilityColumns(visibility),
    ...ends,
  };
  if (Object.keys(changes).length === 0) return invalid();
  return settle(
    await supabase
      .from("board_edges")
      .update(changes)
      .eq("id", edgeId)
      .eq("world_id", gm.world.id)
      .select("id"),
  );
}

export async function removeEdge(worldSlug: string, edgeId: string): Promise<BoardsResult> {
  if (!ok(edgeId)) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("board_edges")
      .delete()
      .eq("id", edgeId)
      .eq("world_id", gm.world.id)
      .select("id"),
  );
}
