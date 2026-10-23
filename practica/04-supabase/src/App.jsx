// COMPONENTE App: pide la lista de personajes a Supabase y la muestra como tarjetas
// (una "vista de galería" en miniatura, como la que tendrá la wiki).

import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";

export default function App() {
  // Tres memorias (estados), porque pedir datos por internet tiene tres momentos:
  const [personajes, setPersonajes] = useState([]); // los datos que llegan
  const [cargando, setCargando] = useState(true); //   ¿estamos esperando?
  const [error, setError] = useState(null); //         ¿algo salió mal?

  // useEffect = "haz esto DESPUÉS de dibujar el componente".
  // Lo usamos para pedir los datos una sola vez, al abrir la página.
  // El [] del final significa: "solo la primera vez, no en cada redibujo".
  useEffect(function () {
    // async/await: pedir datos tarda (aunque sean milisegundos).
    // "await" significa "espera aquí a que llegue la respuesta y luego sigue".
    async function cargarPersonajes() {
      // Esto es como decirle a la base de datos:
      // "de la tabla personajes, dame todas las columnas, ordenadas por nombre"
      const respuesta = await supabase
        .from("personajes")
        .select("*")
        .order("nombre");

      if (respuesta.error) {
        setError(respuesta.error.message);
      } else {
        setPersonajes(respuesta.data);
      }
      setCargando(false);
    }

    cargarPersonajes();
  }, []);

  // Según el momento, se muestra una cosa u otra
  if (cargando) {
    return <p className="aviso">Cargando personajes…</p>;
  }

  if (error) {
    return (
      <p className="aviso aviso-error">
        No se pudo leer la base de datos: {error}
        <br />
        ¿Está encendido Docker y corriendo <code>pnpm db:start</code>?
      </p>
    );
  }

  return (
    <main className="pagina">
      <h1>Personajes</h1>
      <p className="subtitulo">
        {personajes.length} personajes leídos desde la base de datos de Supabase en tu PC
      </p>

      <div className="galeria">
        {/* Una tarjeta por cada fila de la tabla. key = el id único de la fila */}
        {personajes.map((personaje) => (
          <article key={personaje.id} className="tarjeta">
            {/* La inicial del nombre hace de "retrato" */}
            <div className="retrato">{personaje.nombre.charAt(0)}</div>
            <h2>{personaje.nombre}</h2>
            <table>
              <tbody>
                <tr>
                  <th>Raza</th>
                  <td>{personaje.raza}</td>
                </tr>
                <tr>
                  <th>Clase</th>
                  <td>{personaje.clase}</td>
                </tr>
                <tr>
                  <th>Nivel</th>
                  <td>{personaje.nivel}</td>
                </tr>
              </tbody>
            </table>
            {personaje.descripcion && <p className="descripcion">{personaje.descripcion}</p>}
          </article>
        ))}
      </div>
    </main>
  );
}
