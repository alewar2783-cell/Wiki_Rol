"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { es } from "@/i18n/es";
import { assetIcon, galleryIcon, parsePageIcon } from "@/lib/theme/page-icon";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";
import { NEW_PAGE_COOKIE } from "@/lib/page-mode";
import { pageHref } from "@/lib/page-path";

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

const VISIBILITIES = ["gm", "all", "custom"] as const;
type EditableVisibility = (typeof VISIBILITIES)[number];

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Posición para quedar al final de los hermanos (orden por "índice fraccionario"). */
async function endPosition(supabase: Supabase, worldId: string, parentId: string | null) {
  let query = supabase
    .from("pages")
    .select("position")
    .eq("world_id", worldId)
    .order("position", { ascending: false })
    .limit(1);
  query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
  const { data } = await query;
  return generateKeyBetween(data?.[0]?.position ?? null, null);
}

function pageError(code: string | undefined): string {
  switch (code) {
    case "42501":
      return es.worlds.errors.onlyGm;
    case "23514":
      return es.pages.errors.invalid;
    default:
      return es.worlds.errors.generic;
  }
}

/**
 * El GM crea una página o carpeta, en blanco o desde una plantilla (TPL-03). Nace oculta (R-06).
 * Lleva a la página nueva.
 */
export async function createPage(_previous: FormState, formData: FormData): Promise<FormState> {
  const worldId = text(formData, "worldId");
  const worldSlug = text(formData, "worldSlug");
  const title = text(formData, "title");
  const kind = text(formData, "kind") === "folder" ? "folder" : "page";
  const parentId = text(formData, "parentId") || null;
  const templateId = text(formData, "templateId") || null;
  if (!title) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  let id = crypto.randomUUID();
  const position = await endPosition(supabase, worldId, parentId);
  if (templateId) {
    const { data, error } = await supabase.rpc("create_page_from_template", {
      p_template_id: templateId,
      p_title: title,
      ...(parentId ? { p_parent_id: parentId } : {}),
      p_position: position,
    });
    if (error || !data) return { error: pageError(error?.code) };
    id = data;
  } else {
    const { error } = await supabase
      .from("pages")
      .insert({ id, world_id: worldId, title, kind, parent_id: parentId, position });
    if (error) return { error: pageError(error.code) };
  }

  // La página nueva se abre en edición (con plantilla no nace vacía)
  (await cookies()).set(NEW_PAGE_COOKIE, id, { maxAge: 60, path: "/", sameSite: "lax" });
  // El árbol vive en el layout del mundo: sin esto, la redirección reutiliza el árbol viejo
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(pageHref(worldSlug, id));
}

/** ¿Ya hay una página con este título, entre las que ve quien pregunta? Solo para avisar: repetirlo se puede. */
export async function isPageTitleTaken(worldId: string, title: string): Promise<boolean> {
  if (!z.uuid().safeParse(worldId).success || !z.string().max(200).safeParse(title).success) {
    return false;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("page_title_taken", { p_world_id: worldId, p_title: title });
  return data ?? false;
}

/**
 * Ámbito de una página (HIER-10): "world" (común a todo), "campaign:<id>" (lore de una campaña)
 * o "playthrough:<id>" (de una partida). No cambia quién la ve, sino lo que sabe cada personaje.
 */
export async function setPageScope(pageId: string, scope: string): Promise<FormState> {
  const [kind, scopeId] = scope.split(":");
  const change =
    kind === "campaign" && scopeId
      ? { campaign_id: scopeId, playthrough_id: null }
      : kind === "playthrough" && scopeId
        ? { campaign_id: null, playthrough_id: scopeId }
        : { campaign_id: null, playthrough_id: null };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("pages").update(change).eq("id", pageId);
  if (error) return { error: pageError(error.code === "23503" ? "23514" : error.code) };
  refresh();
  return { error: null };
}

/** El GM cambia el título de una página. */
export async function renamePage(_previous: FormState, formData: FormData): Promise<FormState> {
  const title = text(formData, "title");
  if (!title) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("pages")
    .update({ title })
    .eq("id", text(formData, "pageId"));
  if (error) return { error: pageError(error.code) };

  refresh();
  return { error: null };
}

/**
 * El GM decide quién ve una página (PERMISSIONS §3): oculta, para todos, o revelada
 * a campañas / partidas / personajes / personajes en una partida.
 */
export async function setPageVisibility(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = text(formData, "visibility");
  const visibility: EditableVisibility = (VISIBILITIES as readonly string[]).includes(raw)
    ? (raw as EditableVisibility)
    : "gm";
  const audiences = formData
    .getAll("audience")
    .filter((value): value is string => typeof value === "string" && value !== "");
  if (visibility === "custom" && audiences.length === 0) {
    return { error: es.pages.errors.noAudience };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("pages")
    .update({ visibility, visible_to: visibility === "custom" ? audiences : [] })
    .eq("id", text(formData, "pageId"));
  if (error) return { error: pageError(error.code) };

  refresh();
  return { error: null };
}

const iconInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  icon: z.string().max(80).nullable(),
});

