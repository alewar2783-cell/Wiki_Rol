import type { ReactNode } from "react";
import { offlineAppText } from "@/i18n/sin-conexion";
import type { SheetCopy } from "@/lib/offline/own-copy";
import { quickCopy } from "@/lib/offline/quick";
import type { CopyBlock, CopyContent, CopyFact } from "@/lib/offline/reading-copy-shape";
import { sheetNumbers } from "@/lib/offline/sheet-numbers";

// La copia guardada, dibujada como la página de verdad, para leer mientras esa llega. Se baja solo si hay algo guardado. Todo
// entra como texto de React, nunca como HTML. No tiene nada para tocar: lo que se cambia, se cambia en la de verdad.

const t = offlineAppText;

export async function quickView(account: string, href: string): Promise<ReactNode> {
  const found = await quickCopy(account, href);
  if (!found) return null;
  return found.kind === "page" ? <QuickPage copy={found.copy} /> : <QuickSheet copy={found.copy} />;
}

function Frame({ over, title, children }: { over: string; title: string; children: ReactNode }) {
  return (
    <div
      data-saved-copy
      className="mx-auto flex w-full max-w-[var(--canvas-max-width)] flex-col gap-6"
    >
      <p role="status" className="text-wiki-muted text-sm">
        {t.quick}
      </p>
      <header className="flex flex-col gap-1.5">
        <p className="t-label">{over}</p>
        <h1 className="font-display text-wiki-title pane-md:text-[2.5rem] text-3xl leading-tight font-bold break-words">
          {title}
        </h1>
      </header>
      {children}
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-wiki-muted text-sm">{children}</p>
);

const marks = (one: { unknown?: true; secret?: true }) =>
  [one.unknown && t.unknown, one.secret && t.secret].filter(Boolean).join(" · ");

const QuickPage = ({ copy }: { copy: CopyContent }) => (
  <Frame over={copy.worldName} title={copy.title}>
    {marks(copy) && <Note>{marks(copy)}</Note>}
    <Facts facts={copy.facts} />
    <div className="flex flex-col gap-2">
      <Blocks blocks={copy.blocks} />
    </div>
  </Frame>
);

function Facts({ facts }: { facts: readonly CopyFact[] }) {
  if (facts.length === 0) return null;
  return (
    <Values
      rows={facts.map((fact) => ({
        label: marks(fact) ? `${fact.label} (${marks(fact)})` : fact.label,
        value: fact.value,
      }))}
    />
  );
}

const Values = ({ rows }: { rows: { label: string; value: string }[] }) => (
  <dl className="border-wiki-border rounded-wiki pane-md:grid-cols-2 grid gap-x-6 gap-y-1.5 border p-3">
    {rows.map((row, index) => (
      <div key={index} className="flex min-w-0 flex-wrap justify-between gap-x-3">
        <dt className="text-wiki-muted">{row.label}</dt>
        <dd className="min-w-0 break-words whitespace-pre-wrap">{row.value}</dd>
      </div>
    ))}
  </dl>
);

const Blocks = ({ blocks }: { blocks: readonly CopyBlock[] }) =>
  // (una copia no cambia mientras se lee: su lugar en la lista alcanza como clave)
  blocks.map((block, index) =>
    marks(block) ? (
      <div key={index} className="border-wiki-border border-l-2 pl-3">
        <Note>{marks(block)}</Note>
        <Block block={block} />
      </div>
    ) : (
      <Block key={index} block={block} />
    ),
  );

function Block({ block }: { block: CopyBlock }) {
  const inner = block.children && <Blocks blocks={block.children} />;
  const text = <span className="break-words whitespace-pre-wrap">{block.text}</span>;
  switch (block.kind) {
    case "h1":
      return <h2 className="font-display mt-3 text-2xl font-bold">{text}</h2>;
    case "h2":
      return <h3 className="font-display mt-2 text-xl font-bold">{text}</h3>;
    case "h3":
      return <h4 className="mt-1 text-lg font-bold">{text}</h4>;
    case "quote":
      return <blockquote className="border-wiki-accent border-l-2 pl-3">{text}</blockquote>;
    case "code":
      return <pre className="overflow-x-auto text-sm">{block.text}</pre>;
    case "divider":
      return <hr className="border-wiki-border" />;
    case "table":
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <tbody>
              {(block.rows ?? []).map((cells, row) => (
                <tr key={row} className="border-wiki-border border-b">
                  {cells.map((cell, column) =>
                    block.header && row === 0 ? (
                      <th key={column} className="p-1.5">
                        {cell}
                      </th>
                    ) : (
                      <td key={column} className="p-1.5">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "toggle":
      return (
        <details>
          <summary>{block.text || "…"}</summary>
          <div className="flex flex-col gap-2 pl-4">{inner}</div>
        </details>
      );
    case "panel":
      return (
        <section className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-3">
          {block.text && <p className="font-bold">{text}</p>}
          {inner}
        </section>
      );
    case "group":
      return <div className="flex flex-col gap-2">{inner}</div>;
    case "bullet":
      return <p className="pl-4">• {text}</p>;
    case "number":
      return (
        <p className="pl-4">
          {block.n}. {text}
        </p>
      );
    case "todo":
      return (
        <p className="pl-4">
          {block.checked ? t.todo.done : t.todo.pending}
          {text}
        </p>
      );
    case "note":
      return <Note>{block.text}</Note>;
    case "image":
      return <Note>{`${t.image}${block.text ? `: ${block.text}` : ""}`}</Note>;
    default:
      return <p>{text}</p>;
  }
}

/** Lo que más se consulta: los valores, las habilidades y los objetos. */
function QuickSheet({ copy }: { copy: SheetCopy }) {
  const { show } = sheetNumbers(copy);
  const lists = [
    { title: t.sheetView.abilities, names: copy.abilities.map((one) => one.name) },
    {
      title: t.sheetView.items,
      names: copy.items.map((one) =>
        one.quantity === 1 ? one.name : `${one.name} × ${one.quantity}`,
      ),
    },
  ];
  return (
    <Frame over={copy.playthrough} title={copy.name}>
      {copy.modules
        .filter((module) => module.fields.length > 0)
        .map((module) => (
          <section key={module.id} className="flex flex-col gap-2">
            <h2 className="font-display text-xl font-bold">{module.label}</h2>
            <Values
              rows={module.fields.map((field) => ({ label: field.label, value: show(field) }))}
            />
          </section>
        ))}
      {lists
        .filter((list) => list.names.length > 0)
        .map((list) => (
          <section key={list.title} className="flex flex-col gap-2">
            <h2 className="font-display text-xl font-bold">{list.title}</h2>
            <p>{list.names.join(" · ")}</p>
          </section>
        ))}
    </Frame>
  );
}
