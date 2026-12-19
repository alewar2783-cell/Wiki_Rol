import type { ReactElement, SVGProps } from "react";

// Los íconos de la app: Phosphor (MIT, ver LICENSE-phosphor.txt), un archivo por ícono, generados con
// scripts/iconos/generar.mjs. Se importan de a uno (`@/components/icons/star`): así cada pantalla baja solo los suyos.
// Sin estado ni "use client": sirven en el servidor, en el navegador, dentro de otro SVG y pasados a texto (pines).

export type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };
export type IconComponent = (props: IconProps) => ReactElement;

/** Un ícono a partir de su dibujo (una grilla de 256 × 256). Toma el color del texto. */
export function icon(path: string): IconComponent {
  return function Icon({ size = 24, width, height, children, ...props }) {
    // Decorativo salvo que traiga su propia etiqueta: así un lector de pantalla no anuncia un dibujo sin nombre
    const labelled = children || props.role || props["aria-label"] || props["aria-labelledby"];
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        fill="currentColor"
        aria-hidden={labelled ? undefined : true}
        {...props}
        width={width ?? size}
        height={height ?? size}
      >
        {children}
        <path d={path} />
      </svg>
    );
  };
}
