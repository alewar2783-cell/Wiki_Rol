"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { BeerSteinIcon } from "@/components/icons/beer-stein";
import { BellIcon } from "@/components/icons/bell";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { DoorIcon } from "@/components/icons/door";
import { FloppyDiskIcon } from "@/components/icons/floppy-disk";
import { HeartbeatIcon } from "@/components/icons/heartbeat";
import type { IconComponent } from "@/components/icons/icon";
import { LightningIcon } from "@/components/icons/lightning";
import { MountainsIcon } from "@/components/icons/mountains";
import { MusicNotesIcon } from "@/components/icons/music-notes";
import { PathIcon } from "@/components/icons/path";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { PlusIcon } from "@/components/icons/plus";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SpeakerHighIcon } from "@/components/icons/speaker-high";
import { SwordIcon } from "@/components/icons/sword";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { useWorkspace } from "@/components/panels/workspace";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { FADES, SCENE_NAME_MAX, sceneChanged } from "@/lib/music/saved";
import { EFFECTS, type EffectKey } from "@/lib/music/tracks";
import { useMusicStore } from "@/stores/music";
import { Library } from "./library";
import { FreeCredit, VolumeSlider } from "./parts";

const t = es.music;
type Tab = "scenes" | "library" | "effects";
const TABS: Tab[] = ["scenes", "library", "effects"];
const NOTICE_MS = 5000;

const EFFECT_ICONS: Record<EffectKey, IconComponent> = {
  thunder: LightningIcon,
  swords: SwordIcon,
  bell: BellIcon,
  door: DoorIcon,
  roar: PawPrintIcon,
  dice: DiceFiveIcon,
  heartbeat: HeartbeatIcon,
  spell: SparkleIcon,
};
const SCENE_ICONS: Record<string, IconComponent> = {
  inn: BeerSteinIcon,
  ambush: SwordIcon,
  depths: MountainsIcon,
  travel: PathIcon,
};
const card = "wiki-glass flex min-w-0 flex-col gap-3 p-3 md:p-4";

/** La pantalla de Música: escenas, mezcla, biblioteca y efectos. En el celular, de a una pestaña. */
export function MusicScreen() {
  const ready = useMusicStore((state) => state.scope !== null);
  const [tab, setTab] = useState<Tab>("scenes");
  const show = (one: Tab) => (tab === one ? "" : "hidden pane-lg:flex");
  if (!ready) return <p className="text-wiki-muted">{es.panel.loading}</p>;
  return (
    <div className="flex flex-col gap-2 pb-20 md:pb-0">
      <Notice />
      <div
        role="group"
        aria-label={t.title}
        className="border-wiki-glass-line pane-lg:hidden grid grid-cols-3 gap-1 rounded-xl border p-1"
      >
        {TABS.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={tab === one}
            onClick={() => setTab(one)}
            className={`min-h-11 rounded-lg text-sm font-bold ${tab === one ? "bg-wiki-selected text-wiki-text" : "text-wiki-muted"}`}
          >
            {t.tabs[one]}
          </button>
        ))}
      </div>
      <div className="pane-lg:grid-cols-[minmax(16rem,21rem)_minmax(0,1fr)] grid grid-cols-[minmax(0,1fr)] items-start gap-2">
        <section
          className={`${card} pane-lg:h-[max(26rem,calc(100dvh-11.75rem-var(--music-bar,0px)))] ${show("library")}`}
        >
          <Library />
        </section>
        <div className="flex min-w-0 flex-col gap-2">
          <Scenes className={show("scenes")} />
          <Mix className={show("scenes")} />
          <Effects className={show("effects")} />
        </div>
      </div>
    </div>
  );
}

function Notice() {
  const notice = useMusicStore((state) => state.notice);
  const [seen, setSeen] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setSeen(notice.seq), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return (
    <div role="status">
      {notice && notice.seq !== seen && (
        <p className="border-wiki-glass-line-strong bg-wiki-control rounded-xl border px-3 py-2 text-sm">
          {notice.text}
        </p>
      )}
    </div>
  );
}

