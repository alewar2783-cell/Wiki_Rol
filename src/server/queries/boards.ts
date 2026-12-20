import "server-only";
import {
  boardListSchema,
  boardViewSchema,
  idInput,
  type BoardSummary,
  type BoardView,
} from "@/lib/boards/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Tableros. La visibilidad la calcula la base (list_boards y get_board); las tablas son solo del GM.
// `viewAs`: «Ver como…» del GM (la base lo ignora si lo manda un jugador). Sin caché.

const asParticipation = (viewAs?: string | null) => (viewAs ? { p_as_participation: viewAs } : {});

export async function listBoards(worldId: string, viewAs?: string | null): Promise<BoardSummary[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("list_boards", { p_world_id: worldId, ...asParticipation(viewAs) }),
    "listBoards",
  );
  const parsed = boardListSchema.safeParse(data);
  return parsed.success ? parsed.data : [];
}

/** `null`: no existe, no se ve o es de otro mundo (indistinguibles). */
export async function getBoard(
  worldId: string,
  boardId: string,
  viewAs?: string | null,
): Promise<BoardView | null> {
  if (!idInput.safeParse(boardId).success) return null;
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_board", {
      p_world_id: worldId,
      p_board_id: boardId,
      ...asParticipation(viewAs),
    }),
    "getBoard",
  );
  const parsed = boardViewSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export type TrashedBoard = { id: string; name: string; deletedAt: string };

/** La papelera es del GM: la RLS no le da filas a nadie más; con «Ver como…» no hay papelera. */
export async function listTrashedBoards(
  worldId: string,
  viewAs?: string | null,
): Promise<TrashedBoard[]> {
  if (viewAs) return [];
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase
      .from("boards")
      .select("id, name, deleted_at")
      .eq("world_id", worldId)
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false }),
    "listTrashedBoards",
  );
  return (data ?? []).map((b) => ({ id: b.id, name: b.name, deletedAt: b.deleted_at ?? "" }));
}
