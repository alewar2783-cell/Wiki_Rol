"use client";

import { useEffect } from "react";
import { loadSync } from "@/lib/offline/load";

/**
 * Avisa quién está usando la app: si lo guardado en este dispositivo es de otra cuenta, se borra (T4). Si es suyo, lo pone al
 * día: tras cerrar y volver a abrir la sesión no hay nada bajado.
 */
export function OfflineAccount({ account }: { account: string }) {
  useEffect(() => {
    loadSync()
      .then(async (sync) => {
        await sync?.claimDevice(account);
        await sync?.syncOffline();
      })
      .catch(() => {});
  }, [account]);
  return null;
}
