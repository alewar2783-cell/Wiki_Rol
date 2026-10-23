// COMPONENTE Dado
//
// Un componente es una FUNCIÓN que devuelve lo que se ve en pantalla.
// Es como una plantilla de carta: la escribes una vez y la usas muchas veces,
// cada vez con datos distintos (d6, d14, d20…).
//
// Los datos que recibe se llaman PROPS (propiedades). Son los "ingredientes":
//   nombre      → el texto del título ("d20 + 3")
//   caras       → cuántas caras tiene el dado
//   modificador → número que se suma al resultado (si no se indica, vale 0)
//   ventaja     → si es true, tira dos dados y se queda con el mayor
//   alTirar     → una función del componente "padre" (App) para avisarle de cada tirada

import { useState } from "react";

// La misma receta del Ejercicio 2
function tirarDado(caras) {
  return Math.floor(Math.random() * caras) + 1;
}

export default function Dado({ nombre, caras, modificador = 0, ventaja = false, alTirar }) {
  // ESTADO: la "memoria" del componente.
  // useState(null) crea una memoria que empieza vacía (null = nada todavía) y devuelve:
  //   ultima     → lo que hay guardado ahora
  //   setUltima  → la función para cambiarlo
  // Cada vez que llamas a setUltima, React VUELVE A DIBUJAR el componente solo.
  // (En el Ejercicio 2 cambiábamos el texto a mano con .textContent; aquí no hace falta.)
  const [ultima, setUltima] = useState(null);

  function tirar() {
    const primero = tirarDado(caras);
    let natural = primero; // "let" = variable que puede cambiar después (const no puede)
    let detalle = "";

    if (ventaja) {
      const segundo = tirarDado(caras);
      natural = Math.max(primero, segundo);
      detalle = "salieron " + primero + " y " + segundo;
    } else if (modificador !== 0) {
      detalle = "[" + natural + "] + " + modificador;
    }

    // Un OBJETO agrupa varios datos con nombre, como una ficha pequeña
    const tirada = {
      id: crypto.randomUUID(), // un identificador único para esta tirada
      nombre: nombre,
      caras: caras,
      natural: natural,
      total: natural + modificador,
      detalle: detalle,
    };

    setUltima(tirada); // guarda la tirada → React redibuja este dado
    alTirar(tirada); // avisa a App para que la anote en el historial
  }

  // Elegir la clase de CSS según el resultado (verde = crítico, rojo = pifia)
  let clase = "resultado";
  if (ultima !== null && ultima.natural === caras) {
    clase = clase + " critico";
  } else if (ultima !== null && ultima.natural === 1) {
    clase = clase + " pifia";
  }

  // Lo que se ve. Esto parece HTML pero es JSX: HTML dentro de JavaScript.
  // Diferencias: se escribe className en vez de class, y lo que va entre { }
  // es JavaScript (variables, cálculos…).
  return (
    <div className="dado">
      <h2>{nombre}</h2>
      {/* key cambia en cada tirada: React crea el círculo de nuevo y la animación se repite */}
      <div key={ultima ? ultima.id : "vacio"} className={clase}>
        {ultima ? ultima.total : "–"}
      </div>
      {/* onClick: lo mismo que addEventListener("click", …) del Ejercicio 2 */}
      <button className="boton" onClick={tirar}>
        🎲 Tirar
      </button>
    </div>
  );
}
