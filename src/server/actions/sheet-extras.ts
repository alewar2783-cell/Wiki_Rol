"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { sheetExtras } from "@/i18n/sheet-extras";
import { MAX_NOTE_TEXT, MAX_NOTE_TITLE } from "@/lib/sheets/gm-notes";
import type { ResourceChange } from "@/lib/sheets/resource-history";
import { MAX_TODO_GROUP, MAX_TODO_TEXT } from "@/lib/sheets/todos";
import { getResourceHistory } from "@/server/queries/sheet-extras";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Pendientes, historial de vida y maná y notas secretas del GM (A10). La base vuelve a comprobar todo.

export type ExtrasOutcome = { ok: true } | { ok: false; error: string };

const slug = z.string().min(1).max(100);
const sheetInput = z.object({ worldSlug: slug, sheetId: z.uuid() });
const fail = (error: string) => ({ ok: false as const, error });

/** El cliente de quien puede escribir; nulo en «Ver como…» o sin mundo. */
async function writer(worldSlug: string, onlyGm = false) {
  const world = await getWorldContext(worldSlug);
  if (!world || (onlyGm && world.myRole !== "gm") || (await getViewAs(world))) return null;
  return createSupabaseServerClient();
}

function settle(
  error: { code?: string } | null,
  texts: { failed: string; limit: string },
): ExtrasOutcome {
  if (error) return fail(error.code === "54000" ? texts.limit : texts.failed);
  refresh();
  return { ok: true };
}

// ── Pendientes: el dueño de la ficha y el GM ─────────────────────────────

const todoInput = sheetInput.extend({
  todoId: z.uuid().nullable(),
  group: z.string().trim().max(MAX_TODO_GROUP),
  text: z.string().trim().min(1).max(MAX_TODO_TEXT),
});

export async function saveTodo(raw: z.input<typeof todoInput>): Promise<ExtrasOutcome> {
  const parsed = todoInput.safeParse(raw);
  const supabase = parsed.success ? await writer(parsed.data.worldSlug) : null;
  if (!parsed.success || !supabase) return fail(sheetExtras.todos.failed);
  const { error } = await supabase.rpc("save_sheet_todo", {
    p_sheet_id: parsed.data.sheetId,
    // (los tipos generados no dicen que un parámetro puede ser nulo)
    p_todo_id: parsed.data.todoId as string,
    p_group: parsed.data.group,
    p_text: parsed.data.text,
  });
  return settle(error, sheetExtras.todos);
}

const doneInput = z.object({ worldSlug: slug, todoId: z.uuid(), done: z.boolean() });

export async function setTodoDone(raw: z.input<typeof doneInput>): Promise<ExtrasOutcome> {
  const parsed = doneInput.safeParse(raw);
  const supabase = parsed.success ? await writer(parsed.data.worldSlug) : null;
  if (!parsed.success || !supabase) return fail(sheetExtras.todos.failed);
  const { error } = await supabase.rpc("set_sheet_todo_done", {
    p_todo_id: parsed.data.todoId,
    p_done: parsed.data.done,
  });
  return settle(error, sheetExtras.todos);
}

const deleteTodoInput = z.object({ worldSlug: slug, todoId: z.uuid() });

export async function deleteTodo(raw: z.input<typeof deleteTodoInput>): Promise<ExtrasOutcome> {
  const parsed = deleteTodoInput.safeParse(raw);
  const supabase = parsed.success ? await writer(parsed.data.worldSlug) : null;
  if (!parsed.success || !supabase) return fail(sheetExtras.todos.failed);
  const { error } = await supabase.rpc("delete_sheet_todo", { p_todo_id: parsed.data.todoId });
  return settle(error, sheetExtras.todos);
}

// ── Historial: se pide al abrir la ventana ───────────────────────────────

export async function loadResourceHistory(
  raw: z.input<typeof sheetInput>,
): Promise<{ ok: true; changes: ResourceChange[] } | { ok: false; error: string }> {
  const parsed = sheetInput.safeParse(raw);
  if (!parsed.success) return fail(sheetExtras.history.failed);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return fail(sheetExtras.history.failed);
  const viewAs = await getViewAs(world);
  try {
    return { ok: true, changes: await getResourceHistory(parsed.data.sheetId, viewAs?.id) };
  } catch {
    return fail(sheetExtras.history.failed);
  }
}

// ── Notas secretas: solo el GM ───────────────────────────────────────────

const noteInput = sheetInput.extend({
  noteId: z.uuid().nullable(),
  title: z.string().trim().max(MAX_NOTE_TITLE),
  text: z.string().trim().max(MAX_NOTE_TEXT),
});

export async function saveGmNote(raw: z.input<typeof noteInput>): Promise<ExtrasOutcome> {
  const parsed = noteInput.safeParse(raw);
  const supabase = parsed.success ? await writer(parsed.data.worldSlug, true) : null;
  if (!parsed.success || !supabase) return fail(sheetExtras.gmNotes.failed);
  const { error } = await supabase.rpc("save_sheet_gm_note", {
    p_sheet_id: parsed.data.sheetId,
    p_note_id: parsed.data.noteId as string,
    p_title: parsed.data.title,
    p_text: parsed.data.text,
  });
  return settle(error, sheetExtras.gmNotes);
}

const deleteNoteInput = z.object({ worldSlug: slug, noteId: z.uuid() });

export async function deleteGmNote(raw: z.input<typeof deleteNoteInput>): Promise<ExtrasOutcome> {
  const parsed = deleteNoteInput.safeParse(raw);
  const supabase = parsed.success ? await writer(parsed.data.worldSlug, true) : null;
  if (!parsed.success || !supabase) return fail(sheetExtras.gmNotes.failed);
  const { error } = await supabase.rpc("delete_sheet_gm_note", { p_note_id: parsed.data.noteId });
  return settle(error, sheetExtras.gmNotes);
}
