import { CrownIcon } from "@/components/icons/crown";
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
import { listWorldSessions } from "@/server/queries/sessions";
import { getTemplates } from "@/server/queries/templates";
import { getAbilityUsePolicy } from "@/server/queries/abilities";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getNotifyReveals, getWorldBySlug, listWorldCharacters } from "@/server/queries/worlds";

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

/** Una parte de un grupo del popup: sin caja propia (el popup ya es la superficie; nada de panel dentro de panel). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className="border-wiki-line flex flex-col gap-3 border-t pt-4 first-of-type:border-t-0 first-of-type:pt-0"
    >
      <h4 className="t-label">{title}</h4>
      {children}
    </section>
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
  ]);

  const t = es.settings.popup;
  const groups: SettingsGroup[] = [
    {
      id: "general",
      label: t.groups.general,
      formId: "ajustes-mundo",
      content: (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <WorldImage
              name={world.name}
              src={
                themeAdmin.base.background.assetId
                  ? `/w/${world.slug}/imagen/${themeAdmin.base.background.assetId}?t=thumb`
                  : null
              }
            />
            <div className="min-w-0 flex-1">
              <WorldSettingsForm
                id="ajustes-mundo"
                worldId={world.id}
                name={world.name}
                description={world.description}
              />
            </div>
          </div>
          <NotifyRevealsToggle worldId={world.id} value={notifyReveals} />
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
          <Section title={es.settings.statusSection}>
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
            <p className="text-wiki-muted text-xs">{es.settings.invitesHint}</p>
          </Section>
        </>
      ),
    },
    {
      id: "miembros",
      label: t.groups.members,
      content: (
        <>
          <Section title={es.settings.membersSection}>
            <ul className="divide-wiki-border flex flex-col divide-y">
              {world.members.map((member) => (
                <li key={member.userId} className="flex items-center gap-2 py-2 text-sm">
                  {member.role === "gm" && <CrownIcon size={12} className="text-wiki-decor" />}
                  <span className="flex-1">{member.displayName}</span>
                  <span className="text-wiki-muted text-xs">
                    {member.role === "gm" ? es.worlds.roleGm : es.worlds.rolePlayer}
                  </span>
                  {member.role === "player" && (
                    <form action={removeMember}>
                      <input type="hidden" name="worldId" value={world.id} />
                      <input type="hidden" name="userId" value={member.userId} />
                      <ConfirmButton
                        message={es.settings.confirmRemove(member.displayName)}
                        className="text-wiki-danger text-xs hover:underline"
                      >
                        {es.settings.removeMember}
                      </ConfirmButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </Section>
          <Section title={es.settings.charactersSection}>
            {characters.length === 0 ? (
              <p className="text-wiki-muted text-sm">{es.settings.charactersEmpty}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {characters.map((character) => (
                  <li key={character.id}>
                    <CharacterForm
                      key={`${character.name}-${character.status}`}
                      character={character}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      ),
    },
    {
      id: "reglas",
      label: t.groups.rules,
      content: (
        <>
          <Section title={es.calendar.editor.title}>
            <p className="text-wiki-muted text-xs">{es.calendar.editor.settingsHint}</p>
            <Link
              href={`/w/${world.slug}/ajustes/calendarios`}
              className="text-wiki-link self-start text-sm hover:underline"
            >
              {es.calendar.editor.settingsLink}
            </Link>
          </Section>
          <Section title={es.sheets.bars.title}>
            <BarCatalogSetting
              worldSlug={world.slug}
              catalog={barCatalog}
              suggestions={barSuggestions}
            />
          </Section>
          <Section title={es.abilities.policy.title}>
            <AbilityPolicySetting worldSlug={world.slug} value={abilityPolicy} />
          </Section>
          <Section title={es.combat.settings.title}>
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
          </Section>
          <Section title={es.effects.recipe.title}>
            <WorldRecipe worldSlug={world.slug} recipe={effectRecipe} />
          </Section>
        </>
      ),
    },
    {
      id: "moldes",
      label: t.groups.molds,
      content: (
        <>
          <Section title={es.expansions.title}>
            <p className="text-wiki-muted text-xs">{es.expansions.hint}</p>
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
          </Section>
          <Section title={es.sheets.templates.title}>
            <TemplateList
              worldSlug={world.slug}
              templates={sheetTemplates}
              sheets={sheets}
              recipe={effectRecipe}
            />
          </Section>
          <Section title={es.templates.title}>
            <p className="text-wiki-muted text-xs">{es.templates.settingsHint}</p>
            <TemplatesList templates={templates} />
          </Section>
        </>
      ),
    },
    {
      id: "aspecto",
      label: t.groups.look,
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
      content: (
        <>
          <Section title={es.export.title}>
            <ExportWorldSection worldSlug={world.slug} />
          </Section>
          <Section title={t.trashAndAudit}>
            <div className="flex flex-wrap gap-2">
              <Link href={`/w/${world.slug}/papelera`} className="btn btn-sm">
                {t.openTrash}
              </Link>
              <Link href={`/w/${world.slug}/auditoria`} className="btn btn-sm">
                {t.openAudit}
              </Link>
            </div>
          </Section>
        </>
      ),
    },
    {
      id: "peligro",
      label: t.groups.danger,
      danger: true,
      content: (
        <>
          <Section title={es.trash.dangerZone}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{world.name}</span>
              <TrashByName
                id={world.id}
                name={world.name}
                warning={es.trash.worldWarning}
                action={trashWorld}
              />
            </div>
          </Section>
        </>
      ),
    },
  ];
  return (
    <SettingsPopup
      title={`${es.settings.title}: ${world.name}`}
      groups={groups}
      initial={typeof wanted === "string" ? wanted : undefined}
    />
  );
}
