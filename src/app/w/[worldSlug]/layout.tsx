import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { TrashIcon } from "@/components/icons/trash";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DicePanel } from "@/components/dice/dice-panel";
import { MentionPreview } from "@/components/links/mention-preview";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { PageTree } from "@/components/pages/page-tree";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppShell } from "@/components/shell/app-shell";
import { CurrentPlaythroughSwitcher } from "@/components/worlds/current-playthrough-switcher";
import { ParticipationSwitcher } from "@/components/worlds/participation-switcher";
import { ViewAsBanner } from "@/components/worlds/view-as-banner";
import { ViewAsSwitcher } from "@/components/worlds/view-as-switcher";
import { es } from "@/i18n/es";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { listPlayerDungeons } from "@/server/queries/dungeon-player";
import { getWorldTree } from "@/server/queries/pages";
import { getTemplates } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { pageHref } from "@/lib/page-path";
import { buildThemeCss } from "@/lib/theme/css";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import { getResolvedTheme, getThemeCampaignId, getUseWorldThemes } from "@/server/queries/theme";

// Marco común de todo lo que hay dentro de un mundo: barra superior con la participación
// activa y panel lateral con el árbol de páginas. Las páginas hijas solo dibujan su contenido.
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
  const [tree, templates, useThemes, combat, hasPlayerDungeons] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    editing ? getTemplates(world.id) : Promise.resolve([]),
    getUseWorldThemes(),
    // El simulador solo aparece para el GM y con un sistema de combate elegido
    // Si la lectura falla solo se esconde el enlace: no se rompe ninguna página del mundo
    editing ? getWorldCombatSettings(world.id).catch(() => null) : Promise.resolve(null),
    // Mazmorras (etapa 3): quien no edita (jugador o «Ver como…») ve la entrada solo si ya hay algo visible para su
    // partida. Si la lectura falla solo se esconde el enlace
    editing
      ? Promise.resolve(false)
      : listPlayerDungeons(world).then(
          (result) => result.status === "ok" && result.data.length > 0,
          () => false,
        ),
  ]);
  // El tema (F7): el del mundo con lo que cambia la campaña del contexto. Si la persona prefiere el aspecto estándar,
  // no se escribe ninguno. El CSS sale solo de buildThemeCss, que verifica cada valor: nada del tema entra como texto libre.
  const resolvedTheme = await getResolvedTheme(world.id, await getThemeCampaignId(world, viewAs));
  // Si el mundo no cambió nada respecto de la fábrica, el interruptor «Aspecto» no tendría efecto: no se muestra.
  const worldHasTheme = JSON.stringify(resolvedTheme) !== JSON.stringify(FACTORY_THEME);
  const themeCss = useThemes ? buildThemeCss(resolvedTheme, world.slug) : null;

  return (
    <>
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      <AppShell
        worldName={world.name}
        worldHref={`/w/${world.slug}`}
        worldSlug={world.slug}
        settingsHref={isGm ? `/w/${world.slug}/ajustes` : undefined}
        sheetsHref={isGm ? `/w/${world.slug}/fichas` : undefined}
        calendarHref={`/w/${world.slug}/calendario`}
        timelineHref={`/w/${world.slug}/linea`}
        questsHref={`/w/${world.slug}/misiones`}
        catalogHref={`/w/${world.slug}/catalogo`}
        mapsHref={`/w/${world.slug}/mapas`}
        dungeonsHref={editing || hasPlayerDungeons ? `/w/${world.slug}/mazmorras` : undefined}
        simulatorHref={
          combat && combat.system !== "none" ? `/w/${world.slug}/simulador` : undefined
        }
        graphHref={`/w/${world.slug}/grafo`}
        sheetHref={active?.sheetId ? `/w/${world.slug}/fichas/${active.sheetId}` : undefined}
        journalHref={
          isGm
            ? undefined
            : active?.journalPageId
              ? pageHref(world.slug, active.journalPageId)
              : `/w/${world.slug}/diario`
        }
        requestsHref={`/w/${world.slug}/solicitudes`}
        topbarExtra={
          <>
            {isGm ? (
              <>
                <ViewAsSwitcher
                  worldId={world.id}
                  options={world.viewAsOptions}
                  currentId={viewAs?.id ?? null}
                />
                <CurrentPlaythroughSwitcher
                  worldId={world.id}
                  options={world.playthroughOptions}
                  currentId={world.currentPlaythrough?.id ?? null}
                />
              </>
            ) : (
              <ParticipationSwitcher
                participations={world.myParticipations}
                activeId={world.activeParticipationId}
              />
            )}
            {worldHasTheme && <ThemeToggle enabled={useThemes} />}
          </>
        }
        sidebarContent={
          <nav aria-label={es.pages.treeTitle} className="flex flex-col gap-1">
            <p className="text-wiki-muted px-2 text-xs tracking-wide uppercase">
              {es.pages.treeTitle}
            </p>
            <PageTree nodes={tree} worldSlug={world.slug} isGm={editing} />
            {editing && (
              <>
                <CreatePageForm
                  worldId={world.id}
                  worldSlug={world.slug}
                  label={es.pages.newPage}
                  templates={templates}
                />
                <p className="text-wiki-muted px-2 text-[11px]">{es.pages.dragHint}</p>
                <Link
                  href={`/w/${world.slug}/papelera`}
                  className="text-wiki-muted hover:text-wiki-text flex items-center gap-1 px-2 py-1 text-xs"
                >
                  <TrashIcon size={12} /> {es.pages.trashTitle}
                </Link>
                {/* Panel de auditoría (F5.6, AUDIT-03) */}
                <Link
                  href={`/w/${world.slug}/auditoria`}
                  className="text-wiki-muted hover:text-wiki-text flex items-center gap-1 px-2 py-1 text-xs"
                >
                  <ClockCounterClockwiseIcon size={12} /> {es.audit.title}
                </Link>
              </>
            )}
          </nav>
        }
      >
        {viewAs && <ViewAsBanner worldId={world.id} label={viewAs.label} />}
        {children}
        <MentionPreview worldSlug={world.slug} />
        {/* Al cambiar de partida (o de personaje) el panel empieza de cero con su registro */}
        <DicePanel
          key={`${dice.playthroughId ?? "none"}:${viewAs?.id ?? ""}`}
          worldSlug={world.slug}
          isGm={isGm}
          {...dice}
        />
      </AppShell>
    </>
  );
}
