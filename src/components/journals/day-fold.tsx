"use client";

import { DayActions } from "./day-tools";
import type { ReactNode } from "react";
import { Fold } from "./notebook-context";

/** Un día dentro de una sección que se está leyendo (vistas por sección). */
export function SectionDayFold({
  sectionId,
  dayKey,
  title,
  searchText,
  children,
}: {
  sectionId: string;
  dayKey: string;
  title: string;
  searchText: string;
  children: ReactNode;
}) {
  return (
    <Fold
      foldKey={`day:${sectionId}:${dayKey}`}
      anchorId={`b-${dayKey}`}
      title={title}
      searchText={searchText}
      actions={<DayActions sectionId={sectionId} dayKey={dayKey} />}
    >
      {children}
    </Fold>
  );
}
