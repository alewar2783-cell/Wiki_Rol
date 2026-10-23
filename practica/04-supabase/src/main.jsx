// Punto de entrada: dibuja la App dentro del <div id="raiz"> (igual que en el Ejercicio 3)
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./estilos.css";

createRoot(document.getElementById("raiz")).render(<App />);
