# F12e — Rendimiento: medir primero

Esta entrega **solo mide**. No arregla nada. Responde: ¿aguanta la wiki el tamaño que prometen los requisitos?

- **NFR-02:** una página típica (menos de 200 bloques) queda lista en menos de 2 s en 4G, y la búsqueda responde en menos de 300 ms con 10 000 páginas.
- **NFR-03:** escala objetivo por mundo: 5 000 páginas, 100 000 bloques, 10 usuarios a la vez.

## Veredicto corto

| Pregunta | Resultado |
|---|---|
| Búsqueda en la base con 10 000 páginas (p95) | ✔ cumple: 130 ms o menos (límite 300 ms), jugador y GM |
| Búsqueda abierta en el navegador | ~405 ms hasta ver el primer resultado (incluye 150 ms de espera al escribir) |
| Abrir una página grande en el navegador (4G simulada) | ✘ **5,6 s** hasta quedar lista (límite 2 s) |
| Árbol del mundo (`get_world_tree`) | ✘ jugador ~5,8 s; **GM: falla por tiempo (8 s) siempre** |
| Grafo del mundo entero (`get_graph` sin centro) | ✘ falla por tiempo (8 s) siempre |
| Grafo centrado en una página | 2,8–4,0 s (solo se reporta, sin límite en la spec) |
| `/panel` | ~3,9 s hasta interactivo (puntaje 100, LCP 0,9 s) |

**Lo que está bien:** la búsqueda (índice de texto) y leer una página con sus 200 bloques (~140 ms).
**Lo que no:** todo lo que depende de calcular «qué páginas puede ver esta persona» sobre las 10 000 páginas.

## Cómo se midió

1. Se levantó un **segundo Supabase local, aparte** (`wiki-rol-perf`, puertos 55321/55322…), descartable. Tu base real (54321/54322) nunca se toca: los scripts se niegan a correr contra ella.
2. Se sembró un mundo «Rendimiento» con **10 000 páginas, 100 000 bloques, 33 330 enlaces**. Para el jugador, 9 000 páginas son visibles. Una «Página grande» tiene exactamente 200 bloques.
3. **Base de datos:** `medir-db.mjs` llama a las mismas funciones que usa la app (búsqueda, abrir página, grafo), como jugador y como GM. 1 corrida de calentamiento + 20 medidas por operación; el veredicto usa p95.
4. **Navegador:** `medir-web.mjs` arma la app, inicia sesión como jugador y corre Lighthouse (perfil móvil por defecto, 4G simulada, CPU 4× más lenta) 3 veces por pantalla; se toma la mediana. La búsqueda se mide aparte con Playwright, sin simulación, porque Lighthouse no puede abrir el diálogo.
5. Al final se borra el stack aparte.

Datos de los números: `resultados-db.json` y `resultados-web.json` quedaron en la carpeta temporal (`%LOCALAPPDATA%\Temp\wiki-rol-perf`), que se borra con `down`.

## Resultados de la base (jugador ve 9 000 de 10 000 páginas)

| Operación | p50 ms | p95 ms | Límite | |
|---|---|---|---|---|
| búsqueda «dragon» | 63 | 88 | 300 | ✔ |
| búsqueda «dragón» | 62 | 65 | 300 | ✔ |
| búsqueda «drag» | 63 | 67 | 300 | ✔ |
| búsqueda «reino traidor» | 45 | 48 | 300 | ✔ |
| búsqueda de 200 caracteres | 31 | 32 | 300 | ✔ |
| búsqueda sin resultados | 15 | 22 | 300 | ✔ |
| búsqueda «a» (una letra) | 110 | 127 | 300 | ✔ |
| abrir página grande (total) | 5 984 | 6 348 | solo se reporta | |
| · árbol del mundo | 5 839 | 6 193 | | |
| · ficha de la página | 5,9 | 7,8 | | |
| · 200 bloques | 137 | 149 | | |
| grafo entero, 1 y 2 saltos | 8 005 | 8 007 | | ✘ timeout |
| grafo centrado, 1 salto / 2 saltos | 2 849 / 3 032 | 3 069 / 3 178 | | |

El **GM** tiene la misma búsqueda (≤128 ms) pero el árbol del mundo **supera el tope de 8 s del servidor en las 20 corridas**, así que a él abrir una página le falla en este tamaño. Centrado en la página grande el grafo tarda 3,6–4,0 s.

## Por qué falla (plan `EXPLAIN`)

