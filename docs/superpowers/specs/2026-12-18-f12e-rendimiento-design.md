# F12e — Rendimiento: medir primero (diseño)

Parte B2 de F12 («Cómodo de usar»). Cubre NFR-02 y NFR-03. Accesibilidad (NFR-05) va aparte.

## Por qué

La spec pide:

- **NFR-02:** página típica (< 200 bloques) interactiva en < 2 s en 4G; búsqueda con resultados en < 300 ms con 10 000 páginas.
- **NFR-03:** escala objetivo por mundo: 5 000 páginas, 100 000 bloques, 10 usuarios simultáneos.

Hoy nadie midió nada de eso (solo `get_graph`, ≈ 0,8 s en el mundo demo, G-05). El usuario no
nota ningún problema puntual: quiere cumplir la spec antes de que el mundo crezca.

## Objetivos

- Saber con números si se cumplen los dos límites de NFR-02 a la escala de NFR-03.
- Dejar un script repetible para volver a medir cuando el mundo crezca.
- Un informe en `docs/guias/` con los números, el método y qué falló (si algo falló).

## No-objetivos

- **No se arregla nada en esta entrega.** Si algo no cumple, el informe lo dice y el arreglo es una
  entrega aparte con su propio diseño y visto bueno. Si todo cumple, la entrega queda en «medido y documentado».
- No se mide la nube (Supabase/Vercel reales) ni se toca el mundo del usuario.
- No se mide concurrencia real de 10 usuarios (solo se anota como no medido, salvo que sobre tiempo: ver Qué se mide).

## Antipropósitos

- Tocar la base local compartida con otras sesiones (`supabase_db_wiki-rol`, puerto 54322) o sus datos.
- Dejar contenedores, datos falsos o dumps colgados al terminar.
- Números que no valen: medir sin `can_see`/RLS reales o logueado como dueño en vez de como jugador.

## Enfoque elegido (Opción A)

Segundo Supabase local, aparte del del usuario: otro `project_id` y otros puertos, en una carpeta
temporal fuera del repo (el `supabase/config.toml` del repo no se toca ni se commitea). Se le aplican
las 119 migraciones reales, se carga un mundo grande con SQL (`generate_series`) y se mide.

Descartadas: **B** (Postgres suelta con las tablas; hay que inventar `auth.*`, los permisos dependen de
`auth.uid()` y los números no se pueden creer) y **C** (medir en la nube: arriesga datos reales y la cuota gratis).

## Qué se mide

Base de datos, logueado como **jugador** (el caso más lento: filtra lo oculto) y como GM:

1. Búsqueda global (`src/server/actions/search.ts`) con 10 000 páginas: tiempo p50/p95 de varias consultas
   (una palabra común, un prefijo, una frase, sin resultados). Límite: 300 ms.
2. Las consultas que dispara abrir una página de ~200 bloques (árbol, bloques, menciones, backlinks).
3. `get_graph` en el mundo grande (referencia: 0,8 s en demo).
4. Si algo sale lento: `EXPLAIN (ANALYZE, BUFFERS)` para decir *por qué*.

Navegador (Lighthouse en perfil móvil con 4G simulado, sobre `next build` + `next start` apuntando al
Supabase aparte): una página de ~200 bloques, el panel y la búsqueda. Límite: interactiva < 2 s.
Además, tamaño de JavaScript que baja cada pantalla (salida de `next build`).

## Las partes

- `scripts/rendimiento/` (nuevo): generador del mundo grande (SQL), medidor de base (Node, con `pg`) y receta para Lighthouse. Se corre a mano; no entra al CI.
- `docs/guias/F12e-rendimiento.md`: método, tabla de resultados contra los límites, y qué queda por arreglar.
- `docs/ROADMAP.md`: línea «Hecho 12e».

## Decisiones mías (a corregir)

- Mundo falso con texto de relleno en español de longitud realista y ~10 % de las páginas ocultas para jugadores, para que `can_see` trabaje.
- Se reporta mediana y p95 de 20 corridas tras una de calentamiento; no una sola medición.
- Lighthouse vía `npx lighthouse` (sin instalarlo como dependencia del proyecto).
- Concurrencia de 10 usuarios: fuera de alcance salvo que el resto salga rápido; se anota «no medido».

## Aprobación

Pendiente del usuario.
