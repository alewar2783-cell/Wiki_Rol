"use client";

import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { es } from "@/i18n/es";
import { fieldDisplay, type SheetField, type SheetModule } from "@/lib/sheets/variables";
import { AddFieldForm } from "./add-field-form";
import { FieldTools, NumberBox, TextBox } from "./sheet-field";
import type { ModuleContext } from "./sheet-module";

// La identidad en pastillas compactas, como en el diseño aprobado: la etiqueta chica en mayúsculas y
// el valor al lado. Quien puede editar escribe directo en la pastilla (sin borde hasta pasar por
// encima); para renombrar, quitar o agregar campos está «Editar».

/** El campo que va como subtítulo en cursiva, debajo del nombre. */
export const EPITHET_KEY = "titulo";

const LEVEL_KEYS = new Set(["nivel", "level", "nv"]);

const bare =
  "border-wiki-border/0 hover:border-wiki-border focus:border-wiki-focus rounded-wiki min-w-[2ch] border bg-transparent px-0.5 [field-sizing:content]";

export function epithetOf(fields: readonly SheetField[]): string {
  const field = fields.find((one) => one.key === EPITHET_KEY && one.kind === "text");
  const text = typeof field?.value.text === "string" ? field.value.text.trim() : "";
  if (!text) return "";
  return /^[«"“]/.test(text) ? text : `«${text}»`;
}

export function IdentityChips({
  module,
  fields,
  context,
  playerName,
}: {
  module: SheetModule;
  fields: SheetField[];
  context: ModuleContext;
  playerName: string | null;
}) {
  const { canEdit, actions, variables } = context;
  const invalid = (id: string) => actions.onError(id, es.sheets.errors.invalid);
  const chip =
    "bg-wiki-glass border-wiki-glass-line rounded-wiki inline-flex max-w-full items-baseline gap-[7px] border px-2.5 py-1 text-[13.5px]";
  const tag = "text-wiki-muted text-[10.5px] font-bold tracking-[.08em] uppercase";
  // Lo que está sin escribir solo lo ve quien puede completarlo
  const shown = fields.filter((field) => {
    // El título ya se lee debajo del nombre: para cambiarlo está «Editar»
    if (field.key === EPITHET_KEY && epithetOf([field])) return false;
    if (canEdit && (field.kind === "text" || field.kind === "number")) return true;
    if (field.key === EPITHET_KEY) return false;
    if (field.kind === "text")
      return typeof field.value.text === "string" && field.value.text.trim() !== "";
    if (field.kind !== "number") return false;
    const display = fieldDisplay(field, variables);
    return display.kind !== "value" || display.text.trim() !== "";
  });
  return (
    <ul aria-label={es.sheets.hero.editHint} className="flex flex-wrap gap-1.5">
      {playerName && (
        <li className={chip}>
          <b className={tag}>{es.sheets.hero.playedBy}</b>
          {playerName}
        </li>
      )}
      {shown.map((field) => {
        const level = LEVEL_KEYS.has(field.key);
        const display = fieldDisplay(field, variables);
        const error = context.errors[field.id];
        let value;
        if (display.kind === "locked") {
          value = <LockSimpleIcon size={12} aria-label={es.sheets.locked} />;
        } else if (field.kind === "number") {
          value =
            canEdit && !field.formula ? (
              <NumberBox
                label={field.label}
                value={display.kind === "value" ? display.number : null}
                disabled={false}
                onCommit={(next) => actions.onChange(field.id, { number: next })}
                onInvalid={() => invalid(field.id)}
                className={`${bare} font-bold tabular-nums ${level ? "text-wiki-accent" : ""}`}
              />
            ) : (
              <span className={`font-bold tabular-nums ${level ? "text-wiki-accent" : ""}`}>
                {display.kind === "value" ? display.text : "—"}
              </span>
            );
        } else {
          const text = typeof field.value.text === "string" ? field.value.text : "";
          value = canEdit ? (
            <TextBox
              label={field.label}
              value={text}
              disabled={false}
              multiline={false}
              onCommit={(next) => actions.onChange(field.id, { text: next })}
              placeholder="—"
              className={`${bare} max-w-[14rem]`}
            />
          ) : (
            <span>{text || "—"}</span>
          );
        }
        return (
          <li
            key={field.id}
            className={`${chip} ${level ? "border-wiki-accent/40 bg-wiki-accent/10" : ""}`}
          >
            <b className={tag}>{field.label}</b>
            {value}
            {canEdit && field.origin === "player" && (
              <span className="self-center">
                <FieldTools
                  field={field}
                  isGm={context.isGm}
                  canManage
                  actions={actions}
                  statusEffects={null}
                />
              </span>
            )}
            {error && (
              <span role="alert" className="text-wiki-danger text-xs">
                {error}
              </span>
            )}
          </li>
        );
      })}
      {canEdit && (
        <li className="flex max-w-full items-center">
          <AddFieldForm
            moduleLabel={module.label}
            onAdd={(...added) => context.onAdd(module.id, ...added)}
          />
        </li>
      )}
    </ul>
  );
}
