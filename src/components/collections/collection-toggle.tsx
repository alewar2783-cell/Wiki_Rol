"use client";

import { TableIcon } from "@/components/icons/table";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { makeCollection, removeCollection } from "@/server/actions/collections";

// Herramientas del GM: convertir una carpeta en colección (DB-01) o dejar de serlo.
export function CollectionToggle({
  worldId,
  pageId,
  collectionId,
}: {
  worldId: string;
  pageId: string;
  collectionId: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<{ error: string | null }>) =>
    startTransition(async () => setError((await action()).error));

  return (
    <div className="flex flex-col gap-1">
      {collectionId ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(es.collections.removeCollectionConfirm)) {
              run(() => removeCollection(collectionId));
            }
          }}
          className="text-wiki-danger flex items-center gap-1 self-start text-xs hover:underline"
        >
          <TableIcon size={12} /> {es.collections.removeCollection}
        </button>
      ) : (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => makeCollection(worldId, pageId))}
            className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
          >
            <TableIcon size={14} /> {es.collections.makeCollection}
          </button>
          <p className="text-wiki-muted text-xs">{es.collections.makeCollectionHint}</p>
        </>
      )}
      {error && <p className="text-wiki-danger text-xs">{error}</p>}
    </div>
  );
}
