"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SwordIcon } from "@/components/icons/sword";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { esBestiary } from "@/i18n/bestiary";
import { sendHandoff } from "@/lib/combat/handoff";
import type { PlayState } from "@/lib/dungeons/play-types";
import type { Pin } from "@/lib/dungeons/types";
import { loadRoomForSimulator } from "@/server/actions/dungeon-fight";

const t = esDungeons.fight;

/** Pelear con los enemigos de la sala que siguen en pie: de verdad, o una prueba en el Simulador. */
export function RoomFight({
  worldSlug,
  roomId,
  pins,
  states,
  canFight,
}: {
  worldSlug: string;
  roomId: string;
  /** Los pines de esta sala. */
  pins: readonly Pin[];
  states: PlayState["pins"];
  /** Hay una partida en curso con la que pelear. */
  canFight: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enemies = pins.filter((pin) => pin.kind === "enemy");
  if (enemies.length === 0) return null;
  const left = enemies
    .filter((pin) => !states[pin.id]?.resolved)
    .reduce((sum, pin) => sum + pin.quantity, 0);
  if (left === 0) return <p className="text-wiki-muted text-sm">{t.cleared}</p>;

  const simulate = async () => {
    setBusy(true);
    setError(null);
    const read = await loadRoomForSimulator({ worldSlug, roomId }).catch(() => null);
    setBusy(false);
    if (!read?.ok) return setError(read?.error ?? esDungeons.errors.failed);
    if (read.entries.length === 0) return setError(t.noBeasts);
    const { worldId, entries } = read;
    const sideName = esBestiary.simulate.sideName;
    if (!sendHandoff(worldId, { replace: false, sideName, entries })) {
      return setError(esBestiary.simulate.failed);
    }
    router.push(`/w/${worldSlug}/simulador`);
  };

  return (
    <section data-room-fight="" className="flex flex-col gap-2">
      {canFight && (
        <Link
          href={`/w/${worldSlug}/combate?sala=${roomId}`}
          className="btn btn-primary max-md:h-11"
        >
          <SwordIcon size={16} aria-hidden /> {t.start(left)}
        </Link>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void simulate()}
        className="btn max-md:h-11"
      >
        {busy ? es.panel.loading : t.simulate}
      </button>
      {!canFight && <p className="text-wiki-muted text-xs">{t.noPlaythrough}</p>}
      <p role="alert" className="text-wiki-danger text-sm empty:hidden">
        {error}
      </p>
    </section>
  );
}
