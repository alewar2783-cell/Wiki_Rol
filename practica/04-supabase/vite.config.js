// Configuración de Vite: la herramienta que sirve la página mientras programas
// y la "empaqueta" al final. El plugin de React le enseña a entender JSX.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
