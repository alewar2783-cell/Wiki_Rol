import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { PlusIcon } from "@/components/icons/plus";
import { UploadSimpleIcon } from "@/components/icons/upload-simple";
import { es } from "@/i18n/es";
import { esRestore } from "@/i18n/restore";
import type { HubCompanion, HubWorld } from "@/server/queries/hub";

// El hub «¿Adónde ir?» (sistema de diseño v2, SISTEMA §2): una tarjeta con imagen por mundo y, abajo, crear un mundo o
// unirse con un enlace. Vista pura: la prueban con renderToStaticMarkup.

const t = es.hub;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** La línea chica de cada tarjeta: qué hacés en ese mundo. */
export function hubSubtitle(world: HubWorld): string {
  if (world.myRole === "gm") return t.gmLine(world.playthroughCount);
  if (!world.playthrough) return t.noPlaythrough;
  return [t.playsAs(world.playthrough.character), world.playthrough.name]
    .filter(Boolean)
    .join(" · ");
}

/** La fila de abajo (mockup v3, punto 2): la sesión, junto a los compañeros. */
export function hubSessionLine(world: HubWorld): string | null {
  // El GM lleva varias partidas: no hay «su» sesión que mostrar
  if (world.myRole === "gm") return null;
  if (!world.lastSession) return t.noSession;
  return world.lastSession.live
    ? t.sessionLive(world.lastSession.number)
    : t.lastSession(world.lastSession.number, dateFormat.format(new Date(world.lastSession.at)));
}

function Companions({ people }: { people: HubCompanion[] }) {
  if (people.length === 0) return null;
  const shown = people.slice(0, 4);
  return (
    <span className="ml-auto flex shrink-0 pl-2" aria-label={t.companions(people.length)}>
      {shown.map((one) => (
        <span
          key={one.id}
          title={one.name}
          className="bg-wiki-selected text-wiki-text -ml-1.5 grid size-6 place-items-center overflow-hidden rounded-full border-2 border-[var(--wiki-bg)] bg-cover bg-center text-xs font-bold"
          style={one.portraitUrl ? { backgroundImage: `url("${one.portraitUrl}")` } : undefined}
        >
          {one.portraitUrl ? null : one.name.charAt(0).toUpperCase()}
        </span>
      ))}
      {people.length > shown.length && (
        <span className="bg-wiki-selected text-wiki-soft -ml-1.5 grid size-6 place-items-center rounded-full border-2 border-[var(--wiki-bg)] text-[11px] font-bold">
          +{people.length - shown.length}
        </span>
      )}
    </span>
  );
}

/** Tarjeta del mundo (mockup v3, punto 1): la imagen arriba y, abajo, el nombre en serif grande. */
function WorldCard({ world }: { world: HubWorld }) {
  const sessionLine = hubSessionLine(world);
  return (
    <Link
      href={`/w/${world.slug}`}
      data-hub-world={world.slug}
      className="border-wiki-glass-line bg-wiki-glass text-wiki-text hover:border-wiki-glass-line-strong flex h-full flex-col overflow-hidden rounded-[var(--wiki-radius-panel)] border"
    >
      <span
        aria-hidden
        className="bg-wiki-control block h-[130px] bg-cover bg-center"
        style={world.imageUrl ? { backgroundImage: `url("${world.imageUrl}")` } : undefined}
      />
      <span className="flex flex-1 flex-col gap-0.5 px-3.5 py-3">
        <span className="font-display block truncate text-[1.3125rem] leading-[1.15] font-bold">
          {world.name}
        </span>
        <span className="text-wiki-muted block truncate text-xs">{hubSubtitle(world)}</span>
        {(sessionLine || world.companions.length > 0) && (
          <span className="text-wiki-soft mt-2 flex items-center gap-2 text-xs">
            {sessionLine && (
              <span className="flex min-w-0 items-center gap-1.5">
                <CalendarBlankIcon size={14} className="shrink-0" />
                <span className="truncate">{sessionLine}</span>
              </span>
            )}
            <Companions people={world.companions} />
          </span>
        )}
      </span>
    </Link>
  );
}

export function HubView({
  worlds,
  canCreate,
  joinForm,
  account,
  footer,
}: {
  worlds: HubWorld[];
  /** Si puede crear mundos: solo quien el administrador habilitó (lo decide la base). */
  canCreate: boolean;
  /** El formulario de «Unirme con un enlace» (es de cliente: va aparte). */
  joinForm: ReactNode;
  /** El menú de la cuenta, arriba a la derecha. */
  account?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col px-4">
      <header className="flex h-12 shrink-0 items-center justify-end md:-mx-2">{account}</header>
      {/* Centrado en alto; con más mundos que pantalla, crece hacia abajo */}
      <main className="mx-auto flex w-full max-w-[55rem] flex-1 flex-col items-center justify-center gap-[1.125rem] py-6 md:pb-18">
        <h1 className="text-center text-[1.875rem] leading-[1.45] font-bold tracking-[-0.01em]">
          {t.title}
        </h1>
        {worlds.length === 0 ? (
          <p className="border-wiki-glass-line-strong text-wiki-muted w-full rounded-[var(--wiki-radius-panel)] border border-dashed p-6 text-center text-sm">
            {canCreate ? t.empty : t.emptyJoin}
          </p>
        ) : (
          <ul className="flex w-full flex-wrap justify-center gap-3.5" aria-label={t.worldsLabel}>
            {worlds.map((world) => (
              <li key={world.id} className="w-full max-w-[27.0625rem] grow basis-[min(20rem,100%)]">
                <WorldCard world={world} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex w-full flex-wrap items-start justify-center gap-2">
          {canCreate && (
            <Link href="/mundos/nuevo" className="btn">
              <PlusIcon size={18} />
              {t.newWorld}
            </Link>
          )}
          {canCreate && (
            <Link href="/mundos/restaurar" className="btn">
              <UploadSimpleIcon size={18} />
              {esRestore.link}
            </Link>
          )}
          {joinForm}
        </div>
        {footer}
      </main>
    </div>
  );
}
