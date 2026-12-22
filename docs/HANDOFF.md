# Handoff de Tamara

Actualizado el 2026-12-22 a la noche. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Plan completo: [PLAN-PLANTILLAS.md](PLAN-PLANTILLAS.md).

## Orden para publicar

Los jugadores entran el 2027-01-01. Vercel publica solo con cada merge a `main`; mergea Alejo.

1. **Confirmar las migraciones del [PR 144](https://github.com/alewar2783-cell/Wiki_Rol/pull/144).** El PR ya está en `main`. Desde acá no se puede ver si `20261230120000` y `20261230130000` se aplicaron a la base real. Si no se aplicaron, es lo primero: sin ellas, las plantillas de página pueden fallar en la web.
2. **[PR 146](https://github.com/alewar2783-cell/Wiki_Rol/pull/146), mapas.** Lleva la migración `20261231120000`, que se aplica después de las dos anteriores y antes de mergear.
3. **[PR 147](https://github.com/alewar2783-cell/Wiki_Rol/pull/147), base de fábrica y archivos de plantillas de página.** Sin migración, pero necesita las del 144. Antes, Alejo aprueba los textos.

El 146 y el 147 no dependen entre sí. Cada migración, de a una y en ese orden: OK de Alejo, respaldo del momento, `--dry-run`, aplicarla a la base real y recién entonces mergear.

## En qué está cada parte

| Parte | Estado |
| --- | --- |
| Plantillas de ficha (etapas 1 a 3) | En `main`, [PR 143](https://github.com/alewar2783-cell/Wiki_Rol/pull/143) |
| Plantillas de página (etapas 4 y 7) | En `main`, [PR 144](https://github.com/alewar2783-cell/Wiki_Rol/pull/144). Falta confirmar sus migraciones |
| Mapas: borrar una partida o un mundo nombrado en una audiencia | Terminado, [PR 146](https://github.com/alewar2783-cell/Wiki_Rol/pull/146). Alejo autorizó la opción A y la línea extra en `prune_deleted_audience()` |
| 8 plantillas de fábrica y archivos con páginas (etapas 5 y 6) | Terminado, [PR 147](https://github.com/alewar2783-cell/Wiki_Rol/pull/147) |
| Plantilla de resumen de sesión (etapa 8) | Sin empezar. Lleva migración (M3) |
| Ofrecer un paquete de plantillas al crear un mundo | Afuera: obliga a tocar el formulario del PR 141. Mientras tanto, «Traer de otro mundo mío» |

No queda trabajo de Tamara sin subir.

## Preguntas para Alejo

Se contestan acá mismo, después de «Respuesta:», o en un comentario del PR 148.

1. **Urgente: ¿aplicaste a la base real las migraciones `20261230120000` y `20261230130000` antes de mergear el PR 144?** Si no, hay que hacerlo ya, con respaldo y `--dry-run`.
   Respuesta:
2. ¿Das el OK para aplicar a la base real la de mapas, `20261231120000` (PR 146)?
   Respuesta:
3. ¿Aprobás los textos de las 8 plantillas, `docs/plantillas-base-textos.md` en el PR 147? Tamara ya los aprobó.
   Respuesta:
4. ¿La plantilla de resumen de sesión (etapa 8), que lleva otra migración, entra antes del 2027-01-01 o después?
   Respuesta:
5. ¿Estás de acuerdo con lo recomendado en las decisiones 5, 6 y 7 del [plan](PLAN-PLANTILLAS.md)?
   Respuesta:

## Para tener en cuenta

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Error que ya está en la web:** no se puede borrar un mundo si una página nombra dos audiencias. Lo corrige el PR 146. Leyendo el código, también podría frenar el vaciado nocturno de la papelera; no está probado.
- **Sin probar:** la suite completa de e2e, las plantillas en un tema claro, las pantallas del PR 147 a ojo y en celular, y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado; la suite completa, solo si alguien la pide.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
