import { textRolls } from "@/lib/dice/text-rolls";

/** Un texto con sus tiradas como botones, iguales a los de las páginas: los escucha el panel de dados. */
export function RollText({ text }: { text: string }) {
  return textRolls(text).map((piece, index) =>
    "text" in piece ? (
      piece.text
    ) : (
      <button
        key={index}
        type="button"
        className="dice-button pointer-coarse:min-h-11"
        data-dice-label={piece.label}
        data-dice-formula={piece.formula}
        aria-label={`${piece.label}: ${piece.formula}`}
        title={piece.formula}
      >
        {piece.label}
      </button>
    ),
  );
}
