import { draftOfPin, emptyDraft, normalizeDraft, type PinFields } from "@/lib/dungeons/pin-draft";
import type { Pin } from "@/lib/dungeons/types";
import { PinForm } from "./pin-form";

/** El formulario de pin abierto: uno nuevo (con su lugar en la sala, o sin lugar fijo) o uno existente. */
export type PinEditor =
  | { mode: "new"; roomId: string; dx: number | null; dy: number | null }
  | { mode: "edit"; pinId: string };

type Props = {
  editor: PinEditor;
  /** La sala donde cae el pin (ya comprobada: todavía existe). */
  roomId: string;
  /** El pin que se edita (`null` si es nuevo). */
  pin: Pin | null;
  worldSlug: string;
  withBeasts?: boolean | undefined;
  /** Los otros pisos de la mazmorra, para el destino de una escalera. */
  otherFloors: { id: string; name: string }[];
  pending: boolean;
  onSave: (editor: PinEditor, roomId: string, fields: PinFields) => Promise<boolean>;
  onDelete: (pinId: string) => void;
  onCancel: () => void;
};

// El formulario de pin del panel lateral: arma el borrador y el lugar a partir de lo que se abrió.
export function PinEditorPanel({
  editor,
  roomId,
  pin,
  worldSlug,
  withBeasts,
  otherFloors,
  pending,
  onSave,
  onDelete,
  onCancel,
}: Props) {
  return (
    <PinForm
      key={editor.mode === "edit" ? editor.pinId : `${editor.roomId}:${editor.dx}:${editor.dy}`}
      worldSlug={worldSlug}
      withBeasts={withBeasts}
      floors={otherFloors}
      initial={pin ? normalizeDraft(draftOfPin(pin), otherFloors) : emptyDraft()}
      place={
        pin
          ? { dx: pin.dx, dy: pin.dy }
          : editor.mode === "new"
            ? { dx: editor.dx, dy: editor.dy }
            : { dx: null, dy: null }
      }
      isNew={editor.mode === "new"}
      pending={pending}
      onSave={(fields) => onSave(editor, roomId, fields)}
      onDelete={() => pin && onDelete(pin.id)}
      onCancel={onCancel}
    />
  );
}
