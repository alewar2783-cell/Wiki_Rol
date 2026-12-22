import { es } from "@/i18n/es";
import { FREE_CREDIT } from "@/lib/music/free-music";

/** Una barra de volumen, de 0 a 1. En el celular se agarra con 44 px. */
export const VolumeSlider = ({
  value,
  label,
  onChange,
  className = "",
}: {
  value: number;
  label: string;
  onChange: (value: number) => void;
  className?: string;
}) => (
  <input
    type="range"
    aria-label={label}
    min={0}
    max={100}
    value={Math.round(value * 100)}
    onChange={(event) => onChange(Number(event.target.value) / 100)}
    className={`accent-wiki-accent h-11 min-w-0 cursor-pointer md:h-6 ${className}`}
  />
);

/** El crédito que pide la licencia de la música libre. */
export const FreeCredit = () => (
  <>
    <a
      href={FREE_CREDIT.site}
      target="_blank"
      rel="noreferrer"
      className="text-wiki-link underline"
    >
      {FREE_CREDIT.author} (incompetech.com)
    </a>
    {", "}
    <a
      href="https://creativecommons.org/licenses/by/4.0/"
      target="_blank"
      rel="noreferrer"
      className="text-wiki-link underline"
    >
      {es.music.free.license}
    </a>
  </>
);
