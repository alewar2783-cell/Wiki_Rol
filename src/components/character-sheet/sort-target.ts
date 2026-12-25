import { DROP_REACH, type RowBox } from "@/components/editor/drop-target";

// Dónde cae algo que se ordena arrastrando (función pura). Sirve igual para una lista y para una grilla de
// tarjetas: si el vecino está al lado de otro, se suelta a su izquierda o a su derecha; si no, arriba o abajo.

export type SortTarget = { id: string; side: "before" | "after"; axis: "x" | "y" };

const beyond = (from: number, to: number, value: number) =>
  value < from ? from - value : value > to ? value - to : 0;

const distance = (box: RowBox, x: number, y: number) =>
  Math.hypot(beyond(box.left, box.right, x), beyond(box.top, box.bottom, y));

const beside = (a: RowBox, b: RowBox) => {
  const shared = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return shared > Math.min(a.bottom - a.top, b.bottom - b.top) / 2;
};

/** `boxes` trae también la fila que se arrastra: cuenta para saber si hay columnas, pero no es destino. */
export function pickSortTarget(
  boxes: readonly RowBox[],
  dragId: string,
  x: number,
  y: number,
): SortTarget | null {
  const nearest = [...boxes]
    .map((box) => ({ box, gap: distance(box, x, y) }))
    .sort((a, b) => a.gap - b.gap)[0];
  if (!nearest || nearest.gap > DROP_REACH || nearest.box.id === dragId) return null;
  const { box } = nearest;
  const axis = boxes.some((other) => other !== box && beside(other, box)) ? "x" : "y";
  const middle = axis === "x" ? (box.left + box.right) / 2 : (box.top + box.bottom) / 2;
  return { id: box.id, side: (axis === "x" ? x : y) < middle ? "before" : "after", axis };
}
