// EJERCICIO 2 — JavaScript: el comportamiento de la página
//
// Las líneas que empiezan con // son comentarios (el navegador las ignora).
// Cada instrucción termina con ;  (como el punto final de una frase).

// ---------- 1. Encontrar los elementos de la página ----------
// "const" crea una VARIABLE: un nombre que guarda algo para usarlo después.
// document.querySelector("#nombre") busca en el HTML el elemento con id="nombre".
const boton = document.querySelector("#boton-tirar");
const resultado = document.querySelector("#resultado");
const mensaje = document.querySelector("#mensaje");
const historial = document.querySelector("#historial");

// Los botones de los retos (cada uno tiene su id en index.html)
const botonD6 = document.querySelector("#boton-d6");
const botonD14 = document.querySelector("#boton-d14");
const botonModificador = document.querySelector("#boton-modificador");
const botonVentaja = document.querySelector("#boton-ventaja");

// ---------- 2. Una FUNCIÓN que tira un dado ----------
// Una función es una receta con nombre: le das ingredientes (aquí, "caras")
// y te devuelve un resultado (con "return").
//
// Math.random() da un número decimal al azar entre 0 y 0,999…
//   × caras        → entre 0 y 19,999… (si caras = 20)
//   Math.floor()   → quita los decimales: 0, 1, 2 … 19
//   + 1            → 1, 2, 3 … 20
//
// Nota: en la wiki de verdad los dados se tiran en el SERVIDOR, para que
// nadie pueda hacer trampa desde su navegador (STRUCTURE ADR-006).
function tirarDado(caras) {
  return Math.floor(Math.random() * caras) + 1;
}

// ---------- 3. Una función que MUESTRA la tirada ----------
// Ahora recibe más ingredientes, para servir a todos los botones:
//   nombre  → qué se tiró ("d6", "d20 + 3"…), para el historial
//   total   → el número que se muestra en grande
//   natural → lo que salió en el dado, sin sumar nada (para saber si es crítico)
//   caras   → cuántas caras tiene el dado (el máximo = crítico)
//   detalle → explicación opcional, p. ej. "[14] + 3"
function mostrarTirada(nombre, total, natural, caras, detalle) {
  // .textContent cambia el texto que se ve dentro de un elemento
  resultado.textContent = total;

  // .classList añade o quita clases de CSS (cambian el color, ver estilos.css)
  resultado.classList.remove("critico", "pifia");

  // "if" = "si pasa esto, haz aquello". === significa "es exactamente igual a".
  // El crítico es sacar el máximo del dado (20 en un d20, 6 en un d6…).
  if (natural === caras) {
    resultado.classList.add("critico");
    mensaje.textContent = "¡Crítico!";
  } else if (natural === 1) {
    resultado.classList.add("pifia");
    mensaje.textContent = "¡Pifia!";
  } else {
    mensaje.textContent = nombre + ": sacaste " + total;
  }

  // Pequeña animación de "salto" del número
  resultado.animate(
    [{ transform: "scale(0.6) rotate(-20deg)" }, { transform: "scale(1) rotate(0)" }],
    { duration: 250, easing: "ease-out" }
  );

  // Añadir una línea al historial:
  // document.createElement("li") fabrica un elemento <li> nuevo…
  const linea = document.createElement("li");
  linea.textContent = nombre + " → " + total;
  // Si hay detalle, se añade entre paréntesis
  if (detalle) {
    linea.textContent = linea.textContent + "  (" + detalle + ")";
  }
  // …y .prepend() lo pone al PRINCIPIO de la lista (la tirada más nueva arriba).
  historial.prepend(linea);

  // Guardar solo las 10 últimas: si hay más, quitar la última de la lista.
  if (historial.children.length > 10) {
    historial.lastElementChild.remove();
  }
}

// ---------- 4. Escuchar los clics ----------
// addEventListener = "cuando pase este EVENTO, ejecuta esta función".

// Botón original: d20
boton.addEventListener("click", function () {
  const valor = tirarDado(20);
  mostrarTirada("d20", valor, valor, 20);
});

// RETO 1 — Un d6: mismo código, solo cambia el número de caras.
botonD6.addEventListener("click", function () {
  const valor = tirarDado(6);
  mostrarTirada("d6", valor, valor, 6);
});

// RETO 2 — Un d14 (uno de los dados raros de tu sistema).
botonD14.addEventListener("click", function () {
  const valor = tirarDado(14);
  mostrarTirada("d14", valor, valor, 14);
});

// RETO 3 — d20 + 3: tiramos el dado y LUEGO sumamos el modificador.
// El crítico se mira en el dado "natural" (sin el +3): un 17 + 3 = 20 NO es crítico.
botonModificador.addEventListener("click", function () {
  const modificador = 3;
  const natural = tirarDado(20);
  const total = natural + modificador;
  mostrarTirada("d20 + 3", total, natural, 20, "[" + natural + "] + " + modificador);
});

// RETO 4 — Ventaja (2d20kh1): tirar DOS d20 y quedarse con el MAYOR.
// Math.max(a, b) devuelve el mayor de los dos números.
botonVentaja.addEventListener("click", function () {
  const primero = tirarDado(20);
  const segundo = tirarDado(20);
  const mayor = Math.max(primero, segundo);
  mostrarTirada("2d20kh1", mayor, mayor, 20, "salieron " + primero + " y " + segundo + ", se queda el " + mayor);
});
