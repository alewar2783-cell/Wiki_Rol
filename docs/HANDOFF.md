# Handoff de Tamara

Actualizado el 2026-12-22 a la noche. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Plan completo: [PLAN-PLANTILLAS.md](PLAN-PLANTILLAS.md).

## Qué sigue

Todo lo de este handoff está publicado: los PR 143 a 148, con sus tres migraciones en la base real. **Las tareas nuevas de Tamara, en orden, están en [ROADMAP.md](ROADMAP.md#pendientes): T1 a T4 antes del 2027-01-01.** Empezar por T1, desde `main` actualizado.

## En qué está cada parte

| Parte | Estado |
| --- | --- |
| Plantillas de ficha (etapas 1 a 3) | En `main`, [PR 143](https://github.com/alewar2783-cell/Wiki_Rol/pull/143) |
| Plantillas de página (etapas 4 y 7) | En `main`, [PR 144](https://github.com/alewar2783-cell/Wiki_Rol/pull/144). Migraciones aplicadas |
| Mapas: borrar una partida o un mundo nombrado en una audiencia | En `main`, [PR 146](https://github.com/alewar2783-cell/Wiki_Rol/pull/146). Alejo autorizó la opción A y la línea extra en `prune_deleted_audience()` |
| 8 plantillas de fábrica y archivos con páginas (etapas 5 y 6) | En `main`, [PR 147](https://github.com/alewar2783-cell/Wiki_Rol/pull/147) |
| Plantilla de resumen de sesión (etapa 8) | Sin empezar: es la T3 del ROADMAP |
| Ofrecer un paquete de plantillas al crear un mundo | Afuera: obliga a tocar el formulario del PR 141. Mientras tanto, «Traer de otro mundo mío» |

No queda trabajo de Tamara sin subir.

## Preguntas para Alejo

Contestadas el 2026-12-22.

1. **Urgente: ¿aplicaste a la base real las migraciones `20261230120000` y `20261230130000` antes de mergear el PR 144?** Si no, hay que hacerlo ya, con respaldo y `--dry-run`.
   Respuesta: sí. Se aplicaron las dos el 2026-12-22, en orden, con respaldo y `--dry-run`, antes de mergear el 144.
2. ¿Das el OK para aplicar a la base real la de mapas, `20261231120000` (PR 146)?
   Respuesta: sí. Aplicada el 2026-12-22 con respaldo y `--dry-run`, y el PR 146 está en `main`.
3. ¿Aprobás los textos de las 8 plantillas, `docs/plantillas-base-textos.md` en el PR 147? Tamara ya los aprobó.
   Respuesta: sí, aprobados tal como están. El PR 147 está en `main`.
4. ¿La plantilla de resumen de sesión (etapa 8), que lleva otra migración, entra antes del 2027-01-01 o después?
   Respuesta: antes. Es la tarea T3 del [ROADMAP](ROADMAP.md#pendientes), después de las mazmorras.
5. ¿Estás de acuerdo con lo recomendado en las decisiones 5, 6 y 7 del [plan](PLAN-PLANTILLAS.md)?
   Respuesta: Alejo no puso objeciones: se sigue lo recomendado.

## Para tener en cuenta

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Sin probar:** la suite completa de e2e, las plantillas en un tema claro, las pantallas del PR 147 a ojo y en celular, y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado; la suite completa, solo si alguien la pide.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
