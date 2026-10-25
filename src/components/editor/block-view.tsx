import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import { AlertTriangle } from "lucide-react";
import { es } from "@/i18n/es";
import { docOf, richTextExtensions } from "@/lib/blocks/rich-text";
import {
  blockRowSpacing,
  isTextBlock,
  listNumbers,
  textBlockClass,
} from "@/lib/blocks/text-blocks";
import type { BlockNode } from "@/server/queries/blocks";

// El lienzo de una página en solo lectura (jugadores). Se dibuja en el servidor: al navegador
// solo llega HTML, y solo de los bloques que PostgreSQL dejó pasar.
export function BlockView({ blocks }: { blocks: BlockNode[] }) {
  if (blocks.length === 0) {
    return <p className="text-wiki-muted text-sm">{es.blocks.emptyPage}</p>;
  }
  const numbers = listNumbers(blocks.map((block) => block.type));

  return (
    <div className="flex flex-col gap-1">
      {blocks.map((block, index) => (
        <div
          key={block.id}
          className={`flex items-start gap-2 ${blockRowSpacing[block.type] ?? ""}`}
        >
          <Marker
            type={block.type}
            number={numbers[index] ?? null}
            checked={block.content.checked === true}
          />
          <div
            className={`min-w-0 flex-1 ${textBlockClass[block.type] ?? ""} ${
              block.type === "todo_item" && block.content.checked === true
                ? "text-wiki-muted line-through"
                : ""
            }`}
          >
            {isTextBlock(block.type) ? (
              renderToReactElement({
                content: docOf(block.content),
                extensions: richTextExtensions,
              })
            ) : (
              <p className="text-wiki-muted text-xs">{es.blocks.soon(block.type)}</p>
            )}
          </div>
          {/* R-02: lo ves por otro de tus personajes, no por el activo */}
          {!block.knownByActive && (
            <AlertTriangle
              size={14}
              className="mt-1 shrink-0 text-[var(--vis-unknown)]"
              aria-label={es.pages.unknownBanner}
            />
          )}
        </div>
      ))}
    </div>
  );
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
