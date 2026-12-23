import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import Link from "next/link";
import type { ReactNode } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { summarizePins } from "@/lib/dungeons/geometry";
import { canRollTrap } from "@/lib/dungeons/trap";
import { PIN_KINDS, type Pin, type PinKind, type Room } from "@/lib/dungeons/types";
import { pageHref } from "@/lib/page-path";
import { PIN_KIND_ICONS } from "./pin-icons";

// La ficha de una sala (solo lectura): campos fijos, texto para leer en voz alta, descripción, notas del GM y
// los pines por tipo. Todo el texto del GM sale como texto de React (nunca como HTML).

const t = esDungeons;

type Props = { room: Room; pins: Pin[]; worldSlug: string };

export function RoomSheetView({ room, pins, worldSlug }: Props) {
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

      <RoomPinsView pins={pins} worldSlug={worldSlug} />
    </article>
  );
}

type PinsProps = {
  pins: Pin[];
  worldSlug: string;
  /** Solo en modo edición: abre el pin para editarlo. */
  onEditPin?: ((pinId: string) => void) | undefined;
  /** Solo en modo edición: agrega un pin sin lugar fijo en el plano. */
  onAddUnplaced?: (() => void) | undefined;
};

/** Los pines de la sala por tipo con sus totales; en modo edición suma el botón de editar de cada pin y «Agregar sin lugar fijo». */
export function RoomPinsView({ pins, worldSlug, onEditPin, onAddUnplaced }: PinsProps) {
  const totals = new Map(summarizePins(pins).map((s) => [s.kind, s.total]));
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">{t.sheet.pins}</h3>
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
            onEditPin={onEditPin}
          />
        );
      })}
      {onAddUnplaced && (
        <button
          type="button"
          data-pin-add-unplaced=""
          onClick={onAddUnplaced}
          className="border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 text-sm"
        >
          <PlusIcon size={14} aria-hidden /> {t.pinsEdit.add}
        </button>
      )}
    </section>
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
  onEditPin,
}: {
  kind: PinKind;
  total: number;
  pins: Pin[];
  worldSlug: string;
  onEditPin?: ((pinId: string) => void) | undefined;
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
          <li key={pin.id} className="flex items-start gap-1 break-words">
            <div className="min-w-0 flex-1">
              <PinRow pin={pin} worldSlug={worldSlug} editing={onEditPin !== undefined} />
            </div>
            {onEditPin && (
              <button
                type="button"
                data-pin-edit={pin.id}
                aria-label={t.pinsEdit.editPin(pinName(pin))}
                title={t.pinsEdit.edit}
                onClick={() => onEditPin(pin.id)}
                className="border-wiki-border hover:bg-wiki-canvas rounded-wiki shrink-0 border p-1"
              >
                <PencilSimpleIcon size={12} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cómo se llama un pin en la lista: su etiqueta, o a donde lleva, o su tipo. */
function pinName(pin: Pin): string {
  const { target } = pin;
  return (
    pin.label ||
    pin.beast?.name ||
    (target.kind === "page" ? target.title : target.kind === "floor" ? target.floorName : "") ||
    t.pinKinds[pin.kind]
  );
}

function PinRow({ pin, worldSlug, editing }: { pin: Pin; worldSlug: string; editing: boolean }) {
  const { target } = pin;
  const text = pinName(pin);
  return (
    <>
      {/* En edición el nombre es texto: un enlace sacaría al GM de la pantalla con un formulario abierto */}
      {editing ? (
        text
      ) : target.kind === "page" ? (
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
      {canRollTrap(pin) && (
        <p className="text-wiki-muted text-xs">
          {t.sheet.trap(pin.trap.target, pin.trap.damageDice)}
        </p>
      )}
      {pin.notes && <p className="text-wiki-muted text-xs whitespace-pre-wrap">{pin.notes}</p>}
    </>
  );
}
