"use client";

import { es } from "@/i18n/es";

// Bloque de código: texto tal cual, en la letra monoespaciada del tema. Sin resaltado de colores
// (cada lenguaje pediría su propia librería); el nombre del lenguaje es solo una etiqueta.
export function CodeBlock({
  code,
  language,
  onChange,
}: {
  code: string;
  language: string;
  onChange: (patch: { code?: string; language?: string }) => void;
}) {
  return (
    <div className="wiki-surface wiki-inset-focus border-wiki-border bg-wiki-panel overflow-hidden border">
      <input
        value={language}
        onChange={(event) => onChange({ language: event.target.value.slice(0, 32) })}
        placeholder={es.blocks.code.language}
        aria-label={es.blocks.code.language}
        className="text-wiki-muted placeholder:text-wiki-muted block w-full bg-transparent px-3 pt-2 pb-1 text-xs outline-none [@media(pointer:coarse)]:py-3"
      />
      <textarea
        value={code}
        onChange={(event) => onChange({ code: event.target.value })}
        onKeyDown={(event) => {
          // Tab escribe un tabulador en vez de salir del bloque (Escape y luego Tab sí salen)
          if (event.key === "Tab" && !event.shiftKey) {
            event.preventDefault();
            const field = event.currentTarget;
            const { selectionStart, selectionEnd } = field;
            onChange({
              code: `${code.slice(0, selectionStart)}  ${code.slice(selectionEnd)}`,
            });
            requestAnimationFrame(() =>
              field.setSelectionRange(selectionStart + 2, selectionStart + 2),
            );
          }
        }}
        rows={3}
        spellCheck={false}
        placeholder={es.blocks.code.placeholder}
        aria-label={es.blocks.code.label}
        className="field-sizing-content block max-h-[32rem] min-h-16 w-full resize-none overflow-auto bg-transparent px-3 pt-1 pb-3 font-mono text-sm leading-relaxed whitespace-pre outline-none"
      />
    </div>
  );
}

export function CodeView({ code, language }: { code: string; language: string }) {
  return (
    <figure className="wiki-surface border-wiki-border bg-wiki-panel overflow-hidden border">
      {language && (
        <figcaption className="text-wiki-muted px-3 pt-2 text-xs">{language}</figcaption>
      )}
      <pre className="overflow-x-auto px-3 py-3 font-mono text-sm leading-relaxed">
        <code>{code}</code>
      </pre>
    </figure>
  );
}
