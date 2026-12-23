import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
// Una dirección linda abierta en un panel lateral: la app compilada solo encuentra ahí los componentes de cliente que ya
// conoce la pantalla principal, y este no lo usa casi ninguna.
import "@/components/addresses/open-address";
import { MentionPreview } from "@/components/links/mention-preview";
import { OfflineAccount } from "@/components/offline/offline-account";
import { WorldShell } from "@/components/shell/world-shell";
import { AllPlaythroughsToggle } from "@/components/worlds/all-playthroughs-toggle";
import { ViewAsBanner } from "@/components/worlds/view-as-banner";
import { ViewAsSwitcher } from "@/components/worlds/view-as-switcher";
import { WorldSelector } from "@/components/worlds/world-selector";
import { es } from "@/i18n/es";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getLooseExtras } from "@/server/queries/loose";
import { getWorldTree } from "@/server/queries/pages";
import { getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { getTemplates } from "@/server/queries/templates";
import { getCurrentProfile } from "@/server/queries/profile";
import { getViewAs } from "@/server/queries/view-as";
import { getWorkspaceCards, splitDiaries } from "@/server/queries/workspace";
import { getWorldContext, listMyWorlds } from "@/server/queries/worlds";
import { buildThemeCss } from "@/lib/theme/css";
import { getResolvedTheme, getThemeCampaignId, getThemePrefs } from "@/server/queries/theme";
import { THEME_PRESETS, presetToTheme } from "@/lib/theme/presets";
import { UUID } from "@/lib/theme/schema";

// Marco común de todo lo que hay dentro de un mundo (WorldShell). Las páginas hijas solo dibujan su contenido, y la misma
// página puede estar en el panel principal (children) o en uno lateral (server/actions/panels.tsx).
export default function WorldLayout(props: LayoutProps<"/w/[worldSlug]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted p-8">{es.panel.loading}</p>}>
      <WorldFrame params={props.params}>{props.children}</WorldFrame>
    </Suspense>
  );
}

