"use client";

import { useRouter } from "next/navigation";
import { lazy, Suspense, useEffect, useState } from "react";
import { loadSync } from "@/lib/offline/load";
import { UNSENT_EVENT, type UnsentDetail } from "@/lib/offline/policy";

const UnsentNotice = lazy(() => import("./unsent-notice"));

/**
 * Avisa quién está usando la app: si lo guardado en este dispositivo es de otra cuenta, se borra (T4). Si es suyo, envía lo
 * que escribió sin conexión (T6b) y las tiradas (T6d), y lo pone al día: tras cerrar y volver a abrir la sesión no hay nada bajado. Los cambios de
 * la ficha no se envían solos (T6c): avisa que hay una lista para confirmar.
 */
export function OfflineAccount({ account, notice = true }: { account: string; notice?: boolean }) {
  const router = useRouter();
  const [refused, setRefused] = useState(0);
  const [waiting, setWaiting] = useState({ changes: 0, rolls: 0 });
  useEffect(() => {
    const onSend = (event: Event) => {
      const { sent, refused } = (event as CustomEvent<UnsentDetail>).detail;
      if (sent > 0) router.refresh(); // el diario que se está viendo es de antes de enviarlo
      setRefused(refused);
    };
    window.addEventListener(UNSENT_EVENT, onSend);
    loadSync()
      .then((sync) => sync?.arrive(account, setWaiting))
      .catch(() => {});
    return () => window.removeEventListener(UNSENT_EVENT, onSend);
  }, [account, router]);
  if (!notice || refused + waiting.changes + waiting.rolls === 0) return null;
  return (
    <Suspense>
      <UnsentNotice
        refused={refused}
        changes={waiting.changes}
        rolls={waiting.rolls}
        onClose={() => {
          setRefused(0);
          setWaiting({ changes: 0, rolls: 0 });
        }}
      />
    </Suspense>
  );
}
