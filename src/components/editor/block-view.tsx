import { CalloutIcon } from "@/components/editor/callout-icon";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import { WarningIcon } from "@/components/icons/warning";
import type { ReactNode } from "react";
import { AudioBlockPlayer } from "@/components/audio/audio-block-player";
import { CodeView } from "@/components/editor/code-block";
import { TableView } from "@/components/editor/table-view";
import { CollectionEmbed } from "@/components/collections/collection-embed";
import { DungeonEmbed } from "@/components/dungeons/dungeon-embed";
import { MapEmbed } from "@/components/maps/map-embed";
import { AskAboutButton } from "@/components/requests/ask-about-button";
import {
  CounterBlock,
  FormulaBlock,
  ProgressBlock,
  StatusListBlock,
} from "@/components/sheet/sheet-blocks";
import {
  UsableCounter,
  UsableProgress,
  UsableStatusList,
} from "@/components/sheet/usable-sheet-blocks";
import type { VariableResult } from "@/engines/formula/variables";
import { es } from "@/i18n/es";
import { docOf, plainText, richTextExtensions } from "@/lib/blocks/rich-text";
import { tableOf } from "@/lib/blocks/table";
import {
  blockRowSpacing,
  calloutVariantClass,
  isTextBlock,
  listNumbers,
  panelVariantClass,
  textBlockClass,
} from "@/lib/blocks/text-blocks";
import {
  counterOf,
  formulaOf,
  formulaResult,
  progressMax,
  progressOf,
  statusItemsOf,
} from "@/lib/sheet/sheet";
import type { ImageInfo } from "@/server/queries/assets";
import type { BlockNode } from "@/server/queries/blocks";

// El lienzo de una página en solo lectura (jugadores). Se dibuja en el servidor: al navegador
// solo llega HTML, y solo de los bloques que PostgreSQL dejó pasar (un panel oculto ni llega,
// con todo lo que tiene dentro).
export function BlockView({
  blocks,
  images,
  worldSlug,
  variables = {},
  usable = false,
  askable = false,
}: {
  blocks: BlockNode[];
  /** Un jugador puede pedir "más sobre esto" de cada parte (F6.3, REQ-01b). */
  askable?: boolean;
  /** Es la ficha de partida de quien mira: puede cambiar sus valores (F5.5). */
  usable?: boolean;
  /** Variables de la página para las fórmulas, con 🔒 en lo oculto (F5.2). */
  variables?: Record<string, VariableResult>;
  /** Para los enlaces de las menciones (F3.2). */
  worldSlug: string;
  /** URLs firmadas (solo de las imágenes que este usuario puede ver). */
  images: Record<string, ImageInfo>;
}) {
  if (blocks.length === 0) {
    return <p className="text-wiki-muted text-sm">{es.blocks.emptyPage}</p>;
  }
  const extensions = richTextExtensions(worldSlug);
  const rich = (block: BlockNode) =>
    renderToReactElement({ content: docOf(block.content), extensions });
  const context: Context = { images, rich, worldSlug, variables, usable, askable };
  return <div className="flex flex-col gap-1">{renderList(blocks, context)}</div>;
}

type Context = {
  images: Record<string, ImageInfo>;
  rich: (block: BlockNode) => ReactNode;
  worldSlug: string;
  variables: Record<string, VariableResult>;
  usable: boolean;
  askable: boolean;
};

/** El texto de un bloque de texto, para citarlo en una solicitud (vacío si no tiene). */
const snippetOf = (block: BlockNode) =>
  isTextBlock(block.type) ? plainText(docOf(block.content)).trim().slice(0, 160) : "";

function renderList(blocks: BlockNode[], context: Context): ReactNode {
  const numbers = listNumbers(blocks.map((block) => block.type));
  return blocks.map((block, index) => (
    <div
      key={block.id}
      // ancla para las menciones a un bloque: /p/…#b-<id> (NAV-09)
      id={`b-${block.id}`}
      className={`group flex scroll-mt-20 items-start gap-2 ${blockRowSpacing[block.type] ?? ""}`}
    >
      <Marker
        type={block.type}
        number={numbers[index] ?? null}
        checked={block.content.checked === true}
      />
      <div
        // PERM-07: el GM ve marcado lo que no ven todos (a un jugador no le llega la visibilidad)
        className={`min-w-0 flex-1 ${
          block.visibility && block.visibility !== "all"
            ? `block-restricted block-restricted-${block.visibility}`
            : ""
        } ${textBlockClass[block.type] ?? ""} ${
          block.type === "todo_item" && block.content.checked === true
            ? "text-wiki-muted line-through"
            : ""
        }`}
      >
        {body(block, context)}
      </div>
      {/* R-02: lo ves por otro de tus personajes, no por el activo */}
      {!block.knownByActive && (
        <WarningIcon
          size={14}
          className="mt-1 shrink-0 text-[var(--vis-unknown)]"
          aria-label={es.pages.unknownBanner}
        />
      )}
      {context.askable && snippetOf(block) !== "" && (
        <AskAboutButton blockId={block.id} snippet={snippetOf(block)} />
      )}
    </div>
  ));
}

