import type { useDirectMode } from "./use-direct-mode";
import { FogToolbarView } from "./fog-toolbar";
import { PlayToolsView } from "./play-toolbar";

// Las herramientas de «Dirigir» en la barra: los seis botones y, con el Pincel elegido, su fila. Solo reparte
// lo que ya armó `useDirectMode` a las dos vistas puras.

export function DirectToolsView({ direct }: { direct: ReturnType<typeof useDirectMode> }) {
  const { fogPaint, playTools } = direct;
  return (
    <>
      <PlayToolsView tool={direct.directTool} onTool={playTools.setTool} />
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
