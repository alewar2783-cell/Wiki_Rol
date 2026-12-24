import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { offlineAppText as t } from "@/i18n/sin-conexion";
import { textRolls } from "@/lib/dice/text-rolls";
import type { CopyBlock, CopyFact, CopyPicture } from "@/lib/offline/reading-copy-shape";
import { readImage } from "./data";

// Los bloques de una copia. Todo entra como texto de React, nunca como HTML: nada de lo guardado puede ejecutarse.

function useImage(id: string | null): string | null | undefined {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let current: string | null = null;
    let gone = false;
    const show = (blob: Blob | null) => {
      if (gone) return;
      current = blob && URL.createObjectURL(blob);
      setUrl(current);
    };
    if (id) readImage(id).then(show, () => show(null));
    return () => {
      gone = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [id]);
  return url;
}

/** Una imagen guardada; si no entró en el dispositivo, el aviso de siempre. */
export function SavedPicture({
  id,
  caption,
  portrait = false,
  quiet = portrait,
}: {
  id: string;
  caption: string;
  portrait?: boolean;
  /** Si no está guardada, no dice nada. */
  quiet?: boolean;
}) {
  const url = useImage(id);
  if (url === undefined) return null;
  if (url === null)
    return quiet ? null : <p className="nota">{`${t.image}: ${caption || t.imageOnline}`}</p>;
  return (
    <figure className={portrait ? "retrato" : undefined}>
      <img src={url} alt={caption} />
      {caption && !portrait && <figcaption className="nota">{caption}</figcaption>}
    </figure>
  );
}

export function Blocks({ blocks }: { blocks: readonly CopyBlock[] }) {
  // (una copia no cambia mientras se lee: su lugar en la lista alcanza como clave)
  return blocks.map((block, index) =>
    block.unknown || block.secret ? (
      <Marked key={index} text={block.secret ? t.secret : t.unknown}>
        <Block block={block} />
      </Marked>
    ) : (
      <Block key={index} block={block} />
    ),
  );
}

const Marked = ({ text, children }: { text: string; children: ReactNode }) => (
  <div className="no-sabe">
    <p className="nota">{text}</p>
    {children}
  </div>
);

/** Cómo se dibuja un párrafo que se puede cambiar (writing.tsx). `draw` lo dibuja con otro texto. */
export type EditableBlock = CopyBlock & { edit: NonNullable<CopyBlock["edit"]> };
export const EditContext = createContext<
  ((block: EditableBlock, draw: (text: string) => ReactNode) => ReactNode) | null
>(null);

function Block({ block }: { block: CopyBlock }) {
  const change = use(EditContext);
  if (!change || !block.edit) return <Drawn block={block} />;
  // (`as`: TypeScript no afina el objeto entero al mirar una de sus partes)
  return change(block as EditableBlock, (text) => <Drawn block={{ ...block, text }} />);
}

/** Cómo se tira lo escrito como «[Ataque: 1d20 + @fuerza]» (rolling.tsx). Solo en la ficha: sus valores son los de ella. */
export const RollContext = createContext<((label: string, formula: string) => void) | null>(null);

/** Un texto, con sus tiradas como botones donde se puede tirar. */
export function RollText({ text }: { text: string | undefined }) {
  const roll = use(RollContext);
  if (!roll || !text) return text;
  return textRolls(text).map((piece, index) =>
    "text" in piece ? (
      piece.text
    ) : (
      <button
        key={index}
        type="button"
        className="suave tirar"
        aria-label={t.dice.rollThis(`${piece.label}: ${piece.formula}`)}
        onClick={() => roll(piece.label, piece.formula)}
      >
        {piece.label}
      </button>
    ),
  );
}

function Drawn({ block }: { block: CopyBlock }) {
  const text = <RollText text={block.text} />;
  const inner = block.children ? <Blocks blocks={block.children} /> : null;
  switch (block.kind) {
    case "h1":
      return <h2>{text}</h2>;
    case "h2":
      return <h3>{text}</h3>;
    case "h3":
      return <h4>{text}</h4>;
    case "quote":
      return <blockquote>{text}</blockquote>;
    case "code":
      return <pre>{block.text}</pre>;
    case "divider":
      return <hr />;
    case "table":
      return <Table rows={block.rows ?? []} header={block.header ?? false} />;
    case "toggle":
      return (
        <details>
          <summary>{block.text || "…"}</summary>
          {inner}
        </details>
      );
    case "panel":
      return (
        <section className="panel">
          {block.text && <p>{text}</p>}
          {inner}
        </section>
      );
    case "group":
      return <div>{inner}</div>;
    case "bullet":
      return (
        <p className="item">
          {"• "}
          {text}
        </p>
      );
    case "number":
      return (
        <p className="item">
          {`${block.n}. `}
          {text}
        </p>
      );
    case "todo":
      return (
        <p className="item">
          {block.checked ? t.todo.done : t.todo.pending}
          {text}
        </p>
      );
    case "note":
      return <p className="nota">{block.text}</p>;
    case "image":
      return block.asset ? <SavedPicture id={block.asset} caption={block.text ?? ""} /> : null;
    default:
      return <p>{text}</p>;
  }
}

function Table({ rows, header }: { rows: string[][]; header: boolean }) {
  return (
    <div className="tabla">
      <table>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index}>
              {cells.map((cell, column) =>
                header && index === 0 ? (
                  <th key={column}>{cell}</th>
                ) : (
                  <td key={column}>
                    <RollText text={cell} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Las imágenes de la ficha de datos de una página. */
export const Pictures = ({ pictures }: { pictures: readonly CopyPicture[] }) =>
  pictures.map((one, index) => {
    const picture = <SavedPicture key={index} id={one.asset} caption={one.text} quiet />;
    return one.unknown || one.secret ? (
      <Marked key={index} text={one.secret ? t.secret : t.unknown}>
        {picture}
      </Marked>
    ) : (
      picture
    );
  });

export function Facts({ facts }: { facts: readonly CopyFact[] }) {
  if (facts.length === 0) return null;
  return (
    <dl className="panel">
      {facts.map((fact, index) => (
        <div key={index}>
          {fact.section && fact.section !== facts[index - 1]?.section && (
            <p className="apartado">{fact.section}</p>
          )}
          <dt>
            {fact.label + (fact.secret ? ` (${t.secret})` : fact.unknown ? ` (${t.unknown})` : "")}
          </dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
