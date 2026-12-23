import "server-only";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { readOrThrow } from "@/server/read";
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

export type Participant = {
  participationId: string;
  characterId: string | null;
  characterName: string;
  /** Su ficha de partida, si existe y quien mira puede verla. */
  sheetId: string | null;
  /** La página de esa ficha (sus notas). */
  sheetPageId: string | null;
  /** Para el GM: ya tiene ficha (aunque esté en la papelera no cuenta). */
  hasSheet: boolean;
  playerName: string | null;
  /** Para el GM: quién lo juega (null = sin jugador todavía). */
  playerUserId: string | null;
  /** Para el GM: el enlace vigente de este personaje (solo si no tiene jugador). */
  characterInvite: { id: string; code: string; expiresAt: string | null } | null;
  isMine: boolean;
};

export type PlaythroughDetail = {
  id: string;
  name: string;
  status: PlaythroughStatus;
  participants: Participant[];
  /** Solo para el GM: la invitación vigente de la partida (si hay). */
  invite: { id: string; code: string; uses: number } | null;
};

export type MyParticipation = {
  id: string;
  label: string;
  /** Solo el nombre del personaje («Tork»), para el selector de partida. */
  characterName?: string;
  playthroughId?: string;
  /** Su ficha de partida, si tiene. */
  sheetId?: string | null;
  /** La página de esa ficha (sus notas). */
  sheetPageId?: string | null;
  /** Su diario de viaje (F6.1), si ya se abrió. */
  journalPageId?: string | null;
};

export type WorldDetail = WorldSummary & {
  campaigns: {
    id: string;
    name: string;
    description: string | null;
    status: CampaignStatus;
    playthroughs: PlaythroughDetail[];
  }[];
  members: { userId: string; displayName: string; role: MemberRole }[];
  /** Las participaciones del usuario en este mundo ("Lyra · Los Lobos"). */
  myParticipations: MyParticipation[];
  activeParticipationId: string | null;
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
 * Un mundo con sus campañas, partidas, participantes y miembros.
 * Devuelve null si no existe O si el usuario no es miembro: RLS lo oculta y,
 * para no revelar que existe, ambos casos se tratan igual (PERMISSIONS F-20).
 */
async function readWorldBySlug(slug: string): Promise<WorldDetail | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const world = await readOrThrow(
    supabase.from("worlds").select("id, name, slug, description").eq("slug", slug).maybeSingle(),
    "getWorldBySlug.mundo",
  );
  if (!world) return null;

  const [campaignsData, membersData, invitesData] = await Promise.all([
    readOrThrow(
      supabase
        .from("campaigns")
        .select(
          `id, name, description, status,
         playthroughs(id, name, status, created_at,
           participations(id, character_id, sheet_page_id,
             pages!participations_sheet_page_id_fkey(id),
             character_sheets!character_sheets_participation_id_world_id_fkey(id),
             characters(name, player_user_id, profiles(display_name))))`,
        )
        .eq("world_id", world.id)
        .order("position")
        .order("created_at")
        .order("created_at", { referencedTable: "playthroughs" }),
      "getWorldBySlug.campañas",
    ),
    readOrThrow(
      supabase
        .from("world_members")
        .select("user_id, role, active_participation_id, profiles(display_name)")
        .eq("world_id", world.id)
        .order("joined_at"),
      "getWorldBySlug.miembros",
    ),
    // RLS: solo el GM ve invitaciones; para un jugador esto devuelve una lista vacía
    readOrThrow(
      supabase
        .from("playthrough_invites")
        .select("id, playthrough_id, character_id, code, uses, created_at, expires_at")
        .eq("world_id", world.id)
        .is("revoked_at", null)
        .order("created_at", { ascending: false }),
      "getWorldBySlug.invitaciones",
    ),
  ]);

  const members = (membersData ?? []).map((member) => ({
    userId: member.user_id,
    displayName: member.profiles?.display_name ?? "—",
    role: member.role,
  }));
  const me = (membersData ?? []).find((member) => member.user_id === user.id);
  if (!me) return null;

  const inviteByPlaythrough = new Map<string, { id: string; code: string; uses: number }>();
  const inviteByCharacter = new Map<
    string,
    { id: string; code: string; expiresAt: string | null }
  >();
  const now = Date.now();
  for (const invite of invitesData ?? []) {
    if (invite.character_id) {
      // Un enlace de personaje: sirve una vez y vence; los vencidos o usados no se muestran
      const live =
        invite.uses === 0 && (!invite.expires_at || new Date(invite.expires_at).getTime() > now);
      if (live && !inviteByCharacter.has(invite.character_id)) {
        inviteByCharacter.set(invite.character_id, {
          id: invite.id,
          code: invite.code,
          expiresAt: invite.expires_at,
        });
      }
      continue;
    }
    if (!inviteByPlaythrough.has(invite.playthrough_id)) {
      inviteByPlaythrough.set(invite.playthrough_id, {
        id: invite.id,
        code: invite.code,
        uses: invite.uses,
      });
    }
  }

  const myParticipations: MyParticipation[] = [];
  const campaigns = (campaignsData ?? []).map((campaign) => ({
    id: campaign.id,
    name: campaign.name,
    description: campaign.description,
    status: campaign.status,
    playthroughs: campaign.playthroughs.map((playthrough) => {
      const participants = playthrough.participations.map((participation) => {
        const isMine = participation.characters?.player_user_id === user.id;
        const characterName = participation.characters?.name ?? "—";
        if (isMine) {
          myParticipations.push({
            id: participation.id,
            label: `${characterName} · ${playthrough.name}`,
          });
        }
        return {
          participationId: participation.id,
          characterId: participation.character_id,
          characterName,
          // RLS: la ficha y su página solo llegan si quien mira puede verlas
          sheetId: participation.character_sheets[0]?.id ?? null,
          sheetPageId: participation.pages?.id ?? null,
          hasSheet: participation.character_sheets.length > 0,
          playerName: participation.characters?.profiles?.display_name ?? null,
          playerUserId: participation.characters?.player_user_id ?? null,
          characterInvite: inviteByCharacter.get(participation.character_id) ?? null,
          isMine,
        };
      });
      return {
        id: playthrough.id,
        name: playthrough.name,
        status: playthrough.status,
        participants,
        invite: inviteByPlaythrough.get(playthrough.id) ?? null,
      };
    }),
  }));

  return {
    ...world,
    myRole: me.role,
    members,
    campaigns,
    myParticipations,
    activeParticipationId: me.active_participation_id,
  };
}

