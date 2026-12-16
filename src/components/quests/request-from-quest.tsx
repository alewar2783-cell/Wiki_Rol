"use client";

import { RequestInfo } from "@/components/requests/request-info";

/**
 * «Solicitar información» desde el «???» de una misión del diario (F11d). Sube la partida y la misión del propio
 * diario; la base resuelve a qué página apunta y responde igual si la misión no existe o no se ve.
 */
export function RequestFromQuest({
  worldSlug,
  playthroughId,
  quest,
  journalEntries,
}: {
  worldSlug: string;
  playthroughId: string;
  quest: { id: string; title: string };
  journalEntries: { id: string; title: string }[];
}) {
  return (
    <RequestInfo
      // cada misión empieza con su formulario vacío
      key={`${playthroughId}:${quest.id}`}
      worldSlug={worldSlug}
      quest={{ playthroughId, ...quest }}
      journalEntries={journalEntries}
    />
  );
}
