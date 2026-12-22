import type { ComponentType, ReactNode } from "react";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { es } from "@/i18n/es";

// Lo que va dentro del cajón «Página · …» del GM: filas que se despliegan y, al final, «Más».

/** Una herramienta: su nombre, cómo está hoy y, al desplegarla, su formulario. */
export function DrawerRow({
  icon: Icon,
  title,
  value,
  children,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  title: string;
  value?: string | undefined;
  children: ReactNode;
}) {
  return (
    <details className="border-wiki-line group/row border-b">
      <summary className="hover:bg-wiki-hover rounded-wiki flex min-h-10 cursor-pointer list-none items-center gap-2.5 px-1.5 text-sm pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        <Icon size={18} className="text-wiki-muted shrink-0" />
        <span className="shrink-0 font-semibold">{title}</span>
        <span className="text-wiki-muted min-w-0 flex-1 truncate text-right text-xs">{value}</span>
        <CaretRightIcon size={14} className="text-wiki-muted shrink-0 group-open/row:rotate-90" />
      </summary>
      {/* El título del formulario ya lo dice la fila: queda solo para el lector de pantalla */}
      <div className="px-1.5 pt-1 pb-3 [&_select]:w-full [&>form>label]:sr-only [&>label>span:first-child]:sr-only [&>section>h3]:sr-only">
        {children}
      </div>
    </details>
  );
}

/** «Más»: las acciones que no guardan un valor. */
export function DrawerMore({ children }: { children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 pt-3">
      <h3 className="t-label px-1.5">{es.pageHeader.moreGroup}</h3>
      <div className="flex flex-col items-start gap-2.5 px-1.5 [&>button]:px-0 [&>button]:text-sm [&>form>button]:text-sm">
        {children}
      </div>
    </section>
  );
}
