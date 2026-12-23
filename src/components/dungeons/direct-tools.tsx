import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { esDungeons } from "@/i18n/dungeons";
import type { useDirectMode } from "./use-direct-mode";
import { FogToolbarView } from "./fog-toolbar";
import { PlayToolsView } from "./play-toolbar";

// Las herramientas de «Dirigir» en la barra: «Deshacer», los seis botones y, con el Pincel elegido, su fila. En el
// celular va solo «Deshacer»: lo demás se hace desde la ficha de la sala.

export function DirectToolsView({
  direct,
  tools,
}: {
  direct: ReturnType<typeof useDirectMode>;
  /** Pantalla grande: se ofrecen las herramientas que usan el plano. */
  tools: boolean;
}) {
  const { fogPaint, playRun, playTools } = direct;
  return (
    <>
      <button
        type="button"
        data-direct-undo=""
        disabled={playRun.undoLabel === null || playRun.anyPending}
        onClick={() => void direct.undo()}
        className="border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex max-w-full items-center gap-1 border px-3 py-1 text-sm disabled:opacity-40 max-md:min-h-11"
      >
        <ArrowUUpLeftIcon size={14} aria-hidden className="shrink-0" />
        <span className="truncate">{esDungeons.play.undo.button(playRun.undoLabel)}</span>
      </button>
      {tools && <PlayToolsView tool={direct.directTool} onTool={playTools.setTool} />}
      {direct.paintActive && (
        <FogToolbarView
          mode={fogPaint.mode}
          size={fogPaint.size}
          shape={fogPaint.shape}
          canUndo={fogPaint.canUndo}
          canClear={fogPaint.canClear}
          onMode={fogPaint.setMode}
          onSize={fogPaint.setSize}
          onShape={fogPaint.setShape}
          onUndo={fogPaint.undo}
          onClear={fogPaint.clear}
        />
      )}
    </>
  );
}
