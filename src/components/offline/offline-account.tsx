"use client";

import { useEffect } from "react";
import { claimDevice } from "@/lib/offline/sync";

/** Avisa quién está usando la app: si las páginas guardadas en este dispositivo son de otra cuenta, se borran (T4). */
export function OfflineAccount({ account }: { account: string }) {
  useEffect(() => {
    claimDevice(account).catch(() => {});
  }, [account]);
  return null;
}
