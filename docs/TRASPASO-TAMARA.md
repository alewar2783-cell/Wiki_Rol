# Traspaso de Tamara: rediseño v3 y correcciones (2026-12-22)

Para quien siga, persona o Claude. Las reglas están en [AGENTS.md](../AGENTS.md); el traspaso general, en [TRASPASO.md](TRASPASO.md).

## Dónde está el trabajo

Todo está subido en ramas, **sin PR y sin publicar**. Nada de esto está en `main`.

| Rama | Qué tiene |
| --- | --- |
| `tamara/v4-todo` | **Seguir desde acá.** Junta lo de abajo y parte de `tamara/v3-publicar` |
| `tamara/v3-publicar` | El rediseño v3 unido con `main` hasta el PR 123, y sus e2e. Lo lleva otra sesión de Tamara |
| `tamara/v4-ficha` | Puntos 5, 7, 8 y 9 |
| `tamara/v4-paginas` | Puntos 2, 3 y 4 |
| `tamara/v4-lienzo` | Punto 1 |
| `tamara/v4-ajustes` | Puntos 11 y 12 |
| `tamara/v4-moldes` | Punto 13: [PLAN-PLANTILLAS.md](PLAN-PLANTILLAS.md) |
| `tamara/e2e-al-dia` | Borrador de e2e viejos, sin terminar. Comparar con los de `v3-publicar` antes de usarlo |

Ninguna rama agrega migraciones propias. `main` sumó después el combate en vivo (PR 125): falta unirlo.

## Las 13 correcciones de Tamara

| # | Pedido | Estado |
| --- | --- | --- |
| 1 | Arrastrar tarjetas del panel lateral al lienzo | Hecho y probado con ratón. Falta ver en pantalla que una tarjeta repetida se mueva (`6b42071`), celular y «Ver como…» |
| 2 | Carpeta «Sin agrupar» con filtros por tipo | Hecho y probado |
| 3 | Contenido de carpeta en galería o tabla | Hecho y probado |
| 4 | Página de lectura ordenada | Hecho. Volver a mirar los arreglos de `fd3efe7`: cápsula a 375 px, y fondo, foco y Escape del cajón |
| 5 | Recursos editables | Hecho. Falta probar que se guarde una barra editada |
| 6 | Ficha con información | Datos de muestra locales, no van al repo |
| 7 | Quitar «Efectos activos» | Hecho: queda solo «Efectos de estado» |
| 8 | Panel de habilidad más corto | Hecho. Falta mirar una con costo y tirada |
| 9 | Economía: moneda propia | Hecho. Falta comprobarlo con una moneda propia |
| 10 | Nombre para la tirada | Hecho. Falta tirar con nombre y ver el registro |
| 11 | Ajustes del mundo | Hecho. Falta terminar de revisarlo en pantalla |
| 12 | Campañas y partidas | Hecho. Falta terminar de revisarlo en pantalla |
| 13 | Plan de plantillas | Escrito. «Plantillas» que crean «tarjetas» de dos tipos, ficha o página; Expansiones va aparte |

Detalles pedidos después para la ficha: títulos de Resumen que se cortan, dos botones en azul de enlace y «Subir portada» desde «Imágenes». Ver el historial de `tamara/v4-ficha`.

## Qué falta, en orden

1. Unir `main` (PR 125) en `tamara/v4-todo`.
2. Terminar las comprobaciones de la tabla, en compu y celular, con GM y con una jugadora.
3. Poner al día los e2e (abajo) y correr `pnpm verificar` completo. Todavía no se corrió con estas ramas.
4. Repasar los temas claros.
5. Abrir los PR desde las ramas por tema, no uno solo: el conjunto es grande. Primero `v3-publicar`.

## e2e que hay que cambiar

- **Páginas:** `openGmTools` en `helpers.ts` ahora es un botón. «Más ajustes» ya no existe: collection-csv, dungeons, fog, image-editor, page-header y wiki-home. En timeline hay que abrir el cajón. «Relacionado» puede repetir enlaces: canary, graph y graph-edit.
- **Ajustes:** `lobosSheetHref` (`helpers.ts`), canary y sheets deben abrir la partida; textos nuevos en sheets e inventory; abilities («Avisar» y «Bloquear») y effects («Editar: Receta de efectos del mundo»).
- **Lienzo:** no hay ninguno de arrastre; conviene sumarlo.

## Lo que pide migración (Alejo)

Pendientes y etiquetas del diario, Personajes que conocí, ancladas, estrella en recordatorios, turnos en los estados, notas del GM, orden de galería, historial de «Ahora», invocaciones, sesiones en el calendario, grupos en una partida, «Oculta» por mazmorra, distinguir NPC, duplicar página, tamaño de secciones y menciones en el grafo.
