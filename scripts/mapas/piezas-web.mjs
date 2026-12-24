// Copia los dibujos de kit/piezas a public/piezas-mapa, para que la wiki use los mismos que la herramienta.
//   node scripts/mapas/piezas-web.mjs           (lo corren `pnpm build` y `pnpm dev`)
import { cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

cpSync(
  fileURLToPath(new URL("./kit/piezas", import.meta.url)),
  fileURLToPath(new URL("../../public/piezas-mapa", import.meta.url)),
  { recursive: true },
);
