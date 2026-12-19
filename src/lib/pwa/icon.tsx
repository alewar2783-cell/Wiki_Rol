import { ImageResponse } from "next/og";

// El ícono de la app instalada (F12d): las iniciales «WR» en dorado dentro de un círculo, sobre el fondo oscuro del
// tema por defecto. Se dibuja con código (sin archivos de imagen). Para cambiarlo por el tuyo, editá esta función.
const BACKGROUND = "#090f1a";
const GOLD = "#e2a44f";

/**
 * `maskable`: Android recorta el ícono con la forma que elige el celular (círculo, gota, cuadrado redondeado), así que
 * el dibujo tiene que quedar dentro del 60 % central («safe zone»). El ícono normal puede usar más espacio.
 */
export function pwaIconResponse(size: number, maskable: boolean): ImageResponse {
  const circle = Math.round(size * (maskable ? 0.56 : 0.76));
  const stroke = Math.max(2, Math.round(size * 0.025));
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BACKGROUND,
      }}
    >
      <div
        style={{
          width: circle,
          height: circle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "50%",
          border: `${stroke}px solid ${GOLD}`,
          color: GOLD,
          fontSize: Math.round(circle * 0.46),
          fontWeight: 700,
          letterSpacing: -2,
        }}
      >
        WR
      </div>
    </div>,
    { width: size, height: size },
  );
}
