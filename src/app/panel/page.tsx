import type { Metadata } from "next";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { TrashIcon } from "@/components/icons/trash";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OfflineAccount } from "@/components/offline/offline-account";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { AppearanceApplier } from "@/components/profile/appearance";
import { AccountMenu } from "@/components/shell/account-menu";
import { HubView } from "@/components/worlds/hub-view";
import { JoinByLink } from "@/components/worlds/join-by-link";
import { MyUsagePanel } from "@/components/worlds/my-usage";
import { WorldCreators } from "@/components/worlds/world-creators";
import { es } from "@/i18n/es";
import { esRestore } from "@/i18n/restore";
import { purgeWorld, restoreWorld } from "@/server/actions/trash";
import { getCurrentProfile } from "@/server/queries/profile";
import { getTrashedWorlds } from "@/server/queries/trash";
import { listHubWorlds } from "@/server/queries/hub";
import { getPendingRestore } from "@/server/queries/restore";
import { getThemePrefs } from "@/server/queries/theme";
import { getAppUsage, getMyUsage } from "@/server/queries/usage";
import { buildThemeCss } from "@/lib/theme/css";
import { presetToTheme, THEME_PRESETS } from "@/lib/theme/presets";

export const metadata: Metadata = { title: `${es.hub.title} — ${es.app.name}` };

// La entrada: el hub «¿Adónde ir?» con los mundos de la persona (mockup v3): la cuenta va en su menú, arriba a la
// derecha, y la papelera abajo, solo si tiene algo. Con Cache Components, todo lo que lee la sesión (cookies) va dentro de un <Suspense> (STRUCTURE ADR-012).
export default function PanelPage() {
  return (
    <Suspense fallback={<p className="text-wiki-muted p-8 text-center">{es.panel.loading}</p>}>
      <Hub />
    </Suspense>
  );
}

async function Hub() {
  const profile = await getCurrentProfile();
  if (!profile) {
    // Sin sesión: de vuelta a la portada
    redirect("/");
  }
  const [worlds, themePrefs, usage, everyone] = await Promise.all([
    listHubWorlds(),
    getThemePrefs(),
    getMyUsage(),
    getAppUsage(),
  ]);
  const canCreate = usage?.canCreate ?? false;
  // El hub no es de ningún mundo: solo se ve con «Tu tema» si la persona apagó los temas de cada mundo
  const personal = themePrefs.useWorldThemes
    ? null
    : (THEME_PRESETS.find((preset) => preset.id === themePrefs.personalTheme) ?? null);

  return (
    <>
      <AppearanceApplier />
      <OfflineAccount account={profile.id} />
      {personal && (
        <style dangerouslySetInnerHTML={{ __html: buildThemeCss(presetToTheme(personal), "") }} />
      )}
      <HubView
        worlds={worlds}
        canCreate={canCreate}
        joinForm={<JoinByLink />}
        account={
          <AccountMenu
            offline={worlds.length > 0}
            profile={{
              id: profile.id,
              name: profile.displayName,
              avatarUrl: profile.avatarUrl,
              email: profile.email ?? null,
              ...themePrefs,
            }}
          />
        }
        footer={
          <>
            {canCreate && <UnfinishedRestore />}
            {usage && <MyUsagePanel usage={usage} />}
            {everyone && <WorldCreators usage={everyone} />}
            <TrashedWorlds />
          </>
        }
      />
    </>
  );
}

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

// T9: una restauración que se cortó. Solo la ve quien la empezó
async function UnfinishedRestore() {
  const pending = await getPendingRestore();
  if (!pending) return null;
  return (
    <section className="wiki-glass mt-6 flex w-full flex-wrap items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{esRestore.pending.title}</h2>
        <p className="text-wiki-muted text-xs">
          {esRestore.pending.line(pending.name, dateFormat.format(new Date(pending.createdAt)))}
        </p>
      </div>
      <Link href="/mundos/restaurar" className="btn btn-sm">
        {esRestore.pending.goOn}
      </Link>
    </section>
  );
}

// FP.3: mis mundos en la papelera (solo sale si hay alguno)
async function TrashedWorlds() {
  const worlds = await getTrashedWorlds();
  if (worlds.length === 0) return null;
  return (
    <section className="mt-6 flex w-full flex-col gap-2">
      <h2 className="t-label flex items-center gap-2">
        <TrashIcon size={15} /> {es.trash.worldsTitle}
      </h2>
      <ul className="wiki-glass divide-wiki-line divide-y">
        {worlds.map((world) => (
          <li key={world.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{world.name}</p>
              <p className="text-wiki-muted text-xs">
                {es.pages.trashPurgeOn} {dateFormat.format(new Date(world.purgeAt))}
              </p>
            </div>
            <form action={restoreWorld}>
              <input type="hidden" name="id" value={world.id} />
              <button type="submit" className="btn btn-sm">
                <ArrowCounterClockwiseIcon size={12} /> {es.pages.restore}
              </button>
            </form>
            <form action={purgeWorld}>
              <input type="hidden" name="id" value={world.id} />
              <ConfirmButton
                message={es.trash.confirmPurgeAll}
                className="text-wiki-danger text-xs hover:underline"
              >
                {es.pages.purge}
              </ConfirmButton>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
