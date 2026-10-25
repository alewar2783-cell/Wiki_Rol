import "server-only";
import type { Database } from "@/lib/database.types";
import { createSupabaseServerClient } from "@/server/supabase";

type MemberRole = Database["public"]["Enums"]["member_role"];
type CampaignStatus = Database["public"]["Enums"]["campaign_status"];
type PlaythroughStatus = Database["public"]["Enums"]["playthrough_status"];

export type WorldSummary = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  myRole: MemberRole;
};

export type WorldDetail = WorldSummary & {
  campaigns: {
    id: string;
    name: string;
    description: string | null;
    status: CampaignStatus;
    playthroughs: { id: string; name: string; status: PlaythroughStatus; participants: number }[];
  }[];
  members: { userId: string; displayName: string; role: MemberRole }[];
};

/** Los mundos de los que el usuario es miembro (como GM o como jugador). */
export async function listMyWorlds(): Promise<WorldSummary[]> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from("world_members")
    .select("role, worlds(id, name, slug, description)")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false });

  return (data ?? []).flatMap((row) =>
    row.worlds
      ? [
          {
            id: row.worlds.id,
            name: row.worlds.name,
            slug: row.worlds.slug,
            description: row.worlds.description,
            myRole: row.role,
          },
        ]
      : [],
  );
}

/**
 * Un mundo con sus campañas, partidas y miembros.
 * Devuelve null si no existe O si el usuario no es miembro: RLS lo oculta y,
 * para no revelar que existe, ambos casos se tratan igual (PERMISSIONS F-20).
 */
export async function getWorldBySlug(slug: string): Promise<WorldDetail | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: world } = await supabase
    .from("worlds")
    .select("id, name, slug, description")
    .eq("slug", slug)
    .maybeSingle();
  if (!world) return null;

  const [campaignsResult, membersResult] = await Promise.all([
    supabase
      .from("campaigns")
      .select(
        "id, name, description, status, playthroughs(id, name, status, created_at, participations(count))",
      )
      .eq("world_id", world.id)
      .order("position")
      .order("created_at")
      .order("created_at", { referencedTable: "playthroughs" }),
    supabase
      .from("world_members")
      .select("user_id, role, profiles(display_name)")
      .eq("world_id", world.id)
      .order("joined_at"),
  ]);

  const members = (membersResult.data ?? []).map((member) => ({
    userId: member.user_id,
    displayName: member.profiles?.display_name ?? "—",
    role: member.role,
  }));
  const myRole = members.find((member) => member.userId === user.id)?.role;
  if (!myRole) return null;

  return {
    ...world,
    myRole,
    members,
    campaigns: (campaignsResult.data ?? []).map((campaign) => ({
      id: campaign.id,
      name: campaign.name,
      description: campaign.description,
      status: campaign.status,
      playthroughs: campaign.playthroughs.map((playthrough) => ({
        id: playthrough.id,
        name: playthrough.name,
        status: playthrough.status,
        participants: playthrough.participations[0]?.count ?? 0,
      })),
    })),
  };
}
