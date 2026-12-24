import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OfflineAccount } from "@/components/offline/offline-account";
import { OfflineScreen } from "@/components/offline/offline-screen";
import { RefusedRolls } from "@/components/offline/refused-rolls";
import { SheetChanges } from "@/components/offline/sheet-changes";
import { UnsentList } from "@/components/offline/unsent-list";
import { AppearanceApplier } from "@/components/profile/appearance";
import { AppShell } from "@/components/shell/app-shell";
import { es } from "@/i18n/es";
import { offlineText } from "@/i18n/offline";
import { getOfflineAccount, getOfflineSections } from "@/server/queries/offline";

export const metadata: Metadata = { title: `${offlineText.title} — ${es.app.name}` };

// Qué guardar en este dispositivo para usarlo sin internet (T6a). Es de la cuenta, no de un mundo: muestra los mundos donde la
// persona juega. Quien solo es GM no guarda nada: esa cuenta ve la pantalla vacía.
export default function OfflinePage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <Link href="/panel" className="text-wiki-link text-sm underline-offset-4 hover:underline">
          ← {offlineText.back}
        </Link>
        <h1 className="font-display text-wiki-title text-3xl font-bold">{offlineText.title}</h1>
        <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
          <Options />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Options() {
  const account = await getOfflineAccount();
  if (!account) redirect("/");
  const worlds = await getOfflineSections(account);
  if (worlds.length === 0)
    // Ya no juega en ningún mundo: lo que haya escrito y no se envió sigue siendo suyo (T6b)
    return (
      <>
        <AppearanceApplier />
        <OfflineAccount account={account} notice={false} />
        <SheetChanges account={account} />
        <RefusedRolls account={account} />
        <UnsentList account={account} empty={offlineText.unsent.none} />
      </>
    );
  return (
    <>
      <AppearanceApplier />
      <OfflineAccount account={account} notice={false} />
      <SheetChanges account={account} />
      <RefusedRolls account={account} />
      <UnsentList account={account} />
      <OfflineScreen
        account={account}
        worlds={worlds.map(({ id, name, slug, gm, sections }) => ({
          id,
          name,
          slug,
          gm,
          sections,
        }))}
      />
    </>
  );
}