function body(block: BlockNode, context: Context): ReactNode {
  const { images, rich, worldSlug, variables, usable } = context;
  // En la ficha de quien mira, los valores se pueden cambiar; la key hace que el bloque empiece
  // de nuevo con el valor guardado cuando el servidor vuelve a dibujar la página
  const usableKey = `${block.id}:${JSON.stringify(block.content)}`;
  switch (block.type) {
    case "counter":
      return usable ? (
        <UsableCounter
          key={usableKey}
          worldSlug={worldSlug}
          blockId={block.id}
          counter={counterOf(block.content)}
        />
      ) : (
        <CounterBlock counter={counterOf(block.content)} />
      );
    case "progress": {
      const progress = progressOf(block.content);
      const max = progressMax(progress, variables);
      return usable ? (
        <UsableProgress
          key={usableKey}
          worldSlug={worldSlug}
          blockId={block.id}
          progress={progress}
          max={max}
        />
      ) : (
        <ProgressBlock progress={progress} max={max} />
      );
    }
    case "status_list":
      return usable ? (
        <UsableStatusList
          key={usableKey}
          worldSlug={worldSlug}
          blockId={block.id}
          items={statusItemsOf(block.content)}
        />
      ) : (
        <StatusListBlock items={statusItemsOf(block.content)} />
      );
    case "formula": {
      const formula = formulaOf(block.content);
      return (
        <FormulaBlock
          label={formula.label}
          variable={formula.key}
          result={formulaResult(formula, variables)}
        />
      );
    }
    case "divider":
      return <hr className="border-wiki-border my-3" />;
    case "table":
      return <TableView table={tableOf(block.content)} />;
    case "code":
      return (
        <CodeView
          code={typeof block.content.code === "string" ? block.content.code : ""}
          language={typeof block.content.language === "string" ? block.content.language : ""}
        />
      );
    case "callout":
      return (
        <div
          className={`bg-wiki-panel rounded-wiki wiki-shadow flex gap-2 border-l-4 p-3 ${
            calloutVariantClass[String(block.content.variant)] ?? calloutVariantClass.info
          }`}
        >
          <CalloutIcon icon={block.content.icon} />
          <div className="wiki-read min-w-0 flex-1">{rich(block)}</div>
        </div>
      );
    case "toggle":
      return (
        <details>
          <summary className="wiki-read cursor-pointer font-bold [&_p]:inline">
            {rich(block)}
          </summary>
          <div className="mt-1 flex flex-col gap-1 pl-5">{renderList(block.children, context)}</div>
        </details>
      );
    case "collection_view":
      return typeof block.content.collection_id === "string" ? (
        <CollectionEmbed
          worldSlug={worldSlug}
          collectionId={block.content.collection_id}
          viewId={typeof block.content.view_id === "string" ? block.content.view_id : null}
        />
      ) : null;
    case "map_embed":
      // Sin mapa elegido, nada. Si el mapa ya no se ve para quien lee, el propio bloque dice «Mapa no disponible»
      return typeof block.content.map_id === "string" ? (
        <MapEmbed worldSlug={worldSlug} mapId={block.content.map_id} />
      ) : null;
    case "dungeon_embed":
      // Sin mazmorra elegida, nada. Para quien no es GM (o si ya no existe) el propio bloque dice «Mazmorra no disponible»
      return typeof block.content.dungeon_id === "string" ? (
        <DungeonEmbed worldSlug={worldSlug} dungeonId={block.content.dungeon_id} />
      ) : null;
    case "image": {
      const image =
        typeof block.content.asset_id === "string" ? images[block.content.asset_id] : undefined;
      if (!image) return null;
      const caption = typeof block.content.caption === "string" ? block.content.caption : "";
      return (
        <figure className="flex flex-col gap-1">
          {/* URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.url}
            alt={caption}
            width={image.width ?? undefined}
            height={image.height ?? undefined}
            loading="lazy"
            className="rounded-wiki h-auto max-w-full"
          />
          {caption && (
            <figcaption className="text-wiki-muted text-center text-sm">{caption}</figcaption>
          )}
        </figure>
      );
    }
    case "audio": {
      if (typeof block.content.asset_id !== "string") return null;
      return (
        <AudioBlockPlayer
          worldSlug={worldSlug}
          blockId={block.id}
          assetId={block.content.asset_id}
          title={typeof block.content.title === "string" ? block.content.title : ""}
          coverAssetId={
            typeof block.content.cover_asset_id === "string" ? block.content.cover_asset_id : null
          }
          loop={block.content.loop === true}
        />
      );
    }
    case "panel":
      return (
        <section
          className={`rounded-wiki wiki-surface flex flex-col gap-2 border p-3 ${
            panelVariantClass[String(block.content.variant)] ?? panelVariantClass.normal
          }`}
        >
          {typeof block.content.title === "string" && block.content.title !== "" && (
            <h3 className="text-wiki-header-fg font-bold">{block.content.title}</h3>
          )}
          <div className="flex flex-col gap-1">{renderList(block.children, context)}</div>
        </section>
      );
    case "columns":
      return (
        // LAY-08: en pantallas estrechas las columnas se apilan solas
        <div
          className="grid gap-4"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 12rem), 1fr))" }}
        >
          {block.children.map((column) => (
            <div key={column.id} className="flex min-w-0 flex-col gap-1">
              {renderList(column.children, context)}
            </div>
          ))}
        </div>
      );
    default:
      return isTextBlock(block.type) ? (
        rich(block)
      ) : (
        <p className="text-wiki-muted text-xs">{es.blocks.soon(block.type)}</p>
      );
  }
}

function Marker({
  type,
  number,
  checked,
}: {
  type: string;
  number: number | null;
  checked: boolean;
}) {
  if (type === "bulleted_item") return <span className="text-wiki-accent w-5 text-center">•</span>;
  if (type === "numbered_item")
    return <span className="text-wiki-muted w-5 text-right">{number}.</span>;
  if (type === "todo_item") {
    return <input type="checkbox" checked={checked} readOnly disabled className="mt-1.5 w-5" />;
  }
  return null;
}
