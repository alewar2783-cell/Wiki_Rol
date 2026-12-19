import { XIcon } from "@/components/icons/x";
import { RequestInfo } from "@/components/requests/request-info";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import { eventDateText } from "@/lib/timeline/view";
import type { CampaignScope, Lane, TimelineEvent } from "@/lib/timeline/types";
import { LaneName } from "./lane-name";
import { PartidaActions } from "./partida-actions";
import { PlaythroughTag } from "./playthrough-tag";

const text = es.timeline.screen;

// El detalle de un evento. En el móvil es una hoja sobre la navegación inferior; en pantallas anchas, un panel pegado abajo.
export function EventDetail({
  calendar,
  lanes,
  event,
  worldSlug,
  onClose,
  onEdit,
  partidas,
  journalEntries,
}: {
  calendar: Calendar;
  lanes: Lane[];
  event: TimelineEvent;
  worldSlug: string;
  onClose: () => void;
  /** Solo si quien mira puede editar. */
  onEdit?: (() => void) | undefined;
  /** Solo para el GM: copiar a otras partidas y convertir en historia común. */
  partidas?: { campaigns: CampaignScope[]; events: TimelineEvent[] } | undefined;
  /** Solo si quien mira puede pedir información: las pruebas que puede adjuntar. */
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  const { page } = event;
  return (
    <section
      aria-live="polite"
      aria-label={event.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki wiki-surface fixed inset-x-2 bottom-16 z-20 flex max-h-[50vh] flex-col gap-2 overflow-y-auto border p-4 shadow-2xl md:sticky md:inset-x-0 md:bottom-2"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 font-bold break-words">{event.title}</h2>
        <button
          type="button"
          aria-label={text.close}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text rounded-wiki shrink-0 p-2"
        >
          <XIcon size={16} />
        </button>
      </div>
      <p className="text-wiki-muted flex flex-wrap gap-x-2 text-sm">
        <span>{eventDateText(calendar, event)}</span>
        {lanes.length > 0 && <LaneName lane={lanes.find((one) => one.id === event.laneId)} />}
        <PlaythroughTag name={event.playthroughName} />
      </p>
      {event.summary && <p className="text-sm break-words whitespace-pre-wrap">{event.summary}</p>}
      {page &&
        ("id" in page ? (
          // MentionPreview le pone la vista previa y navega sin recargar
          <a
            href={pageHref(worldSlug, page.id, page.title)}
            data-mention-id={page.id}
            className="text-wiki-link self-start text-sm break-words hover:underline"
          >
            {page.title}
          </a>
        ) : (
          <>
            <span className="text-wiki-muted self-start text-sm">{text.hidden}</span>
            {journalEntries && (
              // cada evento empieza con su formulario vacío
              <RequestInfo
                key={event.id}
                worldSlug={worldSlug}
                event={{ id: event.id, title: event.title }}
                journalEntries={journalEntries}
              />
            )}
          </>
        ))}
      {partidas && (
        <PartidaActions
          // cada evento empieza con todo cerrado
          key={event.id}
          worldSlug={worldSlug}
          event={event}
          campaigns={partidas.campaigns}
          events={partidas.events}
        />
      )}
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="border-wiki-border hover:bg-wiki-hover rounded-wiki self-start border px-3 py-1 text-sm"
        >
          {es.timeline.edit.edit}
        </button>
      )}
    </section>
  );
}
