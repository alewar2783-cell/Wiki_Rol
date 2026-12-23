import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RestoreWorld } from "@/components/restore/restore-world";
import { AppShell } from "@/components/shell/app-shell";
import { es } from "@/i18n/es";
import { esRestore } from "@/i18n/restore";
import { getCurrentProfile } from "@/server/queries/profile";
import { getPendingRestore, getRestoreLimits } from "@/server/queries/restore";
import { canCreateWorlds } from "@/server/queries/world-creators";

export const metadata: Metadata = { title: `${esRestore.title} — ${es.app.name}` };

export default function RestoreWorldPage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-lg flex-col gap-4">
        <Link href="/panel" className="text-wiki-link text-sm underline-offset-4 hover:underline">
          ← {es.worlds.backToPanel}
        </Link>
        <h1 className="font-display text-wiki-title text-3xl font-bold">{esRestore.title}</h1>
        <p className="text-wiki-muted">{esRestore.intro}</p>
        <Suspense fallback={null}>
          <Restore />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Restore() {
  if (!(await getCurrentProfile())) redirect("/");
  // La base también lo impide en cada paso
  const limits = (await canCreateWorlds()) ? await getRestoreLimits() : null;
  if (!limits) return <p className="wiki-glass p-4">{es.worlds.errors.notAllowed}</p>;
  return <RestoreWorld limits={limits} pending={await getPendingRestore()} />;
}
