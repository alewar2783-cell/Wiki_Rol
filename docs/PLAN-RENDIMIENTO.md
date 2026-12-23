# Páginas largas más rápidas (T8, NFR-02): plan

**Estado:** decidido por Tamara el 2026-12-23. Sin migración. Es la primera de las cuatro tareas que quedan (T8, T6, T9, T10).

**Terminado cuando** una página de 200 bloques, abierta por un jugador en un celular con 4G simulada, muestra el texto en **2 segundos** y termina de cargar antes de los **4**. Hoy: 6,1 y 6,5 (mediana de Lighthouse, [guía F12e](guias/F12e-rendimiento.md)).

En las medidas del medidor: LCP de 2 s o menos e `interactive` de 4 s o menos, mediana de 3 corridas.

## Qué se sabe hoy

- La base ya no es el problema: abrir la página grande tarda unos 0,2 s.
- El navegador recibe 2,3 MB de HTML (187 kB comprimido) y 559 kB de JavaScript.
- **Los bloques que lee un jugador ya se dibujan en el servidor** (`block-view.tsx`), no se vuelven a armar en el celular. El ROADMAP decía «hidratar los bloques», y eso vale solo para las partes con botones.
- Dos sospechosos claros, por el código:
  - **El árbol de la wiki viaja entero en cada página**, como datos para el menú. En la medición eran 1 000 páginas. Desde la T7 el árbol llega completo, así que en el mundo de prueba de 10 000 páginas ahora pesa más.
  - **Cada párrafo lleva su propio botón «Pedir más sobre esto»** (`ask-about-button.tsx`): 200 bloques son 200 componentes que el celular tiene que activar.

Cuánto pesa cada uno no está medido. Por eso el primer paso es medir.

## Pasos, en este orden

1. **Medir por separado.** La misma página con y sin árbol, y con y sin botones, en el mundo de prueba. También anotar cuánto dio después de la T7. Con esto se ordenan los pasos 2 a 5: primero lo que más pese.
2. **El menú pide las ramas al abrirlas.** La página trae solo el primer nivel y el camino hasta donde uno está. El resto se pide al desplegar, y queda guardado mientras la pestaña esté abierta. El buscador, «Mover a…» y las menciones no dependen del menú: hay que revisar uno por uno quién usa el árbol entero (`layout.tsx`, `p/[pageId]/page.tsx`, `wiki/page.tsx`, `people.ts`, `collection-csv.ts`).
3. **Un solo botón «Pedir más sobre esto» para toda la página**, que aparece sobre el párrafo señalado o tocado. Se tiene que poder usar con teclado y con lector de pantalla, como ahora.
4. **El texto primero.** El título, el recuadro de datos y los bloques salen enseguida; «En tu partida…», menciones, capas y notas llegan después, cada uno en su lugar reservado para que la página no salte.
5. **Menos JavaScript de entrada.** El reproductor de audio, los dados, el combate y los bloques de ficha se cargan cuando hacen falta. Además, el navegador no dibuja lo que está fuera de la pantalla (`content-visibility`).
6. **Medir de nuevo** y anotar la tabla de antes y después en la guía F12e.

Si con los pasos 2 a 4 se llega a la meta, el 5 no se hace.

## Qué no puede romperse

- **Un jugador no recibe nada nuevo.** Pedir una rama del menú usa los mismos permisos que `get_world_tree`: una rama oculta y una que no existe responden igual, y el número de hijos cuenta solo lo que esa persona ve.
- El menú sale en el mismo orden, y una página cuyo padre está oculto sigue apareciendo bajo el ancestro visible más cercano.
- Ir a un bloque por su dirección (`#b-…`) sigue funcionando aunque ese bloque todavía no esté dibujado. Buscar en la página con el navegador, también.
- La copia para leer sin internet (T4) no cambia.

## Pruebas

- Unitarias: qué ramas se mandan al abrir una página, y el orden.
- pgTAP solo si hace falta una función nueva en la base. En ese caso la tarea pasa a llevar migración y se avisa.
- e2e: abrir una rama, volver a la página de antes, pedir información sobre un párrafo en 375 px, y el canario.
- La medición final, una vez.

## Riesgos

- El medidor necesita su propio entorno local (`scripts/rendimiento/`), que por defecto escribe en el temporal del sistema. Definir `PERF_DIR` en el disco D.
- Lighthouse simula el celular. La prueba que vale es abrir una página larga en un Android real; la hace Alejo antes de publicar.
