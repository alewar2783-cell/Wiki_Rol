import { CubeIcon } from "@/components/icons/cube";
import { DropIcon } from "@/components/icons/drop";
import type { IconComponent } from "@/components/icons/icon";
import { MedalIcon } from "@/components/icons/medal";
import { ScrollIcon } from "@/components/icons/scroll";
import { ShieldIcon } from "@/components/icons/shield";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SwordIcon } from "@/components/icons/sword";
import { TShirtIcon } from "@/components/icons/t-shirt";

// El ícono de un objeto sin imagen, por su tipo (los tipos los nombra cada mundo).

const RULES: readonly [RegExp, IconComponent][] = [
  [/escudo/, ShieldIcon],
  [/armadura|ropa|vestimenta/, TShirtIcon],
  [/arma/, SwordIcon],
  [/accesorio|anillo|joya|amuleto/, SparkleIcon],
  [/reliquia|artefacto/, MedalIcon],
  [/consumible|pocion|comida|bebida/, DropIcon],
  [/pergamino|libro|documento/, ScrollIcon],
];

export function ItemTypeIcon({ types }: { types: readonly string[] }) {
  const text = types.join(" ").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const Icon = RULES.find(([rule]) => rule.test(text))?.[1] ?? CubeIcon;
  return (
    <span
      aria-hidden
      className="bg-wiki-control text-wiki-muted inline-grid size-6 shrink-0 place-items-center rounded-md"
    >
      <Icon size={14} />
    </span>
  );
}
