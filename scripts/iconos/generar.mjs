#!/usr/bin/env node
// Genera `src/components/icons/<nombre>.tsx` a partir de Phosphor Icons (MIT), un archivo por ícono.
//   node scripts/iconos/generar.mjs
//
// También arma la galería de íconos de página (galeria.json: clave → nombre en Phosphor, grosor «fill») en un solo SVG que
// el navegador baja una vez, y sus trazos para el grafo. La clave se guarda en `pages.icon` como `icon:<clave>`: hasta 11
// letras y sin tildes. Cambiar o borrar una clave deja sin ícono a las páginas que la usan.
//
// Para sumar un ícono: agregar su nombre (https://phosphoricons.com) en lista.json y volver a correrlo.
//
// Por qué no usamos `@phosphor-icons/react`: cada ícono de ese paquete trae sus seis grosores al navegador. Acá viaja
// solo el dibujo que se usa, y además sirve igual en componentes de servidor. Descarga el paquete oficial a una carpeta
// temporal; no queda como dependencia del proyecto.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DESTINO = path.resolve(AQUI, "../../src/components/icons");
const { version, regular, fill } = JSON.parse(
  fs.readFileSync(path.join(AQUI, "lista.json"), "utf8"),
);

const GALERIA = JSON.parse(fs.readFileSync(path.join(AQUI, "galeria.json"), "utf8"));
const RAIZ = path.resolve(AQUI, "../..");

/** El dibujo de un SVG de Phosphor. */
function leerDibujo(paquete, grosor, nombre) {
  const svg = fs.readFileSync(path.join(paquete, "assets", grosor, `${nombre}.svg`), "utf8");
  const dibujo = [...svg.matchAll(/<path d="([^"]+)"\s*\/>/g)].map((m) => m[1]);
  const partes = svg.match(/<(path|circle|rect|line|polyline|polygon|ellipse)\b/g) ?? [];
  if (dibujo.length === 0 || dibujo.length !== partes.length) {
    throw new Error(`${nombre}: el SVG no es solo <path d="…">`);
  }
  return dibujo.join("");
}

function generarGaleria(paquete) {
  const trazos = Object.entries(GALERIA).map(([clave, nombre]) => {
    if (!/^[a-z]{1,11}$/.test(clave)) throw new Error(`${clave}: hasta 11 letras, sin tildes`);
    return [clave, leerDibujo(paquete, "fill", `${nombre}-fill`)];
  });
  const simbolos = trazos.map(
    ([clave, d]) =>
      `<symbol id="${clave}" viewBox="0 0 256 256"><path fill="currentColor" d="${d}"/></symbol>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Phosphor Icons ${version} (MIT, https://phosphoricons.com). Generado por scripts/iconos/generar.mjs -->\n${simbolos.join("\n")}\n</svg>\n`;
  fs.writeFileSync(path.join(RAIZ, "public/iconos-pagina.svg"), svg);
  const huella = createHash("sha256").update(svg).digest("hex").slice(0, 8);
  const aviso = "// Generado por scripts/iconos/generar.mjs. No editar a mano.\n";
  fs.writeFileSync(
    path.join(RAIZ, "src/lib/theme/page-icon-sprite.ts"),
    `${aviso}\n/** El archivo con todos los íconos de página. La huella cambia con el dibujo: se puede guardar para siempre. */\nexport const ICON_SPRITE = "/iconos-pagina.svg?v=${huella}";\n`,
  );
  fs.writeFileSync(
    path.join(RAIZ, "src/lib/theme/page-icon-art.ts"),
    `${aviso}// Pesa: solo lo carga el lienzo del grafo, que no puede usar el SVG compartido.\nimport type { GalleryIcon } from "./page-icon-gallery";\n\nexport const PAGE_ICON_ART: Record<GalleryIcon, string> = {\n${trazos.map(([clave, d]) => `  ${clave}:\n    "${d}",`).join("\n")}\n};\n`,
  );
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "phosphor-"));
try {
  execFileSync("npm", ["pack", `@phosphor-icons/core@${version}`, "--silent"], {
    cwd: tmp,
    shell: process.platform === "win32",
  });
  const tgz = fs.readdirSync(tmp).find((archivo) => archivo.endsWith(".tgz"));
  execFileSync("tar", ["xzf", tgz], { cwd: tmp });
  const paquete = path.join(tmp, "package");

  const pascal = (nombre) =>
    nombre.replace(/(^|-)([a-z0-9])/g, (_, __, letra) => letra.toUpperCase());
  const pedidos = [
    ...regular.map((nombre) => ["regular", nombre]),
    ...fill.map((nombre) => ["fill", `${nombre}-fill`]),
  ];
  for (const [grosor, nombre] of pedidos) {
    const dibujo = leerDibujo(paquete, grosor, nombre);
    fs.writeFileSync(
      path.join(DESTINO, `${nombre}.tsx`),
      `import { icon } from "./icon";\n\nexport const ${pascal(nombre)}Icon = icon(\n  "${dibujo}",\n);\n`,
    );
  }
  generarGaleria(paquete);
  fs.copyFileSync(path.join(paquete, "LICENSE"), path.join(DESTINO, "LICENSE-phosphor.txt"));
  console.log(`${pedidos.length} íconos en ${path.relative(process.cwd(), DESTINO)}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
