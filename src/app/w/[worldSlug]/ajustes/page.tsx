import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { LightningIcon } from "@/components/icons/lightning";
import { MagicWandIcon } from "@/components/icons/magic-wand";
import { BarCatalogSetting } from "@/components/settings/bar-catalog-setting";
import { getBarCatalog, getBarSuggestions } from "@/server/queries/bar-catalog";
import { SwordIcon } from "@/components/icons/sword";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { CharacterForm } from "@/components/settings/character-form";
import { AbilityPolicySetting } from "@/components/settings/ability-policy-setting";
import { CombatSettings } from "@/components/settings/combat-settings";
import { AuditPeek } from "@/components/settings/audit-peek";
import { CurrentPlaythrough } from "@/components/settings/current-playthrough";
import { EditRow } from "@/components/settings/fold";
import { InviteRow } from "@/components/settings/invite-row";
import {
  Chip,
  Initial,
  linedItem,
  linedList,
  Row,
  RowText,
  SubSection,
} from "@/components/settings/parts";
import { TrashPeek } from "@/components/settings/trash-peek";
import { ExportWorldSection } from "@/components/settings/export-world-section";
import { NotifyRevealsToggle } from "@/components/settings/notify-reveals-toggle";
import { StatusSelect } from "@/components/settings/status-select";
import { TrashByName } from "@/components/settings/trash-by-name";
import { WorldSettingsForm } from "@/components/settings/world-settings-form";
import { ExpansionsManager } from "@/components/expansions/expansions-manager";
import { TemplatesList } from "@/components/templates/templates-list";
import { WorldRecipe } from "@/components/effects/world-recipe";
import { TemplateList } from "@/components/sheet-templates/template-list";
import { Campaigns } from "@/components/worlds/campaigns-section";
import { type SettingsGroup, SettingsPopup } from "@/components/panels/settings-popup";
import { es } from "@/i18n/es";
import { getWorldEffectRecipe } from "@/server/queries/effects";
import {
  getSheetTemplateOptions,
  getSheetTemplates,
  getWorldSheetList,
} from "@/server/queries/sheets";
import { removeMember, setCampaignStatus, setPlaythroughStatus } from "@/server/actions/settings";
import { trashCampaign, trashPlaythrough, trashWorld } from "@/server/actions/trash";
import { ThemeEditor } from "@/components/theme/theme-editor";
import { ThemeGallery } from "@/components/theme/theme-gallery";
import { ThemeLook } from "@/components/theme/theme-look";
import { WorldImage } from "@/components/settings/world-image";
import { getExpansionsAdmin } from "@/server/queries/expansions";
import { getThemeAdmin } from "@/server/queries/theme";
import { getTrash } from "@/server/queries/pages";
import { getTrashedScopes } from "@/server/queries/trash";
import { getAuditLog, listWorldSessions } from "@/server/queries/sessions";
import { getTemplates } from "@/server/queries/templates";
import { getAbilityUsePolicy } from "@/server/queries/abilities";
import { getWorldCombatSettings } from "@/server/queries/combat";
import {
  getNotifyReveals,
  getWorldBySlug,
  getWorldContext,
  listWorldCharacters,
} from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.settings.title} — ${es.app.name}` };

const campaignOptions = (["planned", "active", "finished"] as const).map((value) => ({
  value,
  label: es.worlds.campaignStatus[value],
}));
const playthroughOptions = (["active", "paused", "finished"] as const).map((value) => ({
  value,
  label: es.worlds.playthroughStatus[value],
}));

// Ajustes del mundo (solo el GM): el mundo, campañas y partidas, personajes y miembros.
export default function SettingsPage(props: PageProps<"/w/[worldSlug]/ajustes">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SettingsContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SettingsContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { worldSlug } = await params;
  const { s: wanted } = await searchParams;
  const world = await getWorldBySlug(worldSlug);
  if (!world || world.myRole !== "gm") notFound();
  const [
    characters,
    templates,
    expansions,
    notifyReveals,
    sheetTemplates,
    sheets,
    effectRecipe,
    abilityPolicy,
    combatSettings,
    themeAdmin,
    sessions,
    sheetOptions,
    barCatalog,
    barSuggestions,
    context,
    audit,
    trashed,
    trashedScopes,
  ] = await Promise.all([
    listWorldCharacters(world.id),
    getTemplates(world.id),
    getExpansionsAdmin(world.id),
    getNotifyReveals(world.id),
    getSheetTemplates(world.id),
    getWorldSheetList(world.id),
    getWorldEffectRecipe(world.id),
    getAbilityUsePolicy(world.id),
    // Si falla la lectura no se muestra un formulario con los valores de fábrica: «Guardar» pisaría lo real
    getWorldCombatSettings(world.id).catch(() => null),
    getThemeAdmin(world.id),
    listWorldSessions(world.id),
    getSheetTemplateOptions(world.id),
    getBarCatalog(world.id),
    getBarSuggestions(world.id),
    getWorldContext(worldSlug),
    getAuditLog(world.id, {}),
    getTrash(world.id),
    getTrashedScopes(world.id),
  ]);
  const playthroughs = world.campaigns.flatMap((campaign) =>
    campaign.playthroughs.map((playthrough) => ({ ...playthrough, campaignName: campaign.name })),
  );
  const participants = playthroughs.flatMap((playthrough) => playthrough.participants);
  const currentId = context?.currentPlaythrough?.id ?? null;

  const t = es.settings.popup;
  const groups: SettingsGroup[] = [
    {
      id: "general",
      label: t.groups.general,
      intro: t.intros.general,
      formId: "ajustes-mundo",
      content: (
        <>
          <div className="flex items-start gap-3.5 max-md:flex-col">
            <WorldImage
              name={world.name}
              src={
                themeAdmin.base.background.assetId
                  ? `/w/${world.slug}/imagen/${themeAdmin.base.background.assetId}?t=thumb`
                  : null
              }
            />
            <div className="w-full min-w-0 flex-1">
              <WorldSettingsForm
                id="ajustes-mundo"
                worldId={world.id}
                name={world.name}
                description={world.description}
              />
            </div>
          </div>
          <SubSection title={es.settings.currentPlaythrough}>
            <Row
              icon={LightningIcon}
              title={es.settings.currentPlaythrough}
              hint={es.settings.currentPlaythroughHint}
            >
              <CurrentPlaythrough
                worldId={world.id}
                value={currentId}
                options={playthroughs.map((one) => ({
                  id: one.id,
                  label:
                    world.campaigns.length > 1 ? `${one.name} (${one.campaignName})` : one.name,
                }))}
              />
            </Row>
            <NotifyRevealsToggle worldId={world.id} value={notifyReveals} />
          </SubSection>
        </>
      ),
    },
    {
      id: "campanas",
      label: t.groups.campaigns,
      content: (
        <>
          <Campaigns
            world={world}
            isGm
            sessions={sessions}
            manageSessions
            sheetTemplates={sheetOptions}
          />
          <SubSection title={es.settings.statusSection}>
            <p className="text-wiki-muted text-xs">{es.settings.tablesIntro}</p>
            <p className="text-wiki-muted text-xs">{es.settings.statusHint}</p>
            <ul className="flex flex-col gap-3">
              {world.campaigns.map((campaign) => (
                <li key={campaign.id} className="wiki-glass flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{campaign.name}</span>
                    <span className="flex flex-wrap items-center justify-end gap-3">
                      <StatusSelect
                        action={setCampaignStatus}
                        id={campaign.id}
                        value={campaign.status}
                        options={campaignOptions}
                        label={`${campaign.name}: estado`}
                      />
                      <TrashByName
                        id={campaign.id}
                        name={campaign.name}
                        warning={es.trash.campaignWarning}
                        action={trashCampaign}
                      />
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {campaign.playthroughs.map((playthrough) => (
                      <li
                        key={playthrough.id}
                        data-playthrough-table
                        className="border-wiki-glass-line bg-wiki-control/40 rounded-wiki flex flex-wrap items-center gap-3 border px-3 py-2.5"
                      >
                        <SwordIcon size={16} className="text-wiki-decor shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold">
                            {playthrough.name}
                          </span>
                          <span className="text-wiki-muted block text-xs">
                            {es.settings.playthroughIsolated}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-center justify-end gap-3">
                          <StatusSelect
                            action={setPlaythroughStatus}
                            id={playthrough.id}
                            value={playthrough.status}
                            options={playthroughOptions}
                            label={`${playthrough.name}: estado`}
                          />
                          <TrashByName
                            id={playthrough.id}
                            name={playthrough.name}
                            warning={es.trash.playthroughWarning}
                            action={trashPlaythrough}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </SubSection>
        </>
      ),
    },
    {
      id: "miembros",
      aliases: ["personajes"],
      label: t.groups.members,
      intro: t.intros.members,
      content: (
        <>
          <ul aria-label={es.settings.membersSection} className={linedList}>
            {world.members.map((member) => {
              const names = [
                ...new Set(
                  participants
                    .filter((one) => one.playerUserId === member.userId)
                    .map((one) => one.characterName),
                ),
              ];
              const role = member.role === "gm" ? es.worlds.roleGm : es.worlds.rolePlayer;
              return (
                <li key={member.userId} className={linedItem}>
                  <Initial name={member.displayName} />
                  <span className="min-w-0 flex-1">
                    <b className="block text-[14px] font-semibold break-words">
                      {member.displayName}
                    </b>
                    <span className="text-wiki-muted block text-[12.5px]">
                      {[role, names.join(", ")].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {member.userId === context?.myUserId && (
                    <Chip tone="gm">{es.settings.memberYou}</Chip>
                  )}
                  {member.role === "player" && (
                    <form action={removeMember} className="ml-auto">
                      <input type="hidden" name="worldId" value={world.id} />
                      <input type="hidden" name="userId" value={member.userId} />
                      <ConfirmButton
                        message={es.settings.confirmRemove(member.displayName)}
                        className="btn btn-sm btn-quiet text-wiki-danger"
                      >
                        {es.settings.removeMember}
                      </ConfirmButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
          <SubSection
            title={es.settings.invitesSection}
            hint={playthroughs.length > 0 ? es.settings.invitesHint : es.settings.invitesEmpty}
          >
            {playthroughs.map((playthrough) => (
              <InviteRow
                key={playthrough.id}
                worldId={world.id}
                playthrough={playthrough}
                title={playthrough.name}
              />
            ))}
          </SubSection>
          <SubSection title={es.settings.charactersSection} hint={es.settings.charactersHint}>
            {characters.length === 0 ? (
              <p className="text-wiki-muted text-sm">{es.settings.charactersEmpty}</p>
            ) : (
              <ul className={linedList}>
                {characters.map((character) => {
                  // La ficha de la partida en curso, si tiene; si no, la primera que haya
                  const sheetOwners = playthroughs
                    .filter((one) =>
                      one.participants.some(
                        (part) => part.characterId === character.id && part.sheetId,
                      ),
                    )
                    .sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId));
                  const sheetId = sheetOwners[0]?.participants.find(
                    (part) => part.characterId === character.id && part.sheetId,
                  )?.sheetId;
                  return (
                    <li key={character.id}>
                      <CharacterForm
                        key={`${character.name}-${character.status}`}
                        character={character}
                        sheetHref={sheetId ? `/w/${world.slug}/fichas/${sheetId}` : undefined}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </SubSection>
        </>
      ),
    },
    {
      id: "reglas",
      label: t.groups.rules,
      intro: t.intros.rules,
      content: (
        <>
          <AbilityPolicySetting worldSlug={world.slug} value={abilityPolicy} />
          {combatSettings ? (
            <CombatSettings
              worldSlug={world.slug}
              system={combatSettings.system}
              statMap={combatSettings.statMap}
            />
          ) : (
            <p role="alert" className="text-wiki-danger text-sm">
              {es.combat.settings.loadError}
            </p>
          )}
          <EditRow
            name={es.effects.recipe.worldTitle}
            head={
              <RowText
                icon={MagicWandIcon}
                title={es.effects.recipe.worldTitle}
                hint={es.effects.recipe.worldShort}
              />
            }
          >
            <WorldRecipe worldSlug={world.slug} recipe={effectRecipe} />
          </EditRow>
          <SubSection title={es.sheets.bars.title} hint={es.sheets.bars.hint}>
            <BarCatalogSetting
              worldSlug={world.slug}
              catalog={barCatalog}
              suggestions={barSuggestions}
            />
          </SubSection>
          <SubSection title={t.timeSection}>
            <Row
              icon={CalendarBlankIcon}
              title={es.calendar.editor.title}
              hint={es.calendar.editor.settingsHint}
            >
              <Link
                href={`/w/${world.slug}/ajustes/calendarios`}
                aria-label={es.calendar.editor.settingsLink}
                className="btn btn-sm max-md:min-h-11"
              >
                {t.open}
              </Link>
            </Row>
          </SubSection>
        </>
      ),
    },
    {
      id: "moldes",
      aliases: ["plantillas"],
      label: t.groups.molds,
      intro: t.intros.molds,
      content: (
        <>
          <SubSection title={es.sheets.templates.title}>
            <TemplateList
              worldSlug={world.slug}
              templates={sheetTemplates}
              sheets={sheets}
              recipe={effectRecipe}
            />
          </SubSection>
          <SubSection title={es.templates.settingsTitle} hint={es.templates.settingsHint}>
            <TemplatesList templates={templates} />
          </SubSection>
        </>
      ),
    },
    {
      id: "expansiones",
      label: t.groups.expansions,
      intro: t.intros.expansions,
      content: (
        <ExpansionsManager
          worldId={world.id}
          expansions={expansions}
          campaigns={world.campaigns.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
            playthroughs: campaign.playthroughs.map((playthrough) => ({
              id: playthrough.id,
              name: playthrough.name,
            })),
          }))}
        />
      ),
    },
    {
      id: "aspecto",
      label: t.groups.look,
      ownTitle: true,
      content: (
        <>
          <ThemeLook
            gallery={
              <ThemeGallery base={themeAdmin.base} worldSlug={world.slug} worldName={world.name} />
            }
            editor={
              <ThemeEditor
                worldId={world.id}
                worldSlug={world.slug}
                base={themeAdmin.base}
                campaigns={themeAdmin.campaigns}
              />
            }
          />
        </>
      ),
    },
    {
      id: "datos",
      label: t.groups.data,
      intro: t.intros.data,
      content: <ExportWorldSection worldSlug={world.slug} />,
    },
    {
      id: "auditoria",
      label: t.groups.audit,
      intro: t.intros.audit,
      content: <AuditPeek entries={audit.entries.slice(0, 8)} worldSlug={world.slug} />,
    },
    {
      id: "papelera",
      aliases: ["peligro"],
      label: t.groups.trash,
      intro: t.intros.trash,
      bottom: true,
      content: (
        <>
          <TrashPeek worldSlug={world.slug} items={trashed} scopes={trashedScopes} />
          <section
            aria-label={es.trash.dangerZone}
            className="mt-2 flex flex-col gap-1.5 rounded-[12px] border border-[color-mix(in_srgb,var(--wiki-danger)_40%,transparent)] px-3.5 py-3"
          >
            <h4 className="t-label text-wiki-danger">{es.trash.dangerZone}</h4>
            <p className="text-wiki-muted text-[12.5px]">{es.trash.dangerHint}</p>
            <TrashByName
              id={world.id}
              name={world.name}
              warning={es.trash.worldWarning}
              action={trashWorld}
              look="button"
              label={es.trash.worldToTrash}
            />
          </section>
        </>
      ),
    },
  ];
  return (
    <SettingsPopup
      worldName={world.name}
      groups={groups}
      initial={typeof wanted === "string" ? wanted : undefined}
    />
  );
}
