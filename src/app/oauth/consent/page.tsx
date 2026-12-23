import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ConsentForm } from "@/components/agents/consent-form";
import { AppShell } from "@/components/shell/app-shell";
import { esAgents } from "@/i18n/agents";
import { es } from "@/i18n/es";
import { dropStaleGrants, readAgentRequest } from "@/server/agent-authorization";
import { agentReadsGmSecrets, canConnectAgents, listAgentWorlds } from "@/server/queries/agents";
import { getCurrentProfile } from "@/server/queries/profile";
import { createSupabaseServerClient } from "@/server/supabase";

const t = esAgents.consent;
export const metadata: Metadata = {
  title: `${t.title} — ${es.app.name}`,
  robots: { index: false },
};

// A dónde manda Supabase Auth cuando una IA pide permiso (T10a). La dirección está anotada en el proyecto de Supabase
// («Authorization Path»): no se puede mover sin cambiarla ahí.
export default function ConsentPage(props: PageProps<"/oauth/consent">) {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-md flex-col gap-4 text-center">
        <Suspense fallback={<p className="text-wiki-muted">{esAgents.loading}</p>}>
          <Consent searchParams={props.searchParams} />
        </Suspense>
      </div>
    </AppShell>
  );
}

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <>
      <h1 className="font-display text-wiki-title text-3xl font-bold">{title}</h1>
      <p className="text-wiki-muted">{body}</p>
      {children}
    </>
  );
}

async function Consent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { authorization_id: id } = await searchParams;
  if (typeof id !== "string" || !/^[\w-]{1,200}$/.test(id)) {
    return <Message title={t.invalidTitle} body={t.invalidBody} />;
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <Message title={t.title} body={t.signInFirst}>
        <Link
          href={`/?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-4 py-3 font-bold hover:brightness-110"
        >
          {t.signIn}
        </Link>
      </Message>
    );
  }
  if (!(await canConnectAgents())) return <Message title={t.title} body={esAgents.unavailable} />;

  const supabase = await createSupabaseServerClient();
  await dropStaleGrants(supabase);
  const request = await readAgentRequest(supabase, id);
  if (request.kind === "invalid") return <Message title={t.invalidTitle} body={t.invalidBody} />;
  if (request.kind === "unknown") return <Message title={t.unknownTitle} body={t.unknownBody} />;
  if (request.kind === "done") redirect(request.redirectUrl);

  const [worlds, readsSecrets] = await Promise.all([
    listAgentWorlds(profile.id),
    agentReadsGmSecrets(),
  ]);
  if (worlds.length === 0) return <Message title={t.title} body={t.noWorlds} />;

  return (
    <>
      <Message title={t.title} body={t.asks(request.clientName)} />
      <p className="text-sm">{t.returnsTo(request.host)}</p>
      {request.origin === "local" && (
        <p role="note" className="text-wiki-danger text-sm">
          {t.localWarning}
        </p>
      )}
      <ConsentForm
        authorizationId={id}
        worlds={worlds}
        gmReadsSecrets={readsSecrets}
        defaultName={t.defaultName(profile.displayName).slice(0, 60)}
      />
    </>
  );
}
