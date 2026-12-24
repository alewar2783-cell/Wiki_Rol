import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { CreateWorldForm } from "@/components/worlds/create-world-form";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import { worldCapReached } from "@/lib/usage";
import { getCurrentProfile } from "@/server/queries/profile";
import { getMyUsage } from "@/server/queries/usage";

export const metadata: Metadata = { title: `${es.worlds.createTitle} — ${es.app.name}` };

export default function NewWorldPage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-lg flex-col gap-4">
        <Link href="/panel" className="text-wiki-link text-sm underline-offset-4 hover:underline">
          ← {es.worlds.backToPanel}
        </Link>
        <h1 className="font-display text-wiki-title text-3xl font-bold">{es.worlds.createTitle}</h1>
        <p className="text-wiki-muted">{es.worlds.createIntro}</p>
        {/* Comprobar la sesión lee cookies: va dentro de Suspense (ADR-012) */}
        <Suspense fallback={null}>
          <RequireAllowed>
            <CreateWorldForm />
          </RequireAllowed>
        </Suspense>
      </div>
    </AppShell>
  );
}

async function RequireAllowed({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/");
  // La base también lo impide: esto solo evita llenar un formulario en vano
  const usage = await getMyUsage();
  if (!usage?.canCreate) {
    return <p className="wiki-glass p-4 text-sm">{es.worlds.errors.notAllowed}</p>;
  }
  if (worldCapReached(usage)) {
    return (
      <p className="wiki-glass p-4 text-sm">
        {esUsage.worldCap(usage.worlds.length, usage.maxWorlds ?? 0)}
      </p>
    );
  }
  return children;
}
