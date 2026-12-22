"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  applyPresetToTab,
  inheritFromBase,
  initialDraft,
  isDirty,
  rebaseOnWorld,
  setField,
} from "@/lib/theme/editor-model";
import type { ThemePreset } from "@/lib/theme/presets";
import type { ColorKey, Theme, ThemeDiff, ThemeGroup } from "@/lib/theme/schema";
import { exportTheme, importTheme } from "@/lib/theme/transfer";
import { saveTheme } from "@/server/actions/theme";
import { BackgroundControl } from "./background-control";
import { ColorControls } from "./color-controls";
import { ContrastWarnings } from "./contrast-warnings";
import { FontControls } from "./font-controls";
import type { Inheritance } from "./inherit-mark";
import { PresetPicker } from "./preset-picker";
import { ShapeControls } from "./shape-controls";
import { ThemePreview } from "./theme-preview";

// El editor de temas (Ajustes → Temas): una pestaña para el mundo y una por campaña. Cada pestaña tiene su propio borrador;
// la vista previa se actualiza al instante y nada se guarda hasta apretar «Guardar».

type CampaignTab = { id: string; name: string; diff: ThemeDiff };
type Notice = { kind: "ok" | "error"; text: string } | null;

const WORLD = "world";

export function ThemeEditor({
  worldId,
  worldSlug,
  base,
  campaigns,
  initialTab = null,
}: {
  worldId: string;
  worldSlug: string;
  base: Theme;
  campaigns: CampaignTab[];
  initialTab?: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<string>(
    initialTab && campaigns.some((campaign) => campaign.id === initialTab) ? initialTab : WORLD,
  );
  const [saved, setSaved] = useState<Record<string, Theme>>(() => ({
    [WORLD]: base,
    ...Object.fromEntries(
      campaigns.map((campaign) => [campaign.id, initialDraft(base, campaign.diff)]),
    ),
  }));
  const [drafts, setDrafts] = useState<Record<string, Theme>>(saved);
  const [presets, setPresets] = useState<Record<string, string | null>>({});
  const [notice, setNotice] = useState<Notice>(null);

  const worldTheme = saved[WORLD] ?? base;
  const draft = drafts[tab] ?? worldTheme;
  const savedTab = saved[tab] ?? worldTheme;
  const isCampaign = tab !== WORLD;
  const dirty = isDirty(savedTab, draft);

  const change = (next: Theme) => {
    setDrafts((all) => ({ ...all, [tab]: next }));
    setNotice(null);
  };
  const edit = (group: ThemeGroup, key: string, value: unknown) =>
    change(setField(draft, group, key, value));

  const inheritance: Inheritance = isCampaign
    ? {
        isInherited: (group, key) =>
          (draft[group] as Record<string, unknown>)[key] ===
          (worldTheme[group] as Record<string, unknown>)[key],
        onInherit: (group, key) => change(inheritFromBase(worldTheme, draft, group, key)),
      }
    : null;

  const applyPreset = (preset: ThemePreset) => {
    change(applyPresetToTab(preset, draft));
    setPresets((all) => ({ ...all, [tab]: preset.id }));
  };

  const save = () => {
    setNotice(null);
    startTransition(async () => {
      const outcome = await saveTheme({
        worldSlug,
        campaignId: isCampaign ? tab : null,
        theme: draft,
        preset: presets[tab] ?? null,
      });
      if (!outcome.ok) {
        setNotice({ kind: "error", text: outcome.error });
        return;
      }
      if (!isCampaign) {
        // Si cambió el mundo, lo que cada campaña hereda cambia: se vuelve a poner encima de él lo que ella cambió
        const rebase = (all: Record<string, Theme>, from: Theme) =>
          Object.fromEntries(
            Object.entries(all).map(([key, theme]) => [
              key,
              key === WORLD ? theme : rebaseOnWorld(from, draft, theme),
            ]),
          );
        setSaved((all) => ({ ...rebase(all, worldTheme), [WORLD]: draft }));
        setDrafts((all) => ({ ...rebase(all, worldTheme), [WORLD]: draft }));
      } else {
        setSaved((all) => ({ ...all, [tab]: draft }));
      }
      setNotice({ kind: "ok", text: es.theme.actions.saved });
      router.refresh();
    });
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportTheme(draft)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `tema-${worldSlug}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const result = importTheme(await file.text());
    if (!result.ok) {
      setNotice({ kind: "error", text: result.error });
      return;
    }
    // El archivo no trae imagen de fondo: se conserva la que ya tenía la pestaña
    change({
      ...result.theme,
      background: { ...result.theme.background, assetId: draft.background.assetId },
    });
  };

  const tabs: { key: string; label: string }[] = [
    { key: WORLD, label: es.theme.tabs.world },
    ...campaigns.map((campaign) => ({ key: campaign.id, label: campaign.name })),
  ];

  return (
    <div data-testid="theme-editor" className="flex flex-col gap-4">
      <p className="text-wiki-muted pane-sm:hidden text-sm">{es.theme.desktopOnly}</p>
      {/* (en la ventana de Ajustes el contenido mide unos 33rem: el corte tiene que quedar por debajo) */}
      <div className="hidden flex-col gap-4 pane-sm:flex">
        <p className="text-wiki-muted text-sm">{es.theme.intro}</p>

        <div role="tablist" aria-label={es.theme.tabs.label} className="flex flex-wrap gap-1">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={item.key === tab}
              onClick={() => {
                setTab(item.key);
                setNotice(null);
              }}
              className={`rounded-wiki border px-3 py-1 text-sm ${
                item.key === tab
                  ? "border-wiki-accent text-wiki-accent font-semibold"
                  : "border-wiki-border hover:bg-wiki-hover"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
          <div className="flex flex-col gap-5">
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">{es.theme.groups.presets}</h3>
              <PresetPicker onApply={applyPreset} />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">{es.theme.groups.fonts}</h3>
              <FontControls
                fonts={draft.fonts}
                onChange={(field, value) => edit("fonts", field, value)}
                inheritance={inheritance}
              />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">{es.theme.groups.shape}</h3>
              <ShapeControls
                shape={draft.shape}
                onChange={(field, value) => edit("shape", field, value)}
                inheritance={inheritance}
              />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">{es.theme.groups.background}</h3>
              <BackgroundControl
                worldId={worldId}
                worldSlug={worldSlug}
                background={draft.background}
                onChange={(field, value) => edit("background", field, value)}
                inheritance={inheritance}
              />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="font-bold">{es.theme.title}</h3>
              <ColorControls
                colors={draft.colors}
                onChange={(key: ColorKey, value) => edit("colors", key, value)}
                inheritance={inheritance}
              />
            </section>
          </div>

          <div className="sticky top-4 flex h-fit flex-col gap-3">
            <ThemePreview theme={draft} worldSlug={worldSlug} />
            <ContrastWarnings colors={draft.colors} />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={save}
                disabled={pending || !dirty}
                className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
              >
                {pending ? es.theme.actions.saving : es.theme.actions.save}
              </button>
              <button
                type="button"
                onClick={() => change(savedTab)}
                disabled={pending || !dirty}
                className="border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm disabled:opacity-50"
              >
                {es.theme.actions.reset}
              </button>
              <button
                type="button"
                onClick={download}
                className="border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm"
              >
                {es.theme.actions.export}
              </button>
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm"
              >
                {es.theme.actions.import}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                aria-label={es.theme.actions.import}
                tabIndex={-1}
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  await importFile(file);
                }}
              />
              {isCampaign && (
                <button
                  type="button"
                  onClick={() => change(worldTheme)}
                  className="text-wiki-link text-sm hover:underline"
                >
                  {es.theme.inheritAll}
                </button>
              )}
            </div>
            {notice && (
              <p
                role={notice.kind === "error" ? "alert" : "status"}
                className={
                  notice.kind === "error" ? "text-wiki-danger text-sm" : "text-wiki-success text-sm"
                }
              >
                {notice.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
