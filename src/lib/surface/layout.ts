import { relationOf, type TemplateId } from "./templates";
import type { NodeMove, Rect, SurfaceEdge } from "./types";

// «Ordenar solo»: acomoda un árbol por niveles. Los vínculos «para abajo» bajan un nivel; los demás
// (pareja, hermano…) quedan a la misma altura y juntos. Tolera ciclos y varios padres.

export type LayoutNode = Rect & { id: string };

const GAP_X = 32;
const GAP_Y = 72;
const SUB_GAP_Y = 24;
/** Un nivel con más tarjetas que esto sigue en el renglón de abajo. */
const MAX_PER_ROW = 12;

type Group = { key: string; nodes: LayoutNode[]; want: number; row: number; x: number };
/** Tarjetas a menos de esta altura entre sí cuentan como el mismo renglón al decidir el orden. */
const ROW_BUCKET = 24;

export function tidyTree(
  nodes: LayoutNode[],
  edges: SurfaceEdge[],
  template?: TemplateId | null,
): NodeMove[] {
  if (nodes.length === 0) return [];
  const isDown = (e: SurfaceEdge) =>
    relationOf(template, e.type)?.hierarchical ?? e.direction === "forward";
  const ids = new Set(nodes.map((n) => n.id));
  const valid = edges.filter((e) => e.from !== e.to && ids.has(e.from) && ids.has(e.to));

  // 1. Las que van a la misma altura forman un grupo
  const parent = new Map(nodes.map((n) => [n.id, n.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(id, root);
    return root;
  };
  for (const e of valid) if (!isDown(e)) parent.set(find(e.from), find(e.to));

  const groups = new Map<string, LayoutNode[]>();
  for (const n of [...nodes].sort((a, b) => a.x - b.x || a.y - b.y || a.id.localeCompare(b.id))) {
    const key = find(n.id);
    const list = groups.get(key);
    if (list) list.push(n);
    else groups.set(key, [n]);
  }

  // 2. Grafo entre grupos
  const down = new Map<string, string[]>([...groups.keys()].map((k) => [k, []]));
  const linked = new Set<string>();
  const hasParent = new Set<string>();
  for (const e of valid) {
    const a = find(e.from);
    const b = find(e.to);
    linked.add(a).add(b);
    if (isDown(e) && a !== b) {
      down.get(a)!.push(b);
      hasParent.add(b);
    }
  }

  // Recorrido en profundidad (sin recursión: una cadena larga no desborda la pila).
  // Los vínculos que cierran un ciclo se ignoran.
  const up = new Map<string, string[]>([...groups.keys()].map((k) => [k, []]));
  const state = new Map<string, "open" | "done">();
  const order: string[] = [];
  // Orden fijo (no depende de las posiciones): así repetir «Ordenar solo» da lo mismo
  const roots = [...groups.keys()].sort(
    (a, b) => Number(hasParent.has(a)) - Number(hasParent.has(b)) || a.localeCompare(b),
  );
  for (const root of roots) {
    if (state.has(root)) continue;
    const stack = [{ key: root, next: 0 }];
    state.set(root, "open");
    while (stack.length) {
      const top = stack.at(-1)!;
      const child = down.get(top.key)![top.next++];
      if (child === undefined) {
        state.set(top.key, "done");
        order.push(top.key);
        stack.pop();
        continue;
      }
      if (state.get(child) === "open") continue;
      up.get(child)!.push(top.key);
      if (!state.has(child)) {
        state.set(child, "open");
        stack.push({ key: child, next: 0 });
      }
    }
  }

  // 3. Nivel = camino más largo desde arriba
  const level = new Map<string, number>();
  for (const key of order.reverse())
    level.set(key, Math.max(0, ...up.get(key)!.map((p) => level.get(p)! + 1)));

  const levels = new Map<number, string[]>();
  const loose: string[] = [];
  for (const key of groups.keys()) {
    const depth = level.get(key)!;
    if (!linked.has(key)) loose.push(key);
    else levels.set(depth, [...(levels.get(depth) ?? []), key]);
  }

  // 4. De arriba abajo: cada grupo busca quedar bajo sus padres, sin pisar al de al lado
  const centerX = new Map<string, number>();
  const placed: NodeMove[] = [];
  let y = 0;

  const placeRow = (row: Group[]) => {
    let cursor = -Infinity;
    const spots = row.map((g) => {
      const width = g.nodes.reduce((sum, n) => sum + n.w + GAP_X, -GAP_X);
      const left = Math.max(g.want - width / 2, cursor);
      cursor = left + width + GAP_X;
      return { ...g, width, left };
    });
    // Empujar solo hacia la derecha corre el renglón: se lo vuelve a centrar sobre lo pedido
    const drift = spots.reduce((s, g) => s + g.left + g.width / 2 - g.want, 0) / spots.length;
    for (const g of spots) {
      let x = g.left - drift;
      for (const n of g.nodes) {
        placed.push({ id: n.id, x, y });
        centerX.set(n.id, x + n.w / 2);
        x += n.w + GAP_X;
      }
    }
    y += Math.max(...row.flatMap((g) => g.nodes.map((n) => n.h)));
  };

  // Cada grupo queda cerca de lo que pide `wantOf`; sin pedido, conserva el orden de lectura que traía
  const placeLevel = (keys: string[], wantOf: (members: LayoutNode[]) => number | undefined) => {
    const wanted: Group[] = keys.map((key) => {
      const members = groups.get(key)!;
      const x = mean(members.map((n) => n.x + n.w / 2));
      const row = Math.round(Math.min(...members.map((n) => n.y)) / ROW_BUCKET);
      return { key, nodes: members, x, row, want: wantOf(members) ?? NaN };
    });
    wanted.sort((a, b) => a.want - b.want || a.row - b.row || a.x - b.x);
    for (const g of wanted) if (Number.isNaN(g.want)) g.want = g.x;
    const rows: Group[][] = [];
    let count = MAX_PER_ROW;
    // Un grupo más ancho que un renglón (muchos hermanos) también se parte
    const chunks = wanted.flatMap((g) =>
      Array.from({ length: Math.ceil(g.nodes.length / MAX_PER_ROW) }, (_, i) => ({
        ...g,
        nodes: g.nodes.slice(i * MAX_PER_ROW, (i + 1) * MAX_PER_ROW),
      })),
    );
    for (const g of chunks) {
      if (count + g.nodes.length > MAX_PER_ROW) {
        rows.push([]);
        count = 0;
      }
      rows.at(-1)!.push(g);
      count += g.nodes.length;
    }
    const middle = mean(wanted.map((g) => g.want));
    rows.forEach((row, i) => {
      if (i) y += SUB_GAP_Y;
      // En un nivel partido en renglones, todos van centrados sobre el mismo punto
      placeRow(rows.length > 1 ? row.map((g) => ({ ...g, want: middle })) : row);
    });
    y += GAP_Y;
  };

  const underParents = (members: LayoutNode[]) => {
    const inside = new Set(members.map((n) => n.id));
    const above = valid
      .filter((e) => isDown(e) && inside.has(e.to))
      .map((e) => centerX.get(e.from))
      .filter((v) => v !== undefined);
    return above.length ? mean(above) : undefined;
  };

  [...levels.keys()]
    .sort((a, b) => a - b)
    .forEach((depth) => placeLevel(levels.get(depth)!, underParents));
  if (loose.length) {
    const middle = centerX.size ? mean([...centerX.values()]) : 0;
    placeLevel(loose, () => middle);
  }

  // 5. El resultado arranca donde estaba lo de antes, para que no «salte»
  const dx = Math.min(...nodes.map((n) => n.x)) - Math.min(...placed.map((p) => p.x));
  const dy = Math.min(...nodes.map((n) => n.y));
  return placed.map((p) => ({ id: p.id, x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