En `get_world_tree` y `get_graph` la función `can_see(...)` se evalúa **fila por fila** sobre las 10 000 páginas (unas 84 000 llamadas anidadas para el árbol). Con 10 000 páginas la consulta tarda ~18 s con el registro de planes activado (más lento que sin él, pero la misma forma). Los planes crudos estaban en la carpeta temporal (`plan-tree-*.sql`, `plan-graph1-*.sql`).

## Después del arreglo A1 (2026-12-18): visibilidad calculada una vez

**Qué se hizo:** la migración `20261218120000_visibilidad_rapida.sql` reutiliza `viewer_scope(mundo)` y `scope_sees` (de la búsqueda: averiguan una sola vez quién pregunta y aplican la regla de `can_see` sin llamadas por fila) y agrega `active_scope(mundo)` y `scope_knows`, que aplican la regla de `known_by_active` con la participación activa ya calculada. `get_world_tree` y `get_graph` se reescribieron para usarlas (misma firma, mismas respuestas). `can_see`, `known_by_active` y las reglas RLS no cambiaron.

**Causa medida antes de tocar nada** (`EXPLAIN ANALYZE`, jugador que ve 8 764 páginas): el árbol tardaba 6,2 s; el filtro `can_see` fila por fila costaba 3,4 s (≈0,35 ms por página, porque cada llamada vuelve a consultar `auth.uid()` y las listas de mundos y participaciones), y `known_by_active` fila por fila sumaba unos 3 s más (para el GM pesa además `acts_as_gm()` por fila, según la auditoría). Leer las 10 000 filas sin filtrar: 2 ms. La hipótesis del ROADMAP se confirmó y se sumó `known_by_active`.

Mismos scripts (`medir-db.mjs`, 20 corridas, p95, mundo de 10 000 páginas):

| Operación (p95) | Antes | Después | Meta |
|---|---|---|---|
| Árbol del mundo, jugador | 6 193 ms | **44 ms** | < 1 s ✔ |
| Árbol del mundo, GM | falla (8 s) | **51 ms** | < 1 s ✔ |
| Abrir página grande (base de datos), jugador | 6 348 ms | **208 ms** | — |
| Abrir página grande (base de datos), GM | falla | **214 ms** | — |
| Grafo del mundo entero, jugador | falla (8 s) | **177 ms** | — |
| Grafo del mundo entero, GM | falla (8 s) | **242–270 ms** | — |
| Grafo centrado (1 / 2 saltos), jugador | 3 069 / 3 178 ms | **104 / 253 ms** | — |
| Grafo centrado (1 / 2 saltos), GM | 3,6–4,0 s | **123 / 265 ms** | — |
| Búsqueda (peor caso, jugador) | 127 ms | 199 ms (ruido; sin cambios en el código) | < 300 ms ✔ |

**En el navegador (Lighthouse, 4G simulada, jugador) la meta de «página grande < 2 s» NO se cumple:** mediana **6,5 s** hasta interactiva (antes 5,6 s; el servidor ya responde en ~0,23 s). La base de datos dejó de ser el cuello de botella; lo que queda es del cliente: FCP 1,7 s, LCP 6,1 s, el HTML pesa 2,3 MB (187 kB comprimido) y 559 kB de JavaScript, y el tiempo se va en hidratar y dibujar los 200 bloques. Es un trabajo aparte (cliente / bloques), fuera de A1. El `/panel` sigue en ~3,9 s.

**Pendiente que sigue abierto:** PostgREST corta las respuestas a `max_rows` (1 000 en el Supabase aparte; el valor por defecto de Supabase también es 1 000), así que el **árbol del mundo llega recortado a 1 000 páginas** en mundos grandes (se vio en el HTML: 1 000 nodos). Falta paginar o subir el límite.

**Prueba de seguridad:** `supabase/tests/visibilidad_rapida.test.sql` compara, para GM, GM «viendo como» Lyra y Nube, Ana, Bruno, Dani (otra campaña y partida) y Carla (ajena al mundo), con audiencias `all`/`gm`/`custom`/`private` y páginas de alcance de campaña y partida: `can_see` vs `scope_sees` fila por fila (páginas, bloques, definiciones, valores y enlaces), `known_by_active` vs `scope_knows`, el árbol nuevo vs una copia del cuerpo anterior, y `get_graph` nuevo vs el anterior (entero, con huérfanas, local a 1 y 3 saltos). Se comprobó que detecta una fuga: al romper a propósito la regla `custom`, falla en 23 comprobaciones.

