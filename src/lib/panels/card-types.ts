export type CardTypeIcon =
  | "user"
  | "map-pin"
  | "package"
  | "lightbulb"
  | "gear-six"
  | "paw-print"
  | "calendar-blank"
  | "users-three";

export type CardTypeOption = {
  name: string;
  icon: CardTypeIcon;
};

export const DEFAULT_CARD_TYPES: CardTypeOption[] = [
  { name: "Personaje", icon: "user" },
  { name: "Lugar", icon: "map-pin" },
  { name: "Objeto", icon: "package" },
  { name: "Conocimiento", icon: "lightbulb" },
  { name: "Mecánica", icon: "gear-six" },
  { name: "Criatura", icon: "paw-print" },
  { name: "Evento", icon: "calendar-blank" },
  { name: "Facción", icon: "users-three" },
];
