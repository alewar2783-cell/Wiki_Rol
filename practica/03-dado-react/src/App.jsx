// COMPONENTE App: la página completa.
//
// Usa el componente Dado CINCO veces, cada una con props distintas.
// En el Ejercicio 2 necesitamos un botón, un id y un addEventListener por cada dado;
// aquí cada dado nuevo es UNA línea: <Dado nombre="d8" caras={8} … />

import { useState } from "react";
import Dado from "./Dado.jsx";

export default function App() {
  // El historial vive en App (el "padre") porque lo comparten todos los dados.
  // Empieza como una lista vacía: []
  const [historial, setHistorial] = useState([]);

  // Esta función se la pasamos a cada Dado como prop "alTirar".
  // Cuando un dado tira, la llama y le da la tirada.
  function registrar(tirada) {
    // [tirada, ...historial] = una lista NUEVA: la tirada primero y detrás todas las anteriores
    // (los "..." significan "desparramar aquí los elementos de la lista").
    // .slice(0, 10) se queda con las 10 primeras.
    setHistorial([tirada, ...historial].slice(0, 10));
  }

  return (
    <main className="bandeja">
      <h1>Bandeja de dados</h1>

      <div className="dados">
        <Dado nombre="d6" caras={6} alTirar={registrar} />
        <Dado nombre="d14" caras={14} alTirar={registrar} />
        <Dado nombre="d20" caras={20} alTirar={registrar} />
        <Dado nombre="d20 + 3" caras={20} modificador={3} alTirar={registrar} />
        <Dado nombre="Ventaja (2d20kh1)" caras={20} ventaja={true} alTirar={registrar} />
      </div>

      <h2 className="titulo-historial">Últimas tiradas</h2>
      {historial.length === 0 && <p className="vacio">Todavía no hay tiradas.</p>}
      <ol className="historial">
        {/* .map() convierte cada tirada de la lista en un <li>.
            React necesita una "key" única en cada elemento de una lista para no confundirlos. */}
        {historial.map((tirada) => (
          <li key={tirada.id}>
            {tirada.nombre} → <strong>{tirada.total}</strong>
            {tirada.detalle && <span className="detalle"> ({tirada.detalle})</span>}
          </li>
        ))}
      </ol>
    </main>
  );
}
