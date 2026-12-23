import { StarIcon } from "@/components/icons/star";
import { StarFillIcon } from "@/components/icons/star-fill";
import Link from "next/link";
import { es } from "@/i18n/es";
import { durationText, type MiniCard } from "@/lib/sheets/minis";
import { sheetPath } from "@/lib/sheet-path";
import type { ImageInfo } from "@/server/queries/assets";

// Una tarjeta resume una mini-ficha: retrato, nombre, molde, la barra de su primer recurso, estados prendidos y duración.
// Tocarla abre su propia ficha. La estrella y «Traer de vuelta» quedan fuera del enlace para no abrirla sin querer.

/** La barra del primer recurso: «12/20» con su relleno; sin tope, solo el número. */
function ResourceBar({ resource }: { resource: NonNullable<MiniCard["primaryResource"]> }) {
  const { label, current, max } = resource;
  const percent = max && max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : null;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-wiki-muted flex justify-between text-xs tabular-nums">
        <span>{label}</span>
        <span>{max === null ? current : `${current}/${max}`}</span>
      </div>
      {percent !== null && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={max ?? 0}
          aria-valuenow={current}
          className="bg-wiki-border h-1.5 overflow-hidden rounded-full"
        >
          <div className="bg-wiki-accent h-full" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

export function MiniCardView({
  worldSlug,
  card,
  image,
  error,
  onStar,
  onRestore,
}: {
  worldSlug: string;
  card: MiniCard;
  image: ImageInfo | null;
  error?: string | undefined;
  /** Nulo si quien mira no puede cambiar la estrella. */
  onStar: ((starred: boolean) => void) | null;
  /** Nulo si quien mira no puede traerla de vuelta. */
  onRestore: (() => void) | null;
}) {
  const duration = durationText(card.durationKind, card.roundsLeft);
  const subtitle = [card.templateName, card.ownerName && es.minis.hud.of(card.ownerName)]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      data-testid="mini-card"
      data-mini-id={card.id}
      className={`border-wiki-border bg-wiki-canvas rounded-wiki wiki-surface relative flex flex-col gap-2 border p-2 ${
        card.dismissed ? "opacity-70" : ""
      }`}
    >
      <Link
        href={sheetPath(worldSlug, card.id)}
        className="flex min-w-0 flex-col gap-2 pr-6 hover:underline"
      >
        <span className="flex items-center gap-2">
          <span className="border-wiki-border bg-wiki-bg rounded-wiki flex size-10 shrink-0 items-center justify-center overflow-hidden border">
            {image ? (
              // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image.thumbUrl}
                alt={es.minis.tab.portrait(card.name)}
                className="size-full object-cover"
              />
            ) : (
              <span aria-hidden className="font-display text-wiki-muted text-lg">
                {card.name.charAt(0)}
              </span>
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{card.name}</span>
            {subtitle && <span className="text-wiki-muted block truncate text-xs">{subtitle}</span>}
          </span>
        </span>
      </Link>
      {card.primaryResource && <ResourceBar resource={card.primaryResource} />}
      {card.statuses.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {card.statuses.map((status) => (
            <li key={status} className="border-wiki-border rounded-full border px-1.5 text-xs">
              {status}
            </li>
          ))}
        </ul>
      )}
      {duration && <p className="text-wiki-muted text-xs">{duration}</p>}
      {onStar && !card.dismissed && (
        <button
          type="button"
          aria-pressed={card.starred}
          aria-label={card.starred ? es.minis.tab.unstar(card.name) : es.minis.tab.star(card.name)}
          onClick={() => onStar(!card.starred)}
          className="text-wiki-muted hover:text-wiki-accent absolute top-1.5 right-1.5 rounded p-1"
        >
          {card.starred ? (
            <StarFillIcon size={16} aria-hidden />
          ) : (
            <StarIcon size={16} aria-hidden />
          )}
        </button>
      )}
      {onRestore && card.dismissed && (
        <button
          type="button"
          onClick={onRestore}
          className="border-wiki-border hover:bg-wiki-hover rounded-wiki self-start border px-2 py-0.5 text-xs"
        >
          {es.minis.tab.restore}
        </button>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </li>
  );
}
