// Los dados con su forma, para la bandeja y el botón del celular. La geometría es la del mockup del rediseño.

const D20 = (
  <>
    <polygon data-face points="20,1.5 36,10.7 36,29.3 20,38.5 4,29.3 4,10.7" />
    <g data-edges>
      <polygon points="20,9 30,27 10,27" />
      <path d="M20 9V1.5M20 9 36 10.7M20 9 4 10.7M30 27 36 10.7M30 27 36 29.3M30 27 20 38.5M10 27 4 10.7M10 27 4 29.3M10 27 20 38.5" />
    </g>
  </>
);
const D10 = (
  <>
    <polygon data-face points="20,1.5 37,17 37,24 20,38.5 3,24 3,17" />
    <g data-edges>
      <polygon points="20,1.5 31,23 20,29.5 9,23" />
      <path d="M9 23 3 24M31 23 37 24M20 29.5V38.5" />
    </g>
  </>
);

const ring = (sides: number, radius: number) =>
  Array.from({ length: sides }, (_, index) => {
    const angle = ((index * 360) / sides - 90) * (Math.PI / 180);
    return `${(20 + radius * Math.cos(angle)).toFixed(1)},${(20 + radius * Math.sin(angle)).toFixed(1)}`;
  });
const OUTER = ring(10, 18.5);
const INNER = ring(5, 11.5);
const D12 = (
  <>
    <polygon data-face points={OUTER.join(" ")} />
    <g data-edges>
      <polygon points={INNER.join(" ")} />
      <path d={INNER.map((point, index) => `M${point}L${OUTER[index * 2]}`).join("")} />
    </g>
  </>
);

const SHAPES = {
  4: {
    x: 17,
    y: 28,
    body: (
      <>
        <polygon data-face points="18,3 38,28 30,36 2,31" />
        <path data-edges d="M18 3 30 36" />
      </>
    ),
  },
  6: {
    x: 16,
    y: 28.3,
    body: (
      <>
        <polygon data-face points="4,12 13,4 36,4 36,27 28,36 4,36" />
        <path data-edges d="M4 12H28V36M28 12 36 4" />
      </>
    ),
  },
  8: {
    x: 20,
    y: 25,
    body: (
      <>
        <polygon data-face points="20,1.5 36,11 36,29 20,38.5 4,29 4,11" />
        <path data-edges d="M20 1.5 36 29H4Z" />
      </>
    ),
  },
  10: { x: 20, y: 22.5, body: D10 },
  12: { x: 20, y: 24.2, body: D12 },
  20: { x: 20, y: 25, body: D20 },
  100: { x: 20, y: 22, body: D10 },
} as const;

export type ShapedDie = keyof typeof SHAPES;
export const SHAPED_DICE: readonly ShapedDie[] = [4, 6, 8, 10, 12, 20, 100];

const TONES = {
  line: "[&_[data-face]]:fill-none [&_[data-face]]:stroke-current [&_[data-edges]]:stroke-current [&_[data-edges]]:opacity-55",
  idle: "[&_[data-face]]:fill-wiki-panel [&_[data-face]]:stroke-wiki-muted [&_[data-edges]]:stroke-wiki-muted [&_[data-edges]]:opacity-55 [&_text]:fill-wiki-text",
  on: "[&_[data-face]]:fill-wiki-selected [&_[data-face]]:stroke-wiki-text [&_[data-edges]]:stroke-wiki-text [&_[data-edges]]:opacity-55 [&_text]:fill-wiki-text",
  solid:
    "[&_[data-face]]:fill-wiki-accent [&_[data-face]]:stroke-wiki-accent [&_[data-edges]]:stroke-wiki-bg [&_[data-edges]]:opacity-75 [&_text]:fill-wiki-bg",
};

export function Die({
  sides,
  tone = "idle",
  number = true,
  className = "",
}: {
  sides: ShapedDie;
  tone?: keyof typeof TONES;
  /** El número dentro del dado (en la bandeja va abajo, como nombre). */
  number?: boolean;
  className?: string;
}) {
  const shape = SHAPES[sides];
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden
      className={`overflow-visible [&_[data-edges]]:fill-none [&_[data-face]]:[stroke-linejoin:round] ${tone === "line" ? "[&_[data-edges]]:[stroke-width:1] [&_[data-face]]:[stroke-width:1.6]" : "[&_[data-edges]]:[stroke-width:0.8] [&_[data-face]]:[stroke-width:1.2]"} ${TONES[tone]} ${className}`}
    >
      {shape.body}
      {number && (
        <text
          x={shape.x}
          y={shape.y}
          textAnchor="middle"
          fontSize={sides === 100 ? 9.5 : 12}
          fontWeight={700}
        >
          {sides}
        </text>
      )}
    </svg>
  );
}