function Scenes({ className }: { className: string }) {
  const scenes = useMusicStore((state) => state.scenes);
  const sceneId = useMusicStore((state) => state.sceneId);
  const fade = useMusicStore((state) => state.fade);
  const { playScene, setFade } = useMusicStore.getState();
  return (
    <section className={`${card} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t.scenes.title}</h2>
        <label className="text-wiki-muted flex items-center gap-2 text-[13px]">
          {t.scenes.fade}
          <select
            value={fade}
            onChange={(event) => setFade(Number(event.target.value))}
            className="border-wiki-glass-line bg-wiki-control text-wiki-text rounded-wiki h-11 border px-2 md:h-8"
          >
            {FADES.map((seconds) => (
              <option key={seconds} value={seconds}>
                {t.scenes.seconds(seconds)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {scenes.length === 0 && <p className="text-wiki-muted text-sm">{t.scenes.none}</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">
        {scenes.map((scene) => {
          const on = scene.id === sceneId;
          const Icon = SCENE_ICONS[scene.id] ?? MusicNotesIcon;
          return (
            <button
              key={scene.id}
              type="button"
              aria-pressed={on}
              onClick={() => playScene(scene.id)}
              className={`flex min-h-18 items-center gap-3 rounded-2xl border p-3 text-left ${on ? "border-wiki-accent bg-[color-mix(in_srgb,var(--wiki-accent)_14%,transparent)]" : "border-wiki-glass-line bg-wiki-control hover:border-(--wiki-focus)"}`}
            >
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-wiki-accent text-wiki-bg" : "bg-wiki-selected"}`}
              >
                <Icon size={21} />
              </span>
              <span className="min-w-0">
                <b className="block leading-tight break-words">{scene.name}</b>
                <small className="text-wiki-muted line-clamp-2 text-xs">
                  {on ? t.scenes.playing : scene.tracks.map((one) => one.name).join(", ")}
                </small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Mix({ className }: { className: string }) {
  const mix = useMusicStore((state) => state.mix);
  const waiting = useMusicStore((state) => state.waiting);
  const failed = useMusicStore((state) => state.failed);
  const loading = useMusicStore((state) => state.loading);
  const master = useMusicStore((state) => state.master);
  const scene = useMusicStore((state) => state.scenes.find((one) => one.id === state.sceneId));
  const { toggleTrack, setTrackVolume, setMaster, updateScene, deleteScene, createScene } =
    useMusicStore.getState();
  const [asking, setAsking] = useState<"name" | "delete" | null>(null);

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (!name) return;
    createScene(name);
    setAsking(null);
  };
  const on = mix.length > 0;
  return (
    <section className={`${card} ${className}`}>
      <div className="flex min-h-9 flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold">{t.mix.title}</h2>
        {scene && (
          <IconButton
            icon={TrashIcon}
            label={t.mix.remove(scene.name)}
            onClick={() => setAsking("delete")}
          />
        )}
        {on && scene && sceneChanged(scene, [...mix, ...waiting]) && (
          <button type="button" onClick={updateScene} className="btn btn-sm min-h-11 md:min-h-0">
            <FloppyDiskIcon size={16} />
            {t.mix.update}
          </button>
        )}
        {on && (
          <button
            type="button"
            onClick={() => setAsking("name")}
            className="btn btn-sm min-h-11 md:min-h-0"
          >
            <PlusIcon size={16} />
            {t.mix.create}
          </button>
        )}
      </div>
      {asking === "name" && on && (
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <input
            name="name"
            autoFocus
            required
            maxLength={SCENE_NAME_MAX}
            autoComplete="off"
            aria-label={t.mix.name}
            placeholder={t.mix.example}
            className="border-wiki-glass-line bg-wiki-control rounded-wiki h-11 min-w-40 flex-1 border px-3 text-base md:h-9 md:text-sm"
          />
          <button type="submit" className="btn btn-primary min-h-11 md:min-h-0">
            {t.mix.save}
          </button>
          <button type="button" onClick={() => setAsking(null)} className="btn min-h-11 md:min-h-0">
            {t.mix.cancel}
          </button>
        </form>
      )}
      {asking === "delete" && scene && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="min-w-40 flex-1">{t.mix.confirm(scene.name)}</p>
          <button
            type="button"
            onClick={() => {
              deleteScene();
              setAsking(null);
            }}
            className="btn btn-danger min-h-11 md:min-h-0"
          >
            {t.mix.yes}
          </button>
          <button type="button" onClick={() => setAsking(null)} className="btn min-h-11 md:min-h-0">
            {t.mix.cancel}
          </button>
        </div>
      )}
      {on ? (
        <>
          <ul className="divide-wiki-line divide-y">
            {mix.map((track) => (
              <li
                key={track.id}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-1.5"
              >
                <span className="col-span-2 min-w-0 md:col-span-1">
                  <b className="block truncate text-sm">{track.name}</b>
                  <small className="text-wiki-muted block truncate text-xs">
                    {failed.has(track.id) ? (
                      <span className="text-wiki-danger">{t.mix.failed}</span>
                    ) : loading.has(track.id) ? (
                      t.mix.loading
                    ) : track.id.startsWith("web:") ? (
                      <FreeCredit />
                    ) : (
                      track.group
                    )}
                  </small>
                </span>
                <span className="order-last col-span-3 flex items-center gap-2 md:order-none md:col-span-1">
                  <VolumeSlider
                    value={track.volume}
                    label={t.mix.volumeOf(track.name)}
                    onChange={(volume) => setTrackVolume(track.id, volume)}
                    className="flex-1 md:w-44 md:flex-none"
                  />
                  <output className="w-7 text-right text-sm font-bold tabular-nums">
                    {Math.round(track.volume * 100)}
                  </output>
                </span>
                <IconButton
                  icon={XIcon}
                  iconSize={16}
                  label={t.mix.take(track.name)}
                  onClick={() => toggleTrack(track)}
                />
              </li>
            ))}
          </ul>
          {/* En la barra de abajo el volumen general no entra en un celular */}
          <label className="border-wiki-line flex items-center gap-2 border-t pt-1 text-sm md:hidden">
            <SpeakerHighIcon size={18} className="text-wiki-muted" />
            {t.bar.volume}
            <VolumeSlider
              value={master}
              label={t.bar.volume}
              onChange={setMaster}
              className="flex-1"
            />
          </label>
        </>
      ) : (
        <p className="text-wiki-muted py-4 text-center text-sm">{t.mix.empty}</p>
      )}
    </section>
  );
}