## Qué no se midió

- **10 usuarios a la vez** (NFR-03): fuera de alcance de esta entrega.
- **Red real y Vercel:** Lighthouse simula la red; el cómputo del servidor fue en tu PC, no en Vercel gratis.
- **Navegador como GM:** solo se midió el jugador.
- **Mundo de 5 000 páginas** (la escala objetivo): se midió con 10 000 (el doble) para tener margen. A mitad de tamaño los tiempos serán menores, pero no se midió.

## Página larga en el celular (T8, 2026-12-23)

La misma página de 200 bloques en el mundo de 10 000 páginas, como jugador. «Red frenada» retiene de verdad la red y el procesador (`--throttling-method=devtools`); «simulada» es la cuenta de Lighthouse que usa `medir-web.mjs`.

| | Antes | Ahora | Meta |
|---|---|---|---|
| Texto a la vista, red frenada | 14,9 s | **2,5 s** | 2 s |
| Todo cargado, red frenada | 27,0 s | **5,1 s** | 4 s |
| Texto a la vista, simulada | 13,5 s | **4,3 s** | 2 s |
| Todo cargado, simulada | 23,4 s | **4,4 s** | 4 s |
| HTML (comprimido) | 22 MB (1 640 kB) | 0,35 MB (68 kB) | |
| JavaScript | 711 kB | 364 kB | |

«Ahora» es la mediana de 3 corridas; «Antes», una sola. La PC tenía otros entornos de Docker abiertos.

**Qué era.** El menú: desde la T7 viajaba entero, tres veces (dibujado, como árbol y como lista de tarjetas), dentro de cada página. Los botones de «Pedir más» casi no pesaban y no se tocaron.

**Qué se hizo**

- El menú se pide aparte, a `GET /w/<mundo>/menu`: enseguida en la PC y al primer toque en el celular.
- El texto ya no espera al árbol, las menciones, las capas ni los eventos: llegan después.
- El código del editor, las herramientas del GM y los bloques especiales baja solo cuando la página los usa (`lazy-tools.tsx`, `lazy-blocks.tsx`).
- Siete secciones grandes de textos salieron de `es.ts`.

**Qué queda** para llegar a la meta: `zod` (33 kB), más textos de `es.ts` y las tipografías (76 kB). Cada uno ahorra una o dos décimas. Falta también medir en un Android real y en Vercel.

## Lo que quedaba por arreglar (los puntos 1 y 2 se hicieron en A1, ver arriba)

1. **Árbol del mundo** (`get_world_tree`): hace fallar al GM y lleva al jugador a 6 s. Es lo que domina abrir cualquier página. Idea: calcular la visibilidad una sola vez por página en vez de por cada llamada anidada.
2. **Grafo del mundo entero** (`get_graph` sin centro): falla por tiempo. Misma causa; además PostgREST corta el árbol a 1 000 filas.
3. **Página grande en el navegador:** 5,6 s hasta interactiva; parte es el árbol, parte JavaScript (559 kB). Se re-mide tras el arreglo 1.
4. Opcional: pasar la búsqueda de ~405 ms a menos de 300 ms. La base responde en ~65 ms; el resto es la espera de 150 ms al escribir y el viaje de red de la app.

## Cómo repetirlo (Docker Desktop abierto, desde la raíz, en Git Bash)

```bash
MSYS_NO_PATHCONV=1 node scripts/rendimiento/entorno.mjs up      # ~1 min
MSYS_NO_PATHCONV=1 node scripts/rendimiento/entorno.mjs seed    # ~3 min
node scripts/rendimiento/medir-db.mjs                           # ~20 min (hay timeouts de 8 s)
# next build con las variables del stack aparte (ver cabecera de medir-web.mjs), luego:
node scripts/rendimiento/medir-web.mjs                          # ~5 min
MSYS_NO_PATHCONV=1 node scripts/rendimiento/entorno.mjs down    # borra todo
```

Lighthouse se usa vía `npx` (no es dependencia del proyecto).

## Pendientes menores del medidor

- La guarda «el jugador ve menos que el GM» corre después de medir al jugador.
- `next build` incrusta la URL de Supabase: hay que hacerlo con las variables del stack aparte (si no, mediría otra base).
- El selector de bloques cuenta 204 (no 200) por posible doble conteo; el texto de 34 329 caracteres confirma que están todos.
