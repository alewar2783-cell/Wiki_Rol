import { type Moon, moonPhase } from "@/engines/calendar";
import { es } from "@/i18n/es";

// La fase de una luna dibujada. Los colores son parte del dato (la luna roja es roja en cualquier tema); el borde usa el
// color del texto para que se vea sobre cualquier fondo.

const fills: Record<Moon["color"], string> = {
  plata: "#b8c2cc",
  rojo: "#d9483b",
  azul: "#4a86d9",
  verde: "#4ca36a",
  violeta: "#9a6bd1",
  dorado: "#d9a52b",
};

const R = 9;

/** La parte iluminada: el borde derecho y de vuelta por el terminador. La menguante es el espejo. */
function litPath(value: number): string {
  const waxing = value <= 0.5 ? value : 1 - value;
  const rx = (R * Math.abs(Math.cos(2 * Math.PI * waxing))).toFixed(2);
  const sweep = waxing < 0.25 ? 0 : 1;
  return `M10 1 A${R} ${R} 0 0 1 10 19 A${rx} ${R} 0 0 ${sweep} 10 1 Z`;
}

export function MoonIcon({ moon, day, size = 14 }: { moon: Moon; day: number; size?: number }) {
  const { value, name } = moonPhase(moon, day);
  const label = es.calendar.screen.moonPhase(moon.name, name);
  return (
    <svg role="img" width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
      <title>{label}</title>
      <circle cx="10" cy="10" r={R} fill="none" stroke="currentColor" strokeOpacity="0.5" />
      <path
        d={litPath(value)}
        fill={fills[moon.color]}
        transform={value > 0.5 ? "matrix(-1 0 0 1 20 0)" : undefined}
      />
    </svg>
  );
}
