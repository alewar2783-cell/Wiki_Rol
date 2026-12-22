# Handoff de Tamara

Actualizado el 2026-12-22 a la noche. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Plan completo: [PLAN-PLANTILLAS.md](PLAN-PLANTILLAS.md).

## Orden para publicar

Los jugadores entran el 2027-01-01. Vercel publica solo con cada merge a `main`; mergea Alejo.

1. **[PR 143](https://github.com/alewar2783-cell/Wiki_Rol/pull/143), plantillas de ficha.** Sin migración. Controles en verde: se puede mergear.
2. **[PR 144](https://github.com/alewar2783-cell/Wiki_Rol/pull/144), plantillas de página.** Controles en verde. **Falta que Alejo acepte sus dos migraciones** (`20261230120000` y `20261230130000`) antes del 2027-01-01.
3. **Mapas, borrar una partida.** Rama `claude/mapas-borrar-partida`, migración `20261231120000`. Va después de las del 144.
4. **Plantillas 5 y 6.** Van después del 144, sin migración.

Cada migración, de a una y en ese orden: respaldo del momento, `--dry-run`, aplicarla a la base real y recién entonces mergear.

## En qué está cada parte

| Parte | Rama | Estado |
| --- | --- | --- |
| Plantillas de ficha (etapas 1 a 3) | `claude/plantillas-fichas` | Terminado, PR 143 |
| Plantillas de página (etapas 4 y 7) | `claude/plantillas-paginas` | Terminado, PR 144 |
| Mapas | `claude/mapas-borrar-partida` | Alejo autorizó la opción A y, aparte, una línea más en `prune_deleted_audience()`. En curso: sumar esa línea y su prueba. **El commit `d6946a9` solo no se mergea:** impide borrar algunos mundos |
| Etapa 5: 8 plantillas de fábrica | `claude/plantillas-5-base` | En curso |
| Etapa 6: exportar e importar plantillas de página | `claude/plantillas-6-archivo-paginas` | En curso |
| Etapa 8: plantilla de resumen de sesión | — | Sin empezar. Lleva migración (M3): esperar a que Alejo responda por las del 144 |

Las ramas 5 y 6 salen de `claude/plantillas-paginas`. Las dos tocan `templates-list.tsx` y `es.ts`: unir primero la 5 y después la 6.

## Qué decide cada uno

- **Alejo:** si las migraciones del 144 entran antes del 2027-01-01, y las decisiones 5, 6 y 7 del plan si no está de acuerdo con lo recomendado.
- **Tamara y Alejo:** los textos de las 8 plantillas de fábrica. Son borradores hasta que los aprueben.

## Para tener en cuenta

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Error que ya está en la web:** no se puede borrar un mundo si una página nombra dos audiencias. Lo corrige la línea de mapas. Leyendo el código, también podría frenar el vaciado nocturno de la papelera; no está probado.
- **Sin probar:** la suite completa de e2e, las plantillas en un tema claro y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado; la suite completa, solo si alguien la pide.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
