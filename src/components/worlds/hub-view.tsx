import Link from "next/link";
import type { ReactNode } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { es } from "@/i18n/es";
import type { HubCompanion, HubWorld } from "@/server/queries/hub";

// El hub «¿Adónde ir?» (sistema de diseño v2, SISTEMA §2): una tarjeta con imagen por mundo y, abajo, crear un mundo o
// unirse con un enlace. Vista pura: la prueban con renderToStaticMarkup.

const t = es.hub;
const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

/** La línea chica de cada tarjeta: qué hacés en ese mundo y cuándo fue la última sesión. */
export function hubSubtitle(world: HubWorld): string {
  if (world.myRole === "gm") return t.gmLine(world.playthroughCount);
  if (!world.playthrough) return t.noPlaythrough;
  const parts = [t.playsAs(world.playthrough.character), world.playthrough.name];
  if (world.lastSession) {
    parts.push(
      world.lastSession.live
        ? t.sessionLive(world.lastSession.number)
        : t.lastSession(
            world.lastSession.number,
            dateFormat.format(new Date(world.lastSession.at)),
          ),
    );
  }
  return parts.filter(Boolean).join(" · ");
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
          className="bg-wiki-selected text-wiki-text -ml-1.5 grid size-7 place-items-center overflow-hidden rounded-full border-2 border-[var(--wiki-bg)] bg-cover bg-center text-xs font-bold"
          style={one.portraitUrl ? { backgroundImage: `url("${one.portraitUrl}")` } : undefined}
        >
          {one.portraitUrl ? null : one.name.charAt(0).toUpperCase()}
        </span>
      ))}
      {people.length > shown.length && (
        <span className="bg-wiki-selected text-wiki-soft -ml-1.5 grid size-7 place-items-center rounded-full border-2 border-[var(--wiki-bg)] text-[11px] font-bold">
          +{people.length - shown.length}
        </span>
      )}
    </span>
  );
}

/** Tarjeta con imagen (`.icard`): el texto va sobre un degradé oscuro fijo, así se lee con cualquier imagen. */
function WorldCard({ world }: { world: HubWorld }) {
  return (
    <Link
      href={`/w/${world.slug}`}
      data-hub-world={world.slug}
      className="group border-wiki-glass-line bg-wiki-control hover:border-wiki-glass-line-strong relative flex h-24 flex-col justify-end overflow-hidden rounded-[var(--wiki-radius-panel)] border bg-cover bg-center"
      style={world.imageUrl ? { backgroundImage: `url("${world.imageUrl}")` } : undefined}
    >
      {/* el degradé es fijo (no del tema): sobre una foto el texto va siempre claro */}
      <span
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,transparent_25%,rgb(5_10_18/0.85))]"
      />
      <span className="relative flex items-end gap-2 px-3 py-2.5 text-[#f2efe8]">
        <span className="min-w-0">
          <span className="block truncate text-lg leading-tight font-bold">{world.name}</span>
          <span className="block truncate text-[12.5px] opacity-85">{hubSubtitle(world)}</span>
        </span>
        <Companions people={world.companions} />
      </span>
    </Link>
  );
}

export function HubView({
  worlds,
  joinForm,
  footer,
}: {
  worlds: HubWorld[];
  /** El formulario de «Unirme con un enlace» (es de cliente: va aparte). */
  joinForm: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-[29rem] flex-col items-center gap-5 py-6">
      <h1 className="t-ui text-center">{t.title}</h1>
      {worlds.length === 0 ? (
        <p className="border-wiki-glass-line-strong text-wiki-muted w-full rounded-[var(--wiki-radius-panel)] border border-dashed p-6 text-center text-sm">
          {t.empty}
        </p>
      ) : (
        <ul className="flex w-full flex-col gap-2.5" aria-label={t.worldsLabel}>
          {worlds.map((world) => (
            <li key={world.id}>
              <WorldCard world={world} />
            </li>
          ))}
        </ul>
      )}
      <hr className="border-wiki-line w-full" />
      <div className="flex w-full flex-wrap items-start justify-center gap-2">
        <Link href="/mundos/nuevo" className="btn">
          <PlusIcon size={18} />
          {t.newWorld}
        </Link>
        {joinForm}
      </div>
      {footer}
    </div>
  );
}