/**
 * El GM pone o quita el ícono de una página (F7): uno de la galería, un emoji de hasta 16 letras o `asset:<uuid>` de una
 * imagen DE ESE MUNDO (si no, un GM podría apuntar a la imagen de otro mundo). Nulo o vacío lo quita.
 */
export async function setPageIcon(
  raw: z.input<typeof iconInput>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const fail = (error: string) => ({ ok: false as const, error });
  const parsed = iconInput.safeParse(raw);
  if (!parsed.success) return fail(es.theme.pageIcon.errors.invalid);
  const { worldSlug, pageId } = parsed.data;

  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return fail(es.theme.pageIcon.errors.onlyGm);
  if (await getViewAs(world)) return fail(es.dice.errors.viewAs);

  const icon = parsePageIcon(parsed.data.icon);
  const wantsNone = (parsed.data.icon ?? "").trim() === "";
  if (icon.kind === "none" && !wantsNone) return fail(es.theme.pageIcon.errors.invalid);

  const supabase = await createSupabaseServerClient();
  if (icon.kind === "image") {
    const { data } = await supabase
      .from("assets")
      .select("id")
      .eq("id", icon.assetId)
      .eq("world_id", world.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!data) return fail(es.theme.pageIcon.errors.invalid);
  }
  const value =
    icon.kind === "gallery"
      ? galleryIcon(icon.key)
      : icon.kind === "emoji"
        ? icon.text
        : icon.kind === "image"
          ? assetIcon(icon.assetId)
          : null;
  const { error } = await supabase
    .from("pages")
    .update({ icon: value })
    .eq("id", pageId)
    .eq("world_id", world.id);
  if (error)
    return fail(
      error.code === "42501" ? es.theme.pageIcon.errors.onlyGm : es.theme.pageIcon.errors.generic,
    );
  refresh();
  return { ok: true };
}

/** El GM manda una página (y lo que tiene dentro) a la papelera (TREE-05). */
export async function trashPage(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("trash_page", { p_page_id: text(formData, "pageId") });
  const worldSlug = text(formData, "worldSlug");
  revalidatePath(`/w/${worldSlug}`, "layout");
  // Borrada desde el árbol mientras se mira otra página: no hace falta irse
  if (text(formData, "stay")) return;
  redirect(`/w/${worldSlug}`);
}

/**
 * Mover una página al soltarla en el árbol (TREE-04). La posición la calcula el árbol
 * con índices fraccionarios: así no hay que renumerar a los hermanos.
 */
export async function movePage(
  pageId: string,
  parentId: string | null,
  position: string,
): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("pages")
    .update({ parent_id: parentId, position })
    .eq("id", pageId);
  if (error)
    return { error: error.code === "23514" ? es.pages.errors.badMove : pageError(error.code) };
  refresh();
  return { error: null };
}

/** "Mover a…" desde la página (sirve también en el móvil): la deja al final del destino. */
export async function movePageTo(_previous: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const parentId = text(formData, "parentId") || null;
  const position = await endPosition(supabase, text(formData, "worldId"), parentId);
  return movePage(text(formData, "pageId"), parentId, position);
}

/** Convertir una carpeta en página o al revés (TREE-02). */
export async function setPageKind(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("pages")
    .update({ kind: text(formData, "kind") === "folder" ? "folder" : "page" })
    .eq("id", text(formData, "pageId"));
  refresh();
}

/** Sacar algo de la papelera (vuelve con lo que tenía dentro). */
export async function restorePage(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("restore_page", { p_page_id: text(formData, "pageId") });
  revalidatePath(`/w/${text(formData, "worldSlug")}`, "layout");
}

/** Borrar para siempre una entrada de la papelera. */
export async function purgePage(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("purge_page", { p_page_id: text(formData, "pageId") });
  refresh();
}

/** Vaciar la papelera del mundo. */
export async function emptyTrash(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("empty_trash", { p_world_id: text(formData, "worldId") });
  refresh();
}
