import Link from "next/link";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { summarizePins } from "@/lib/dungeons/geometry";
import { PIN_KINDS, type Pin, type PinKind, type Room } from "@/lib/dungeons/types";
import { pageHref } from "@/lib/page-path";
import { PIN_KIND_ICONS } from "./pin-icons";

// La ficha de una sala (solo lectura): campos fijos, texto para leer en voz alta, descripción, notas del GM y
// los pines por tipo. Todo el texto del GM sale como texto de React (nunca como HTML).

const t = es.dungeons;

type Props = { room: Room; pins: Pin[]; worldSlug: string };

export function RoomSheetView({ room, pins, worldSlug }: Props) {
  const totals = new Map(summarizePins(pins).map((s) => [s.kind, s.total]));
  const measure = (value: string) => value || t.sheet.noValue;

  return (
    <article className="flex flex-col gap-4" aria-label={t.sheet.title}>
      <h2 className="text-lg font-bold break-words">{room.name || t.defaultRoomName}</h2>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <Field label={t.sheet.type}>{t.roomTypes[room.roomType]}</Field>
        <Field label={t.sheet.danger}>{t.dangers[room.danger]}</Field>
        <Field label={t.sheet.light}>{t.lights[room.light]}</Field>
        <Field label={t.sheet.length}>{measure(room.lengthText)}</Field>
        <Field label={t.sheet.width}>{measure(room.widthText)}</Field>
        <Field label={t.sheet.height}>{measure(room.heightText)}</Field>
      </dl>

      {room.readAloud && (
        <section className="border-wiki-accent bg-wiki-canvas rounded-wiki border-l-4 p-3">
          <h3 className="text-wiki-muted mb-1 text-xs font-bold tracking-wide uppercase">
            {t.sheet.readAloud}
          </h3>
          <p className="text-sm whitespace-pre-wrap italic">{room.readAloud}</p>
        </section>
      )}

      {room.description && <TextBlock title={t.sheet.description} text={room.description} />}
      {room.gmNotes && <TextBlock title={t.sheet.gmNotes} text={room.gmNotes} />}

      <section className="flex flex-col gap-3">
        <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">
          {t.sheet.pins}
        </h3>
        {pins.length === 0 && <p className="text-wiki-muted text-sm">{t.sheet.noPins}</p>}
        {PIN_KINDS.map((kind) => {
          const ofKind = pins.filter((pin) => pin.kind === kind);
          if (ofKind.length === 0) return null;
          return (
            <PinGroup
              key={kind}
              kind={kind}
              total={totals.get(kind) ?? 0}
              pins={ofKind}
              worldSlug={worldSlug}
            />
          );
        })}
      </section>
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-wiki-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <h3 className="text-wiki-muted mb-1 text-xs font-bold tracking-wide uppercase">{title}</h3>
      <p className="text-sm break-words whitespace-pre-wrap">{text}</p>
    </section>
  );
}

function PinGroup({
  kind,
  total,
  pins,
  worldSlug,
}: {
  kind: PinKind;
  total: number;
  pins: Pin[];
  worldSlug: string;
}) {
  const Icon = PIN_KIND_ICONS[kind];
  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-bold">
        <Icon size={14} aria-hidden /> {t.pinKinds[kind]}
        <span className="text-wiki-muted ml-auto text-xs font-normal">{t.sheet.total(total)}</span>
      </p>
      <ul className="mt-1 flex flex-col gap-1 pl-5 text-sm">
        {pins.map((pin) => (
          <li key={pin.id} className="break-words">
            <PinRow pin={pin} worldSlug={worldSlug} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PinRow({ pin, worldSlug }: { pin: Pin; worldSlug: string }) {
  const { target } = pin;
  const text =
    pin.label ||
    (target.kind === "page" ? target.title : target.kind === "floor" ? target.floorName : "") ||
    t.pinKinds[pin.kind];
  return (
    <>
      {target.kind === "page" ? (
        <Link
          href={pageHref(worldSlug, target.pageId, target.title)}
          data-mention-id={target.pageId}
          title={t.pageLink(target.title)}
          className="text-wiki-link hover:underline"
        >
          {text}
        </Link>
      ) : target.kind === "floor" ? (
        <Link
          href={`?piso=${target.floorId}`}
          title={t.stairsTo(target.floorName)}
          className="text-wiki-link hover:underline"
        >
          {text}
        </Link>
      ) : (
        text
      )}
      {pin.quantity > 1 && <span className="text-wiki-muted"> ×{pin.quantity}</span>}
      {pin.dx === null && <span className="text-wiki-muted"> ({t.sheet.unplaced})</span>}
      {pin.notes && <p className="text-wiki-muted text-xs whitespace-pre-wrap">{pin.notes}</p>}
    </>
  );
}
