"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PauseIcon } from "@/components/icons/pause";
import { PlayIcon } from "@/components/icons/play";
import { SpeakerHighIcon } from "@/components/icons/speaker-high";
import { StopFillIcon } from "@/components/icons/stop-fill";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { musicScope } from "@/lib/music/saved";
import { useMusicStore } from "@/stores/music";
import { VolumeSlider } from "./parts";

const t = es.music;

/**
 * La música que suena, debajo de cualquier pantalla del mundo. Vive en el marco (que no se desmonta al navegar): por eso
 * la música sigue al cambiar de pantalla, y se apaga al salir del mundo.
 */
export function MusicBar({ worldSlug, userId }: { worldSlug: string; userId: string }) {
  const scope = musicScope(userId, worldSlug);
  useEffect(() => {
    const { open, leave } = useMusicStore.getState();
    open(scope);
    return leave;
  }, [scope]);

  const mix = useMusicStore((state) => state.mix);
  const scenes = useMusicStore((state) => state.scenes);
  const sceneId = useMusicStore((state) => state.sceneId);
  const paused = useMusicStore((state) => state.paused);
  const master = useMusicStore((state) => state.master);
  const on = mix.length > 0;
  // El reproductor de las páginas flota abajo: se corre para no quedar encima de esta barra
  useEffect(() => {
    if (!on) return;
    document.documentElement.style.setProperty("--music-bar", "4rem");
    return () => void document.documentElement.style.removeProperty("--music-bar");
  }, [on]);
  if (!on) return null;

  const { togglePause, stopAll, playScene, setMaster } = useMusicStore.getState();
  const name =
    scenes.find((one) => one.id === sceneId)?.name ?? t.bar.mix(mix[0]?.name ?? "", mix.length - 1);
  return (
    <section
      aria-label={t.bar.label}
      className="bg-wiki-glass-strong border-wiki-glass-line md:rounded-wiki flex h-14 shrink-0 items-center gap-1.5 border-t px-2 md:mx-2 md:mb-2 md:gap-2.5 md:border md:px-3"
    >
      <button
        type="button"
        aria-label={paused ? t.bar.resume : t.bar.pause}
        title={paused ? t.bar.resume : t.bar.pause}
        onClick={togglePause}
        className="btn btn-primary size-11 shrink-0 rounded-full p-0! md:size-10"
      >
        {paused ? <PlayIcon size={20} /> : <PauseIcon size={20} />}
      </button>
      <Link
        href={`/w/${worldSlug}/musica`}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded px-1.5"
      >
        <b className="block truncate text-sm leading-tight">{name}</b>
        <small className="text-wiki-muted block truncate text-xs">
          {paused ? t.bar.paused : t.bar.onlyYou}
        </small>
      </Link>
      <select
        aria-label={t.bar.change}
        value={sceneId ?? ""}
        onChange={(event) => event.target.value && playScene(event.target.value)}
        className="border-wiki-glass-line bg-wiki-control rounded-wiki h-11 w-24 min-w-0 border px-2 text-sm md:h-9 md:w-48"
      >
        <option value="">{t.bar.change}</option>
        {scenes.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </select>
      <span className="hidden items-center gap-2 md:flex">
        <SpeakerHighIcon size={18} className="text-wiki-muted" />
        <VolumeSlider value={master} label={t.bar.volume} onChange={setMaster} className="w-36" />
      </span>
      <IconButton icon={StopFillIcon} label={t.bar.stop} iconSize={16} onClick={stopAll} />
    </section>
  );
}