export type InvitePreview = {
  worldName: string;
  worldSlug: string;
  campaignName: string;
  playthroughName: string;
  isGm: boolean;
  alreadyInPlaythrough: boolean;
  myCharacters: { id: string; name: string }[];
  /** Si el enlace es de un personaje en particular: cuál (para reclamarlo). */
  characterName: string | null;
};

/** A qué invita un código (o null si no es válido). Funciona aunque aún no seas miembro. */
export async function getInvitePreview(code: string): Promise<InvitePreview | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_invite_preview", { p_code: code });
  const row = data?.[0];
  if (!row) return null;
  return {
    worldName: row.world_name,
    worldSlug: row.world_slug,
    campaignName: row.campaign_name,
    playthroughName: row.playthrough_name,
    isGm: row.is_gm,
    alreadyInPlaythrough: row.already_in_playthrough,
    characterName: row.character_name,
    myCharacters: Array.isArray(row.my_characters)
      ? (row.my_characters as { id: string; name: string }[])
      : [],
  };
}

export type WorldContext = {
  id: string;
  name: string;
  slug: string;
  myRole: MemberRole;
  /** Quien mira. */
  myUserId: string;
  myParticipations: MyParticipation[];
  activeParticipationId: string | null;
  /** Partida en curso del GM (HIER-09); null para jugadores o si no eligió ninguna. */
  currentPlaythrough: { id: string; name: string; campaignId?: string } | null;
  /** Todas las partidas del mundo, para el selector del GM ("Campaña · Partida"). */
  playthroughOptions: { id: string; label: string }[];
  /**
   * Las partidas del selector de la barra (Campaña y Partida): todas para el GM; para el jugador, solo aquellas en las que
   * tiene un personaje (RLS ya le esconde el resto).
   */
  selectorPlaythroughs: { id: string; name: string; campaignId: string; campaignName: string }[];
  /** Personajes en partidas, para "Ver como…" del GM ("Lyra · Los Lobos (Ana)"). */
  viewAsOptions: { id: string; label: string }[];
};

/**
 * Lo mínimo para el marco de un mundo (barra superior, árbol lateral):
 * nombre, rol y participaciones del usuario. Null si no existe o no es miembro (F-20).
 */