function Effects({ className }: { className: string }) {
  const root = useRef<HTMLElement>(null);
  const { state } = useWorkspace();
  const alone = state.side.length === 0;
  // Teclas 1 a 8. Con otra pantalla al lado (el combate también usa números) solo valen si se está usando esta
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const focus = document.activeElement;
      if (focus?.matches("input:not([type=range]), select, textarea, [contenteditable]")) return;
      if (!alone && !root.current?.contains(focus)) return;
      if (document.querySelector("[aria-modal=true]")) return;
      const key = EFFECTS[Number(event.key) - 1];
      if (key) useMusicStore.getState().effect(key);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [alone]);
  return (
    <section ref={root} className={`${card} ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{t.effects.title}</h2>
        <small className="text-wiki-muted hidden text-[13px] md:block">{t.effects.keys}</small>
      </div>
      <div className="pane-lg:grid-cols-4 grid grid-cols-2 gap-2">
        {EFFECTS.map((key, i) => {
          const Icon = EFFECT_ICONS[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => useMusicStore.getState().effect(key)}
              className="border-wiki-glass-line bg-wiki-control active:bg-wiki-selected pane-lg:h-18 relative flex h-22 flex-col items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold hover:border-(--wiki-focus)"
            >
              <Icon size={24} />
              {t.effects.names[key]}
              <kbd
                aria-hidden
                className="text-wiki-muted absolute top-1.5 right-2.5 hidden text-[11px] md:block"
              >
                {i + 1}
              </kbd>
            </button>
          );
        })}
      </div>
    </section>
  );
}
