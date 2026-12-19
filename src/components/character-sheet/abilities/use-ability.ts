"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useCallback, useRef, useState, useTransition } from "react";
import { undoAbilityUse, activateAbility } from "@/server/actions/abilities";

// Usar una habilidad desde cualquier lugar de la ficha: un solo flujo para la lista, el panel y el HUD.
// Un uso a la vez (un doble toque no usa dos veces); si la base pide confirmar, se abre el diálogo.

export type UseNotice = { ok: boolean; text: string };

export function useAbilityUse({
  worldSlug,
  sheetId,
  maxes,
}: {
  worldSlug: string;
  sheetId: string;
  /** El máximo calculado de cada recurso (con fórmulas y efectos). */
  maxes: Record<string, number>;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState<UseNotice | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [, startTransition] = useTransition();
  const busy = useRef(false);

  const run = useCallback(
    (id: string, confirmed: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setPendingId(id);
      setNotice(null);
      startTransition(async () => {
        const outcome = await activateAbility({ worldSlug, id, confirm: confirmed, maxes });
        busy.current = false;
        setPendingId(null);
        if (outcome.ok) {
          setNotice({ ok: true, text: outcome.message });
          router.refresh();
        } else if ("confirm" in outcome) {
          setConfirm({ id, message: outcome.message });
        } else {
          setNotice({ ok: false, text: outcome.error });
        }
      });
    },
    [maxes, router, worldSlug],
  );

  const undo = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setUndoing(true);
    setNotice(null);
    startTransition(async () => {
      const outcome = await undoAbilityUse({ worldSlug, sheetId });
      busy.current = false;
      setUndoing(false);
      if (outcome.ok) {
        setNotice({ ok: true, text: outcome.message });
        router.refresh();
      } else if (!("confirm" in outcome)) {
        setNotice({ ok: false, text: outcome.error });
      }
    });
  }, [router, sheetId, worldSlug]);

  return {
    /** Ids de lo que se está usando ahora (uno a la vez). */
    pendingId,
    busy: pendingId !== null || undoing,
    undoing,
    use: (id: string) => run(id, false),
    confirm,
    confirmUse: () => {
      const pending = confirm;
      setConfirm(null);
      if (pending) run(pending.id, true);
    },
    cancelUse: () => setConfirm(null),
    undo,
    notice,
    dismissNotice: () => setNotice(null),
  };
}

export type AbilityUse = ReturnType<typeof useAbilityUse>;