async function WorldFrame({
  params,
  children,
}: {
  params: Promise<{ worldSlug: string }>;
  children: ReactNode;
}) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  // No existe o no eres miembro: misma respuesta (PERMISSIONS F-20)
  if (!world) notFound();

  const isGm = world.myRole === "gm";
  // "Ver como…" (ROLE-08): el GM ve el árbol como ese personaje y sin herramientas de edición
  const viewAs = await getViewAs(world);
  const editing = isGm && !viewAs;
  // Los dados (F5.3): con qué partida y como quién se tira, o por qué no se puede ahora
  const active = world.myParticipations.find((part) => part.id === world.activeParticipationId);
  const dice = viewAs
    ? { playthroughId: null, rollingAs: null, blockedReason: es.dice.errors.viewAs }
    : isGm
      ? {
          playthroughId: world.currentPlaythrough?.id ?? null,
          rollingAs: world.currentPlaythrough
            ? es.dice.rollingAsGm(world.currentPlaythrough.name)
            : null,
          blockedReason: world.currentPlaythrough ? null : es.dice.errors.noCurrent,
        }
      : {
          playthroughId: active?.playthroughId ?? null,
          rollingAs: active ? es.dice.rollingAs(active.label) : null,
          blockedReason: active ? null : es.dice.errors.noActive,
        };
  // Filtro de vista por partida (solo GM): el árbol, las tarjetas y los recientes salen ya recortados
  const scope = await getPlaythroughScope(world, viewAs);
  const [fullTree, templates, themePrefs, combat, worlds, profile] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    editing ? getTemplates(world.id) : Promise.resolve([]),
    getThemePrefs(),
    // Con qué sistema se pelea: de eso dependen «Combate» (todos) y el Simulador (solo el GM)
    // Si la lectura falla solo se esconde el enlace: no se rompe ninguna página del mundo
    getWorldCombatSettings(world.id).catch(() => null),
    listMyWorlds(),
    getCurrentProfile(),
  ]);
  // Los diarios no van en la Wiki: se separan del árbol y se listan en Personajes
  const tree = await scopeTree(world.id, fullTree, scope);
  const { tree: wikiTree, diaries, apart } = await splitDiaries(world.id, tree);
  const looseExtras = getLooseExtras(world, wikiTree, viewAs?.id);
  const { cards, sections } = await getWorkspaceCards({
    world,
    viewAs,
    scope,
    tree: wikiTree,
    diaries,
    apart,
    hasSimulator: editing && !!combat && combat.system !== "none",
    hasCombat: combat?.system === "rolleandou",
  });
  // El tema (F7): el del mundo con lo que cambia la campaña del contexto. Si la persona prefiere el aspecto estándar,
  // no se escribe ninguno. El CSS sale solo de buildThemeCss, que verifica cada valor: nada del tema entra como texto libre.
  const resolvedTheme = await getResolvedTheme(world.id, await getThemeCampaignId(world, viewAs));
  // Quien apaga «Usar el tema de cada mundo» ve todo con su tema (un estilo listo, sin imagen) o con el estándar
  const personal = THEME_PRESETS.find((preset) => preset.id === themePrefs.personalTheme);
  const themeCss = themePrefs.useWorldThemes
    ? buildThemeCss(resolvedTheme, world.slug)
    : personal
      ? buildThemeCss(presetToTheme(personal), world.slug)
      : null;

  // La imagen del mundo en la barra: la misma que va de fondo
  const imageId = resolvedTheme.background.assetId;
  const imageUrl = imageId && UUID.test(imageId) ? `/w/${world.slug}/imagen/${imageId}` : null;

  return (
    <>
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      <WorldShell
        world={{ slug: world.slug, name: world.name, isGm, userId: world.myUserId }}
        // Un valor nuevo por dibujo del marco: así los paneles laterales se renuevan junto con el principal
        stamp={crypto.randomUUID()}
        cards={cards}
        sections={sections}
        list={{
          tree: wikiTree,
          loose: await looseExtras,
          create: editing ? { worldId: world.id, templates } : null,
        }}
        bar={{
          context: isGm
            ? (world.currentPlaythrough?.name ?? es.panels.noPlaythrough)
            : (active?.label ?? es.panels.noPlaythrough),
          imageUrl,
          worlds: worlds.map(({ slug, name }) => ({ slug, name })),
          admin: editing,
          viewAs: isGm ? (
            <ViewAsSwitcher
              worldId={world.id}
              options={world.viewAsOptions}
              currentId={viewAs?.id ?? null}
            />
          ) : null,
          viewAsActive: !!viewAs,
          profile: {
            name: profile?.displayName ?? "",
            avatarUrl: profile?.avatarUrl ?? null,
            email: profile?.email ?? null,
            useWorldThemes: themePrefs.useWorldThemes,
            personalTheme: themePrefs.personalTheme,
          },
          switchers: (
            <>
              <WorldSelector
                data={{
                  worldId: world.id,
                  isGm,
                  worlds: worlds.map(({ slug, name }) => ({ slug, name })),
                  currentSlug: world.slug,
                  playthroughs: world.selectorPlaythroughs.map((one) => ({
                    ...one,
                    participations: world.myParticipations
                      .filter((part) => part.playthroughId === one.id)
                      .map((part) => ({ id: part.id, label: part.characterName ?? part.label })),
                  })),
                  currentPlaythroughId: isGm
                    ? (world.currentPlaythrough?.id ?? null)
                    : (active?.playthroughId ?? null),
                  activeParticipationId: world.activeParticipationId,
                }}
              />
              {isGm && world.currentPlaythrough && (
                <AllPlaythroughsToggle worldId={world.id} on={scope === null && !viewAs} />
              )}
            </>
          ),
        }}
        dice={{ ...dice, key: `${dice.playthroughId ?? "none"}:${viewAs?.id ?? ""}` }}
        banner={viewAs && <ViewAsBanner worldId={world.id} label={viewAs.label} />}
      >
        {children}
      </WorldShell>
      <MentionPreview worldSlug={world.slug} />
      <OfflineAccount account={world.myUserId} />
    </>
  );
}
