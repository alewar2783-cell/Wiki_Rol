"use client";

import { useRef } from "react";
import { es } from "@/i18n/es";
import { setViewAs } from "@/server/actions/view-as";

type Props = {
  worldId: string;
  options: { id: string; label: string }[];
  currentId: string | null;
};

// "Ver como…" (ROLE-08): el GM elige un personaje en una partida y ve la wiki como él.
export function ViewAsSwitcher({ worldId, options, currentId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  if (options.length === 0) return null;

  return (
    <form ref={formRef} action={setViewAs} className="hidden sm:block">
      <input type="hidden" name="worldId" value={worldId} />
      <label className="sr-only" htmlFor="view-as">
        {es.viewAs.label}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={currentId ?? "gm"}
        id="view-as"
        name="participationId"
        defaultValue={currentId ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className={`max-w-56 truncate rounded-full border px-3 py-1 text-sm ${
          currentId
            ? "border-[var(--vis-custom)] bg-wiki-canvas text-[var(--vis-custom)]"
            : "border-wiki-border bg-wiki-canvas text-wiki-muted"
        }`}
      >
        <option value="">👁 {es.viewAs.asGm}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            👁 {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
