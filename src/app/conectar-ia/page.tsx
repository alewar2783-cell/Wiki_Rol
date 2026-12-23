import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { AppShell } from "@/components/shell/app-shell";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { esAgents as t } from "@/i18n/agents";
import { es } from "@/i18n/es";
import { mcpUrl } from "@/lib/agents/oauth";
import { getPublicEnv } from "@/lib/env";
import { disconnectAgent } from "@/server/actions/agents";
import {
  canConnectAgents,
  listMyAgentConnections,
  type AgentConnection,
} from "@/server/queries/agents";
import { getCurrentProfile } from "@/server/queries/profile";

export const metadata: Metadata = { title: `${t.title} — ${es.app.name}` };

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

// «Conectar mi IA» (T10a), desde el menú de la cuenta: la dirección para pegar en Claude, los pasos y las conexiones.
export default function ConnectAgentPage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-wiki-title text-3xl font-bold">{t.title}</h1>
          <p className="text-wiki-muted">{t.intro}</p>
          <p className="text-wiki-muted text-sm">{t.soon}</p>
        </div>
        <Suspense fallback={<p className="text-wiki-muted">{t.loading}</p>}>
          <Content />
        </Suspense>
        <Link href="/panel" className="text-wiki-link underline-offset-4 hover:underline">
          {t.back}
        </Link>
      </div>
    </AppShell>
  );
}

async function Content() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/?next=/conectar-ia");
  const [available, connections] = await Promise.all([
    canConnectAgents(),
    listMyAgentConnections(),
  ]);

  return (
    <>
      {available ? <HowTo /> : <p className="font-bold">{t.unavailable}</p>}
      <section aria-labelledby="conexiones" className="flex flex-col gap-2">
        <h2 id="conexiones" className="font-display text-wiki-title text-xl font-bold">
          {t.list.title}
        </h2>
        {connections.length === 0 ? (
          <p className="text-wiki-muted">{t.list.empty}</p>
        ) : (
          <ul className="divide-wiki-line border-wiki-border bg-wiki-panel rounded-wiki divide-y border">
            {connections.map((connection) => (
              <Connection key={connection.id} connection={connection} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function HowTo() {
  const address = mcpUrl(getPublicEnv().siteUrl);
  return (
    <>
      <section aria-labelledby="direccion" className="flex flex-col gap-2">
        <h2 id="direccion" className="font-display text-wiki-title text-xl font-bold">
          {t.address}
        </h2>
        <div className="border-wiki-border bg-wiki-panel rounded-wiki flex items-center gap-3 border p-3">
          <code className="min-w-0 flex-1 text-sm break-all">{address}</code>
          <CopyLinkButton value={address} label={t.copy} copiedLabel={t.copied} />
        </div>
      </section>
      <section aria-labelledby="pasos" className="flex flex-col gap-2">
        <h2 id="pasos" className="font-display text-wiki-title text-xl font-bold">
          {t.stepsTitle}
        </h2>
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          {t.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="text-wiki-muted text-sm">{t.freeNote}</p>
      </section>
      <section aria-labelledby="instrucciones" className="flex flex-col gap-2">
        <h2 id="instrucciones" className="font-display text-wiki-title text-xl font-bold">
          {t.guide.title}
        </h2>
        <p className="text-wiki-muted text-sm">{t.guide.body}</p>
        <a
          href="/instrucciones-ia.md"
          download="instrucciones-wiki-rol.md"
          className="border-wiki-border rounded-wiki hover:bg-wiki-hover flex min-h-11 items-center self-start border px-3 text-sm"
        >
          {t.guide.download}
        </a>
      </section>
    </>
  );
}

function Connection({ connection }: { connection: AgentConnection }) {
  const { id, name, worldName, canPropose, expired, expiresAt, lastUsedAt } = connection;
  const date = (iso: string) => dateFormat.format(new Date(iso));
  const details = [
    t.list.world(worldName),
    canPropose ? t.list.canPropose : t.list.readOnly,
    expired ? t.list.expired : t.list.until(date(expiresAt)),
    lastUsedAt ? t.list.lastUsed(date(lastUsedAt)) : t.list.neverUsed,
  ];
  return (
    <li className="flex items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{name}</p>
        <p className="text-wiki-muted text-sm">{details.join(" · ")}</p>
      </div>
      <form action={disconnectAgent}>
        <input type="hidden" name="id" value={id} />
        <ConfirmButton
          message={t.list.confirm(name)}
          className="text-wiki-danger min-h-11 px-2 text-sm hover:underline"
        >
          {t.list.disconnect}
        </ConfirmButton>
      </form>
    </li>
  );
}
