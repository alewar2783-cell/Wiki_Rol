import type { CalendarConfig, Moon } from "./types";

const monthNames = [
  "Albor",
  "Brumal",
  "Cosecha",
  "Deshielo",
  "Estío",
  "Fulgor",
  "Germinal",
  "Helada",
  "Ígneo",
  "Jade",
  "Luminar",
  "Mistral",
];

const config: CalendarConfig = {
  months: monthNames.map((name) => ({ name, days: 30 })),
  weekdays: ["Lunadía", "Fuegodía", "Aguadía", "Vientodía", "Tierradía", "Estrelladía", "Soldía"],
  weekStyle: "continuous",
  eras: [{ name: "Era de Hierro", abbr: "E.H.", startYear: 1 }],
  beforeEra: { name: "Antes del Cataclismo", abbr: "A.C." },
};

/** El calendario con el que arranca uno nuevo, para editarlo encima. */
export const exampleCalendar: {
  name: string;
  epochDay: number;
  config: CalendarConfig;
  moons: Omit<Moon, "id">[];
} = {
  name: "Calendario de ejemplo",
  epochDay: 0,
  config,
  moons: [
    { name: "Selene", cycleDays: 29, offsetDays: 0, color: "plata", secret: false },
    { name: "Ira", cycleDays: 41, offsetDays: 0, color: "rojo", secret: true },
  ],
};
