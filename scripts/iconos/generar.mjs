#!/usr/bin/env node
// Genera `src/components/icons/<nombre>.tsx` a partir de Phosphor Icons (MIT), un archivo por ícono.
//   node scripts/iconos/generar.mjs
// Para sumar un ícono: agregar su nombre (https://phosphoricons.com) en lista.json y volver a correrlo.
//
// Por qué no usamos `@phosphor-icons/react`: cada ícono de ese paquete trae sus seis grosores al navegador. Acá viaja
// solo el dibujo que se usa, y además sirve igual en componentes de servidor. Descarga el paquete oficial a una carpeta
// temporal; no queda como dependencia del proyecto.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DESTINO = path.resolve(AQUI, "../../src/components/icons");
const { version, regular, fill } = JSON.parse(
  fs.readFileSync(path.join(AQUI, "lista.json"), "utf8"),
);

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
    const svg = fs.readFileSync(path.join(paquete, "assets", grosor, `${nombre}.svg`), "utf8");
    const dibujo = [...svg.matchAll(/<path d="([^"]+)"\s*\/>/g)].map((m) => m[1]);
    const partes = svg.match(/<(path|circle|rect|line|polyline|polygon|ellipse)\b/g) ?? [];
    if (dibujo.length === 0 || dibujo.length !== partes.length) {
      throw new Error(`${nombre}: el SVG no es solo <path d="…">`);
    }
    fs.writeFileSync(
      path.join(DESTINO, `${nombre}.tsx`),
      `import { icon } from "./icon";\n\nexport const ${pascal(nombre)}Icon = icon(\n  "${dibujo.join("")}",\n);\n`,
    );
  }
  fs.copyFileSync(path.join(paquete, "LICENSE"), path.join(DESTINO, "LICENSE-phosphor.txt"));
  console.log(`${pedidos.length} íconos en ${path.relative(process.cwd(), DESTINO)}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
