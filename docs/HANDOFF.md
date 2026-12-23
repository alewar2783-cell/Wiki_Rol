# Handoff de Tamara

Actualizado el 2026-12-23 por Alejo. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Todas las tareas: [ROADMAP.md](ROADMAP.md#pendientes).

## Qué sigue

1. **Unir `main` a tu rama antes de seguir.** Entraron cambios grandes en las fichas y en `src/i18n/es.ts`.
2. **T3, plantilla de resumen de sesión.** Migración reservada: `20261231140000`. Es lo último grande antes del 2027-01-01; desde el 30 de diciembre solo se publican arreglos.
3. **En enero:** T4, leer sin internet, con el [diseño](PLAN-SIN-INTERNET.md) ya aprobado. Después, T5 a T10 en el orden del ROADMAP.
4. **T11, enlaces lindos:** el [plan](PLAN-ENLACES.md) está aprobado, también para enero. Falta acordar entre los dos quién lo hace; lo más probable es que sea Tamara. Su número de migración se elige al empezar, cuando la T3 esté publicada.

## En qué está cada parte

| Parte | Estado |
| --- | --- |
| T1, dirigir mazmorras sin accidentes | En la web, [PR 151](https://github.com/alewar2783-cell/Wiki_Rol/pull/151) |
| T2, que el jugador no se entere de más | En la web, [PR 153](https://github.com/alewar2783-cell/Wiki_Rol/pull/153). Migración `20261231130000` aplicada con respaldo |
| T3, plantilla de resumen de sesión | Sin subir todavía |
| T4, leer sin internet | Diseño aprobado, sin código |
| T11, enlaces lindos | Plan aprobado, sin código |
| Plantillas y mapas (PR 143 a 148) | En la web, con sus migraciones |
| Ofrecer un paquete de plantillas al crear un mundo | Afuera: obliga a tocar el formulario del PR 141. Mientras tanto, «Traer de otro mundo mío» |

No hay ningún PR abierto. T1 y T2 se probaron unidas a la ficha nueva: base completa y los e2e de mazmorras, todo en verde.

## Qué cambió en las fichas (PR 152)

Lo hizo Alejo, con las migraciones `20261231125500`, `20261231125600` y `20261231125700`.

- **Una habilidad o un objeto se abre como pestaña** dentro de la ventana, ya no en un panel lateral. En los e2e se busca como `article`, no como `complementary`.
- **Categorías de habilidades anidadas** con « / » (`src/lib/sheets/abilities.ts`). «X por aprender» se muestra dentro de X.
- **Pestañas propias** con bloques de página, habilidades, objetos y módulos.
- **Diario** por capítulo y por día de la historia. Los días salen de los títulos que empiezan con «Día» (`src/lib/journal-days.ts`). La plantilla de resumen de la T3 es de sesiones: no debería cruzarse, pero conviene saberlo.
- **Recursos** como barra, puntitos, casillas, número o espacios por nivel, y módulos que cada jugador acomoda.
- Se sacaron los botones «Pasó una ronda» y «Descansé».

## Decisiones de Alejo

**Leer sin internet (2026-12-23):** las cuatro recomendaciones. Apagado por defecto, 7 días como máximo sin conexión, el GM queda afuera de la primera versión, y se programa en enero.

**Enlaces lindos (2026-12-23):** las tres recomendaciones. Solo la partida en la dirección, sin la campaña; títulos repetidos permitidos, con un aviso que mira solo lo que esa persona ve; y en enero.

**Las del 2026-12-22, todas cerradas:** migraciones de los PR 144 y 146 aplicadas antes de mergear, textos de las 8 plantillas aprobados, y se sigue lo recomendado en las decisiones 5, 6 y 7 del [plan de plantillas](PLAN-PLANTILLAS.md).

## Para tener en cuenta

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Sin probar:** la suite completa de e2e, las plantillas en un tema claro, las pantallas del PR 147 a ojo y en celular, y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado. La suite completa la corre Alejo una vez, el 29 o el 30.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
