"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { onTabKeys } from "@/lib/tab-keys";

export type TabImage = {
  id: string;
  label: string;
  url: string | null;
  caption: string | null;
};

// Pestañas de imagen de la Infobox (PG-03): "Joven / Adulto", "Fase 1 / Fase 2"…
export function ImageTabs({ tabs }: { tabs: TabImage[] }) {
  const [active, setActive] = useState(0);
  const current = tabs[Math.min(active, tabs.length - 1)];
  if (!current) return null;

  return (
    <div className="flex flex-col gap-2">
      {tabs.length > 1 && (
        <div
          role="tablist"
          aria-label={es.infobox.imageTabs}
          onKeyDown={onTabKeys}
          className="flex flex-wrap gap-1"
        >
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tab.id === current.id}
              onClick={() => setActive(index)}
              className={`rounded-wiki px-2 py-0.5 text-xs ${
                tab.id === current.id
                  ? "bg-wiki-accent text-wiki-bg font-bold"
                  : "bg-wiki-canvas text-wiki-muted hover:text-wiki-text"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
      {current.url && (
        <figure className="flex flex-col gap-1">
          {/* URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.url}
            alt={current.caption ?? current.label}
            className="rounded-wiki w-full"
          />
          {current.caption && (
            <figcaption className="text-wiki-muted text-center text-xs">
              {current.caption}
            </figcaption>
          )}
        </figure>
      )}
    </div>
  );
}
