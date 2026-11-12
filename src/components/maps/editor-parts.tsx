"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import { es } from "@/i18n/es";
import type { EditTarget } from "@/lib/image-edit/targets";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import { revertImageEdit } from "@/server/actions/image-edit";

// Piezas compartidas del modo edición del GM (F8b): cómo se corre una acción del servidor (error en
// español, refresco de la pantalla) y el selector de quién ve un mapa, una capa o un pin.

/** Lo que devuelven las acciones de `src/server/actions/maps.ts`. */
export type ActionOutcome = { ok: boolean; error: string | null };

/**
 * Corre acciones del servidor una a una: guarda el error para mostrarlo, refresca la pantalla si salió
 * bien y devuelve si salió bien. Una excepción (red caída…) se traduce a un error genérico.
 */
export function useEditorRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<ActionOutcome>): Promise<boolean> => {
    setError(null);
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? es.maps.errors.generic);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError(es.maps.errors.generic);
      return false;
    } finally {
      setPending(false);
    }
  };

  return { run, error, setError, pending };
}

/** «Volver a la original» (F9a) con la forma de las demás acciones del modo edición (`useEditorRun().run` refresca). */
export async function revertToOriginal(input: {
  worldId: string;
  target: EditTarget;
  currentAssetId: string;
}): Promise<ActionOutcome> {
  const result = await revertImageEdit(input);
  return result.ok ? { ok: true, error: null } : { ok: false, error: result.error };
}

export function ErrorLine({ message }: { message: string | null }) {
  return (
    <p role="alert" className="text-wiki-danger text-xs empty:hidden">
      {message}
    </p>
  );
}

/**
 * «¿Quién lo ve?» con guardado al momento. Muestra enseguida lo elegido; si el servidor lo rechaza,
 * vuelve a lo guardado y muestra el error. `key` con el valor guardado reinicia el estado al refrescar.
 */
export function AudienceField({
  value,
  groups,
  inheritLabel,
  save,
}: {
  value: VisibilityValue;
  groups: AudienceGroups;
  inheritLabel: string;
  save: (value: VisibilityValue) => Promise<ActionOutcome>;
}) {
  const [shown, setShown] = useState(value);
  const { run, error } = useEditorRun();
  return (
    <div className="flex flex-col gap-1">
      <VisibilityPicker
        value={shown}
        groups={groups}
        inheritLabel={inheritLabel}
        onChange={async (next) => {
          setShown(next);
          const saved = await run(() => save(next));
          if (!saved) setShown(value);
        }}
      />
      <ErrorLine message={error} />
    </div>
  );
}
