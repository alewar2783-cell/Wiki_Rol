import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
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

// «Mi IA»: la guía del chat, de Claude y de Claude Code, y las conexiones (T10a). Se llega desde el menú de la cuenta y desde el
// panel de la derecha. La guía en PDF dice lo mismo: al cambiar un paso, rehacerla (scripts/guia-ia).
export default function ConnectAgentPage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-wiki-title text-3xl font-bold">{t.title}</h1>
          <p className="text-wiki-muted">{t.intro}</p>
          <p className="text-wiki-muted">{t.soon}</p>
          <a href="/guia-mi-ia.pdf" target="_blank" rel="noreferrer" className={`${button} mt-1`}>
            {t.pdf}
          </a>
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

const heading = "font-display text-wiki-title text-xl font-bold";
const box = "border-wiki-border bg-wiki-panel rounded-wiki border";
const button =
  "border-wiki-border rounded-wiki hover:bg-wiki-hover flex min-h-11 items-center self-start border px-3 text-sm";

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className={`${heading} scroll-mt-20`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

const Steps = ({ steps }: { steps: string[] }) => (
  <ol className="flex list-decimal flex-col gap-1.5 pl-5">
    {steps.map((step) => (
      <li key={step}>{step}</li>
    ))}
  </ol>
);

const ToCopy = ({ value, name }: { value: string; name: string }) => (
  <div className={`${box} flex items-center gap-3 p-3`}>
    <code className="min-w-0 flex-1 text-sm break-all">{value}</code>
    <CopyLinkButton value={value} label={t.copy} copiedLabel={t.copied} name={name} />
  </div>
);

const Pairs = ({ rows }: { rows: string[][] }) => (
  <dl className={`${box} divide-wiki-line divide-y`}>
    {rows.map(([term, detail]) => (
      <div key={term} className="grid gap-x-4 p-3 sm:grid-cols-[11rem_1fr]">
        <dt className="font-bold">{term}</dt>
        <dd>{detail}</dd>
      </div>
    ))}
  </dl>
);

function HowTo() {
  const address = mcpUrl(getPublicEnv().siteUrl);
  return (
    <>
      <Part id="cual" title={t.which.title}>
        <ul className={`${box} divide-wiki-line divide-y`}>
          {t.which.rows.map(([when, what, href]) => (
            <li key={href} className="flex min-h-11 flex-wrap items-center gap-x-4 px-3 py-2">
              <span className="min-w-0 flex-1">{when}</span>
              <a
                href={href}
                className="text-wiki-link font-bold underline-offset-4 hover:underline"
              >
                {what}
              </a>
            </li>
          ))}
        </ul>
      </Part>
      <Part id="chat" title={t.chat.title}>
        <p className="text-wiki-muted">{t.chat.body}</p>
        <Steps steps={t.chat.steps} />
      </Part>
      <Part id="claude" title={t.claude.title}>
        <p className="text-wiki-muted">{t.claude.body}</p>
        <Steps steps={t.claude.steps} />
        <ToCopy value={address} name={t.claude.address} />
        <a
          href="https://claude.ai/customize/connectors"
          target="_blank"
          rel="noreferrer"
          className={button}
        >
          {t.claude.open}
        </a>
      </Part>
      <Part id="claude-code" title={t.code.title}>
        <p className="text-wiki-muted">{t.code.body}</p>
        <Steps steps={t.code.steps} />
        <ToCopy value={t.code.command(address)} name={t.code.title} />
      </Part>
      <Part id="pedir" title={t.ask.title}>
        <Pairs rows={t.ask.rows} />
      </Part>
      <Part id="aprobar" title={t.approve.title}>
        <p>{t.approve.body}</p>
      </Part>
      <Part id="datos" title={t.privacy.title}>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          {t.privacy.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Part>
      <Part id="fallas" title={t.trouble.title}>
        <Pairs rows={t.trouble.rows} />
      </Part>
      <Part id="instrucciones" title={t.guide.title}>
        <p className="text-wiki-muted text-sm">{t.guide.body}</p>
        <a href="/instrucciones-ia.md" download="instrucciones-wiki-rol.md" className={button}>
          {t.guide.download}
        </a>
      </Part>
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
