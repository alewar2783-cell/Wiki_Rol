#!/usr/bin/env node
// Compila la app sin conexión (T6a): src/sin-conexion → UN solo archivo HTML, con su programa y sus estilos adentro.
//   node scripts/sin-conexion/compilar.mjs           → public/sin-conexion/ (lo corren `pnpm build` y `pnpm dev`)
// Un archivo solo no puede quedar guardado por mitades. El nombre lleva la huella del contenido: si algo cambia, cambia
// version.js, el navegador instala otro service worker y este guarda el archivo nuevo antes de soltar el viejo (public/sw.js).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE = path.join(REPO, "src", "sin-conexion");

/** Que nada de adentro cierre la etiqueta antes de tiempo. */
const insideScript = (code) => code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

/** El HTML completo y su huella. */
export async function compilar({ entry = path.join(SOURCE, "main.tsx") } = {}) {
  const { output } = await build({
    input: entry,
    write: false,
    platform: "browser",
    tsconfig: path.join(REPO, "tsconfig.json"),
    resolve: { alias: { "@": path.join(REPO, "src") } },
    transform: {
      target: "es2020",
      jsx: { runtime: "automatic", development: false },
      define: { "process.env.NODE_ENV": '"production"' },
    },
    output: { format: "iife", minify: true },
  });
  const [program, ...others] = output;
  if (others.length > 0)
    throw new Error("La app sin conexión tiene que quedar en un solo archivo.");
  const template = fs.readFileSync(path.join(SOURCE, "index.html"), "utf8");
  // Los colores y las formas son los mismos de la web (sin sus comentarios, que pesan más que ellos)
  const styles = [
    path.join(REPO, "src", "styles", "theme-tokens.css"),
    path.join(SOURCE, "styles.css"),
  ]
    .map((file) => fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  // (con funciones: en un texto de reemplazo, «$&» y parecidos tienen un significado especial)
  const html = template
    .replaceAll("\r\n", "\n")
    .replace("/* estilos */", () => styles.replaceAll("\r\n", "\n"))
    .replace("/* programa */", () => insideScript(program.code));
  const version = createHash("sha256").update(html).digest("hex").slice(0, 12);
  return { html, version, modules: program.moduleIds };
}

export async function escribir(folder, compiled) {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${compiled.version}.html`), compiled.html);
  fs.writeFileSync(
    path.join(folder, "version.js"),
    `// Lo escribe scripts/sin-conexion/compilar.mjs\nself.OFFLINE_APP = "/sin-conexion/${compiled.version}.html";\n`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const compiled = await compilar();
  await escribir(path.join(REPO, "public", "sin-conexion"), compiled);
  console.log(
    `App sin conexión ${compiled.version}: ${Math.round(Buffer.byteLength(compiled.html) / 1024)} KB`,
  );
}
