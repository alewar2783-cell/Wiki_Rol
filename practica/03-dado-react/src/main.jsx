// Punto de entrada: el primer archivo que se ejecuta.
// Su único trabajo es decirle a React: "dibuja la App dentro del <div id="raiz">".

// "import" trae código de otros archivos o de librerías (lo que instaló pnpm).
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./estilos.css";

createRoot(document.getElementById("raiz")).render(<App />);
