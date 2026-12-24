"use client";

import { useEffect, useState } from "react";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { timeAgo } from "@/lib/page-mode";
import { type AtlasVersion, getAtlasVersions } from "@/server/actions/atlas";

const text = es.maps.atlas.edit;

/** Las últimas versiones de un mapa, para volver a una. */
export function VersionList({
  map,
  onRestore,
  onClose,
}: {
  map: { id: string; name: string };
  /** Devuelve el error, si lo hubo. */
  onRestore: (versionId: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<AtlasVersion[] | null>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    void getAtlasVersions(map.id)
      .catch(() => null)
      .then((list) => {
        if (!gone) setVersions(list);
      });
    return () => {
      gone = true;
    };
  }, [map.id]);

  const restore = async (versionId: string) => {
    if (!window.confirm(text.restoreAsk(map.name))) return;
    setBusy(true);
    const problem = await onRestore(versionId).catch(() => es.maps.errors.generic);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <section
      aria-label={text.versionsOf(map.name)}
      className="wiki-float bg-wiki-bg! rounded-wiki flex min-h-0 flex-col gap-2 p-3 text-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-bold break-words">{text.versionsOf(map.name)}</h2>
        <button
          type="button"
          aria-label={es.maps.atlas.close}
          onClick={onClose}
          className="btn btn-sm btn-quiet"
        >
          <XIcon size={14} aria-hidden />
        </button>
      </div>
      {versions === undefined && <p className="text-wiki-muted">{es.panel.loading}</p>}
      {versions === null && <p role="alert">{text.versionsFailed}</p>}
      {versions?.length === 0 && <p className="text-wiki-muted">{text.noVersions}</p>}
      {versions && versions.length > 0 && (
        <ul className="flex flex-col gap-1 overflow-y-auto">
          {versions.map((version) => (
            <li key={version.id} className="flex items-center justify-between gap-2">
              <span>
                {text.reasons[version.reason]}
                <span className="text-wiki-muted block text-xs">
                  {timeAgo(version.at) ?? text.justNow}
                </span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void restore(version.id)}
                className="btn btn-sm"
              >
                {text.restore}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>
    </section>
  );
}
