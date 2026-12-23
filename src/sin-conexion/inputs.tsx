import {
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import { parseAtLeast } from "@/lib/sheets/variables";
import { BACK_EVENT, beginWriting, endWriting } from "./reconnect";

// Los campos para escribir en la ficha sin conexión (T6c). Lo escrito se anota al salir del campo, y también si se cierra o se
// esconde la app.

const t = offlineAppText.change;

/** Mientras `on`, la página no se cambia sola aunque vuelva internet. */
export function useStay(on: boolean) {
  useEffect(() => {
    if (!on) return;
    beginWriting();
    return endWriting;
  }, [on]);
}

function useDraft(incoming: string, commit: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef({ draft, incoming, commit });
  useEffect(() => {
    latest.current = { draft, incoming, commit };
  });
  useStay(draft !== null);
  useEffect(() => {
    const flush = () => {
      const now = latest.current;
      if (now.draft !== null && now.draft !== now.incoming) now.commit(now.draft);
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);
  return {
    value: draft ?? incoming,
    onFocus: () => setDraft(incoming),
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(event.target.value),
    onBlur: () => {
      if (draft !== null && draft !== incoming) commit(draft);
      setDraft(null);
    },
  };
}

const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === "Enter") event.currentTarget.blur();
};

export const numberText = (value: unknown) =>
  typeof value === "number" ? String(value).replace(".", ",") : "";

/** Un número: se escribe, o se suma y resta de a `step`. `amount`: también se elige de a cuánto («−5 de vida»). */
export function NumberInput({
  label,
  value,
  step = 1,
  min,
  whole = false,
  amount = false,
  onSet,
  onAdd,
}: {
  label: string;
  value: unknown;
  step?: number;
  min?: number;
  whole?: boolean;
  amount?: boolean;
  onSet: (value: number | null) => void;
  onAdd: (value: number) => void;
}) {
  const [bad, setBad] = useState(false);
  const [by, setBy] = useState(numberText(step));
  const read = (text: string, least?: number) => {
    const parsed = parseAtLeast(text, least);
    return parsed.ok && (!whole || parsed.value === null || Number.isInteger(parsed.value))
      ? parsed
      : null;
  };
  const input = useDraft(numberText(value), (text) => {
    const parsed = read(text, min);
    setBad(!parsed);
    if (parsed) onSet(parsed.value);
  });
  const size = amount ? (read(by, 0)?.value ?? 0) : step;
  const go = (sign: 1 | -1) => {
    setBad(false);
    onAdd(sign * size);
  };
  return (
    <>
      <span className="numero">
        <button
          type="button"
          className="suave"
          aria-label={t.less(label)}
          disabled={size === 0}
          onClick={() => go(-1)}
        >
          −
        </button>
        <input aria-label={label} inputMode="decimal" onKeyDown={onEnter} {...input} />
        <button
          type="button"
          className="suave"
          aria-label={t.more(label)}
          disabled={size === 0}
          onClick={() => go(1)}
        >
          +
        </button>
        {amount && (
          <label className="nota">
            {`${t.by} `}
            <input
              aria-label={t.byLabel(label)}
              inputMode="decimal"
              value={by}
              onChange={(event) => setBy(event.target.value)}
            />
          </label>
        )}
      </span>
      {bad && <span role="alert">{t.badNumber}</span>}
    </>
  );
}

export function TextInput({
  label,
  value,
  maxLength,
  long = false,
  onSet,
}: {
  label: string;
  value: string;
  maxLength: number;
  long?: boolean;
  onSet: (value: string) => void;
}) {
  const input = useDraft(value, onSet);
  return long ? (
    <textarea aria-label={label} rows={3} maxLength={maxLength} {...input} />
  ) : (
    <input aria-label={label} maxLength={maxLength} onKeyDown={onEnter} {...input} />
  );
}

/** Lo que dice un formulario. Un número que no vale es `undefined`; uno vacío, null. */
export function readForm(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "");
  const number = (name: string, min: number, max = 1_000_000, whole = true) => {
    const parsed = parseAtLeast(text(name), min);
    if (!parsed.ok) return undefined;
    const { value } = parsed;
    return value !== null && (value > max || (whole && !Number.isInteger(value)))
      ? undefined
      : value;
  };
  return { text, number };
}

/** El formulario de un objeto o una habilidad. Mientras está abierto, la página no se cambia sola aunque vuelva internet. */
export function EditForm({
  problem,
  onSave,
  onClose,
  children,
}: {
  problem: string | null;
  onSave: (form: FormData) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [back, setBack] = useState(false);
  useStay(true);
  useEffect(() => {
    const onBack = () => setBack(true);
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  }, []);
  return (
    <form
      className="editar"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(new FormData(event.currentTarget));
      }}
    >
      {children}
      {problem && <p role="alert">{problem}</p>}
      {back && <p role="status">{t.back}</p>}
      <div className="acciones">
        <button type="submit">{t.done}</button>
        <button type="button" className="suave" onClick={onClose}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
