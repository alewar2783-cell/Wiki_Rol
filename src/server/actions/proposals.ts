"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ProposalResult } from "@/i18n/proposals";
import { createSupabaseServerClient } from "@/server/supabase";

// Decidir lo que propuso una IA (T10c). Son formularios comunes: andan sin JavaScript. Quién puede y qué se aplica lo decide la
// base (approve_proposal, reject_proposal, undo_ai_change y verify_ai_change).

const input = z.object({ slug: z.string().regex(/^[\w-]{1,100}$/), id: z.guid() });
const picks = z.array(z.string().max(60)).max(1000);

const reasons: Record<string, ProposalResult> = {
  proposal_changed: "changed",
  proposal_gone: "gone",
  sheet_import_undo_rejected: "undoRejected",
};

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Hace una cosa con la propuesta y vuelve a la lista con el resultado. */
async function decide(
  formData: FormData,
  done: ProposalResult,
  run: (
    supabase: Supabase,
    id: string,
  ) => PromiseLike<{ error: { message: string; code: string } | null }>,
): Promise<never> {
  const parsed = input.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/panel");
  const { slug, id } = parsed.data;
  const { error } = await run(await createSupabaseServerClient(), id);
  if (error && !reasons[error.message]) console.error("proposals", error.code);
  // La ficha, el diario y la campana muestran otra cosa desde ahora
  revalidatePath(`/w/${slug}`, "layout");
  redirect(`/w/${slug}/propuestas?r=${error ? (reasons[error.message] ?? "failed") : done}`);
}

export async function approveProposal(formData: FormData): Promise<void> {
  const chosen = picks.safeParse(formData.getAll("pick"));
  const parsed = input.safeParse(Object.fromEntries(formData));
  if (parsed.success && (!chosen.success || chosen.data.length === 0)) {
    redirect(`/w/${parsed.data.slug}/propuestas?r=nothing`);
  }
  await decide(formData, "approved", (supabase, id) =>
    supabase.rpc("approve_proposal", { p_id: id, p_picks: chosen.data ?? [] }),
  );
}

export async function rejectProposal(formData: FormData): Promise<void> {
  await decide(formData, "rejected", (supabase, id) =>
    supabase.rpc("reject_proposal", { p_id: id }),
  );
}

export async function undoAiChange(formData: FormData): Promise<void> {
  await decide(formData, "undone", (supabase, id) => supabase.rpc("undo_ai_change", { p_id: id }));
}

export async function verifyAiChange(formData: FormData): Promise<void> {
  await decide(formData, "verified", (supabase, id) =>
    supabase.rpc("verify_ai_change", { p_id: id }),
  );
}

/** «Ya lo revisé» en una página que escribió la IA: saca la marca y se queda en la página. No le muestra nada a nadie. */
export async function reviewAiPage(formData: FormData): Promise<void> {
  const parsed = input.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("review_ai_page", { p_page_id: parsed.data.id });
  if (error) console.error("reviewAiPage", error.code);
  revalidatePath(`/w/${parsed.data.slug}`, "layout");
}
