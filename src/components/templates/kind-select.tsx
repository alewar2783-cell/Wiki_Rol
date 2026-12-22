import { settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { TEMPLATE_KINDS, type TemplateKind } from "@/lib/templates/kinds";

/** Para qué tipo de tarjeta es la plantilla. */
export function KindSelect({
  value,
  onChange,
}: {
  value: TemplateKind;
  onChange: (kind: TemplateKind) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-wiki-muted text-[12.5px] font-semibold">{es.pageTemplates.kind}</span>
      <select
        value={value}
        // Las opciones salen de la misma lista: el valor siempre es un tipo
        onChange={(event) => onChange(event.target.value as TemplateKind)}
        className={`${settingsSelect} max-md:h-11`}
      >
        {TEMPLATE_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {es.pageTemplates.kinds[kind]}
          </option>
        ))}
      </select>
    </label>
  );
}