async function readWorldContext(slug: string): Promise<WorldContext | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const world = await readOrThrow(
    supabase.from("worlds").select("id, name, slug").eq("slug", slug).maybeSingle(),
    "getWorldContext.mundo",
  );
  if (!world) return null;

  const [member, myParticipationRows, playthroughRows, allParticipationRows] = await Promise.all([
    readOrThrow(
      supabase
        .from("world_members")
        .select("role, active_participation_id, current_playthrough_id")
        .eq("world_id", world.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      "getWorldContext.miembro",
    ),
    readOrThrow(
      supabase
        .from("participations")
        .select(
          "id, playthrough_id, pages!participations_sheet_page_id_fkey(id), character_sheets!character_sheets_participation_id_world_id_fkey(id), journal:pages!participations_journal_page_id_fkey(id), characters!inner(name, player_user_id), playthroughs(name)",
        )
        .eq("world_id", world.id)
        .eq("characters.player_user_id", user.id),
      "getWorldContext.mis-participaciones",
    ),
    readOrThrow(
      supabase
        .from("playthroughs")
        .select("id, name, campaign_id, campaigns(name, position)")
        .eq("world_id", world.id)
        .order("name"),
      "getWorldContext.partidas",
    ),
    readOrThrow(
      supabase
        .from("participations")
        .select("id, characters(name, profiles(display_name)), playthroughs(name)")
        .eq("world_id", world.id),
      "getWorldContext.participaciones",
    ),
  ]);
  if (!member) return null;

  const isGm = member.role === "gm";
  const playthroughs = playthroughRows ?? [];
  const current = isGm
    ? playthroughs.find((row) => row.id === member.current_playthrough_id)
    : undefined;

  return {
    ...world,
    myRole: member.role,
    myUserId: user.id,
    activeParticipationId: member.active_participation_id,
    myParticipations: (myParticipationRows ?? [])
      .map((row) => ({
        id: row.id,
        label: `${row.characters.name} · ${row.playthroughs?.name ?? "—"}`,
        characterName: row.characters.name,
        playthroughId: row.playthrough_id,
        sheetId: row.character_sheets[0]?.id ?? null,
        sheetPageId: row.pages?.id ?? null,
        journalPageId: row.journal?.id ?? null,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es")),
    currentPlaythrough: current
      ? { id: current.id, name: current.name, campaignId: current.campaign_id }
      : null,
    viewAsOptions: isGm
      ? (allParticipationRows ?? [])
          .map((row) => {
            const player = row.characters?.profiles?.display_name;
            const label = `${row.characters?.name ?? "—"} · ${row.playthroughs?.name ?? "—"}`;
            return { id: row.id, label: player ? `${label} (${player})` : label };
          })
          .sort((a, b) => a.label.localeCompare(b.label, "es"))
      : [],
    playthroughOptions: isGm
      ? playthroughs
          .map((row) => ({ id: row.id, label: `${row.campaigns?.name ?? "—"} · ${row.name}` }))
          .sort((a, b) => a.label.localeCompare(b.label, "es"))
      : [],
    selectorPlaythroughs: playthroughs
      .filter(
        (row) => isGm || (myParticipationRows ?? []).some((part) => part.playthrough_id === row.id),
      )
      .sort(
        (a, b) =>
          // position es un índice fraccionario: se compara como texto, no según el idioma
          compareText(a.campaigns?.position ?? "", b.campaigns?.position ?? "") ||
          a.name.localeCompare(b.name, "es"),
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        campaignId: row.campaign_id,
        campaignName: row.campaigns?.name ?? "—",
      })),
  };
}

export type CharacterSummary = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["character_status"];
  playerName: string | null;
  /** Las partidas donde juega: dos personajes con el mismo nombre se distinguen por su mesa. */
  playthroughNames: string[];
};

/** Los personajes del mundo, para los ajustes del GM. */
export async function listWorldCharacters(worldId: string): Promise<CharacterSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("characters")
    .select("id, name, status, profiles(display_name), participations(playthroughs(name))")
    .eq("world_id", worldId)
    .order("name");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    playerName: row.profiles?.display_name ?? null,
    playthroughNames: (row.participations ?? [])
      .map((one) => one.playthroughs?.name)
      .filter((name): name is string => Boolean(name)),
  }));
}

/** ¿Se avisa a los jugadores cuando el GM les revela algo? (F6.6, S-04) */
export async function getNotifyReveals(worldId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("worlds")
    .select("notify_reveals")
    .eq("id", worldId)
    .maybeSingle();
  return data?.notify_reveals ?? true;
}

function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Una sola lectura por pedido, aunque la necesiten el marco y la pantalla. */
export const getWorldBySlug = cache(readWorldBySlug);

/** Una sola lectura por pedido, aunque la necesiten el marco y la pantalla. */
export const getWorldContext = cache(readWorldContext);
