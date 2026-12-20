import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import type { MouseEvent, ReactNode } from "react";
import { LOCKED, type Locked } from "@/engines/formula/evaluate";
import type { Result } from "@/engines/formula/parse";
import { es } from "@/i18n/es";
import {
  type Counter,
  formatResult,
  type Progress,
  progressAt,
  type StatusItem,
  stepCounter,
} from "@/lib/sheet/sheet";

// Cómo se ven los bloques de ficha (F5.2, SHEET-02). Sin estado propio: en la página de un
// jugador se dibujan en el servidor (solo HTML, sin botones); en el editor del GM reciben qué
// hacer al pulsar − / +, al hacer clic en la barra o al marcar una casilla.

const colorVar: Record<Progress["color"], string> = {
  red: "var(--wiki-danger)",
  green: "var(--wiki-success)",
  blue: "var(--wiki-link)",
  yellow: "var(--wiki-warning)",
  purple: "var(--vis-private)",
};

const frame = "border-wiki-border bg-wiki-panel rounded-wiki border px-3 py-2";

/** "@fuerza": el nombre con el que se usa en las fórmulas. */
function VariableTag({ name }: { name: string }) {
  if (!name) return null;
  return <code className="text-wiki-muted ml-2 text-xs font-normal">@{name}</code>;
}

/** Un resultado: el número, 🔒 si depende de algo oculto, o el error explicado. */
export function ResultText({ result }: { result: Result<number | Locked> }) {
  if (!result.ok) {
    return <span className="text-wiki-danger text-sm">{result.error.message}</span>;
  }
  if (result.value === LOCKED) {
    return (
      <span title={es.sheet.lockedHint}>
        <LockSimpleIcon size={14} aria-label={es.sheet.lockedHint} role="img" className="inline" />
      </span>
    );
  }
  return <span className="font-bold tabular-nums">{formatResult(result.value)}</span>;
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="border-wiki-border hover:border-wiki-accent rounded-wiki flex size-10 items-center justify-center border disabled:opacity-40 pane-md:size-8"
    >
      {children}
    </button>
  );
}

/** Contador: − valor + (con mínimo y máximo). */
export function CounterBlock({
  counter,
  onChange,
}: {
  counter: Counter;
  onChange?: (value: number) => void;
}) {
  const label = counter.label || es.sheet.untitled;
  return (
    <div role="group" aria-label={label} className={`${frame} flex items-center gap-3`}>
      <span className="min-w-0 flex-1 font-bold">
        {label}
        <VariableTag name={counter.key} />
      </span>
      {onChange && (
        <StepButton
          label={es.sheet.decrease(label)}
          disabled={stepCounter(counter, -1) === counter.value}
          onClick={() => onChange(stepCounter(counter, -1))}
        >
          <MinusIcon size={16} />
        </StepButton>
      )}
      <span className="min-w-10 text-center text-xl tabular-nums">
        <output aria-label={label} className="font-bold">
          {formatResult(counter.value)}
        </output>
        {counter.max !== null && (
          <span className="text-wiki-muted text-sm"> / {formatResult(counter.max)}</span>
        )}
      </span>
      {onChange && (
        <StepButton
          label={es.sheet.increase(label)}
          disabled={stepCounter(counter, 1) === counter.value}
          onClick={() => onChange(stepCounter(counter, 1))}
        >
          <PlusIcon size={16} />
        </StepButton>
      )}
    </div>
  );
}

/** Barra de progreso (actual / máximo). En el editor, un clic en la barra pone ese valor. */
export function ProgressBlock({
  progress,
  max,
  onChange,
}: {
  progress: Progress;
  /** El máximo ya calculado (puede venir de una fórmula: 🔒 o error). */
  max: Result<number | Locked>;
  onChange?: (value: number) => void;
}) {
  const label = progress.label || es.sheet.untitled;
  const maxValue = max.ok && typeof max.value === "number" ? max.value : null;
  const percent =
    maxValue && maxValue > 0 ? Math.min(100, Math.max(0, (progress.value / maxValue) * 100)) : 0;
  const bar = (
    <span className="bg-wiki-bg border-wiki-border block h-3 overflow-hidden rounded-full border">
      <span
        className="block h-full rounded-full transition-[width]"
        style={{ width: `${percent}%`, background: colorVar[progress.color] }}
      />
    </span>
  );
  const pick = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (onChange && maxValue !== null) {
      onChange(progressAt((event.clientX - rect.left) / rect.width, maxValue));
    }
  };
  return (
    <div role="group" aria-label={label} className={`${frame} flex flex-col gap-1.5`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 font-bold">
          {label}
          <VariableTag name={progress.key} />
        </span>
        {onChange && (
          <StepButton
            label={es.sheet.decrease(label)}
            disabled={progress.value <= 0}
            onClick={() => onChange(Math.max(0, progress.value - 1))}
          >
            <MinusIcon size={16} />
          </StepButton>
        )}
        <span className="tabular-nums">
          <output aria-label={label} className="font-bold">
            {formatResult(progress.value)}
          </output>
          {max.ok && <span className="text-wiki-muted"> / </span>}
          <ResultText result={max} />
        </span>
        {onChange && (
          <StepButton
            label={es.sheet.increase(label)}
            disabled={maxValue !== null && progress.value >= maxValue}
            onClick={() =>
              onChange(
                maxValue === null ? progress.value + 1 : Math.min(maxValue, progress.value + 1),
              )
            }
          >
            <PlusIcon size={16} />
          </StepButton>
        )}
      </div>
      {onChange && maxValue !== null ? (
        <button
          type="button"
          aria-label={es.sheet.setValue(label)}
          onClick={pick}
          className="cursor-pointer py-1"
        >
          {bar}
        </button>
      ) : (
        <span role="presentation">{bar}</span>
      )}
    </div>
  );
}

/** Casillas de estado (envenenado, cegado…): cada una vale 1 si está marcada y 0 si no. */
export function StatusListBlock({
  items,
  onToggle,
}: {
  items: StatusItem[];
  onToggle?: (index: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className={`${frame} flex flex-wrap gap-x-5 gap-y-1`}>
      {items.map((item, index) => (
        <li key={`${item.key}-${index}`}>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={item.on}
              readOnly={!onToggle}
              disabled={!onToggle}
              onChange={onToggle ? () => onToggle(index) : undefined}
            />
            <span className={item.on ? "font-bold" : "text-wiki-muted"}>
              {item.label || es.sheet.untitled}
            </span>
            <VariableTag name={item.key} />
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Bloque de fórmula: su nombre y lo que da (se calcula solo con las variables de la página). */
export function FormulaBlock({
  label,
  variable,
  result,
}: {
  label: string;
  variable: string;
  result: Result<number | Locked>;
}) {
  return (
    <div
      role="group"
      aria-label={label || es.sheet.untitled}
      className={`${frame} flex flex-wrap items-center gap-x-3 gap-y-1`}
    >
      {/* Si no cabe (p. ej. un error largo), el resultado baja a la línea de abajo */}
      <span className="min-w-[10rem] flex-1 font-bold">
        {label || es.sheet.untitled}
        <VariableTag name={variable} />
      </span>
      <span className="text-xl">
        <ResultText result={result} />
      </span>
    </div>
  );
}
