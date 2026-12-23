# Handoff de Tamara

Actualizado el 2026-12-23 por Tamara. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Todas las tareas: [ROADMAP.md](ROADMAP.md#pendientes).

## Qué sigue

**Cambio de plan (Tamara, 2026-12-23):** lo que estaba para enero se adelanta. T3, T4 y T11 se programan ahora, cada una en su PR. **Cuándo se publica lo sigue decidiendo Alejo:** desde el 30 de diciembre, solo arreglos.

**Orden para publicar** (los PR abiertos están en [GitHub](https://github.com/alewar2783-cell/Wiki_Rol/pulls)):

1. **T3, plantilla de resumen de sesión.** Respaldo, `--dry-run`, migración `20261231140000`, y después el merge.
2. **T4, leer sin internet.** Sin migración: puede ir antes o después de las otras.
3. **T11, enlaces lindos, fichas.** Migración `20261231150000`, siempre después de la de la T3.
4. **T11, enlaces lindos, páginas.** Sale de la rama de las fichas: se mergea después de ella.

**Después:** T5 a T10, en el orden del ROADMAP.

## En qué está cada parte

| Parte | Estado |
| --- | --- |
| T1, dirigir mazmorras sin accidentes | En la web, [PR 151](https://github.com/alewar2783-cell/Wiki_Rol/pull/151) |
| T2, que el jugador no se entere de más | En la web, [PR 153](https://github.com/alewar2783-cell/Wiki_Rol/pull/153). Migración `20261231130000` aplicada con respaldo |
| T3, plantilla de resumen de sesión | Programada. Migración `20261231140000` sin aplicar |
| T4, leer sin internet | En curso, en la rama `claude/sin-internet-…` |
| T11, enlaces lindos | En curso, en la rama `claude/enlaces-lindos-fichas-…`. La hace Tamara |
| Plantillas y mapas (PR 143 a 148) | En la web, con sus migraciones |
| Ofrecer un paquete de plantillas al crear un mundo | Afuera: obliga a tocar el formulario del PR 141. Mientras tanto, «Traer de otro mundo mío» |

T1 y T2 se probaron unidas a la ficha nueva: base completa y los e2e de mazmorras, todo en verde.

## Qué cambió en las fichas (PR 152)

Lo hizo Alejo, con las migraciones `20261231125500`, `20261231125600` y `20261231125700`.

- **Una habilidad o un objeto se abre como pestaña** dentro de la ventana, ya no en un panel lateral. En los e2e se busca como `article`, no como `complementary`.
- **Categorías de habilidades anidadas** con « / » (`src/lib/sheets/abilities.ts`). «X por aprender» se muestra dentro de X.
- **Pestañas propias** con bloques de página, habilidades, objetos y módulos.
- **Diario** por capítulo y por día de la historia. Los días salen de los títulos que empiezan con «Día» (`src/lib/journal-days.ts`). La plantilla de resumen de la T3 es de sesiones: no debería cruzarse, pero conviene saberlo.
- **Recursos** como barra, puntitos, casillas, número o espacios por nivel, y módulos que cada jugador acomoda.
- Se sacaron los botones «Pasó una ronda» y «Descansé».

## Decisiones de Alejo

**Leer sin internet (2026-12-23):** las cuatro recomendaciones. Apagado por defecto, 7 días como máximo sin conexión y el GM queda afuera de la primera versión. Lo de programarla en enero cambió: se adelanta. El interruptor va en el menú de la cuenta y no en «Ajustes», porque esa pantalla es solo del GM.

**Enlaces lindos (2026-12-23):** las tres recomendaciones. Solo la partida en la dirección, sin la campaña; títulos repetidos permitidos, con un aviso que mira solo lo que esa persona ve. También se adelanta.

**Las del 2026-12-22, todas cerradas:** migraciones de los PR 144 y 146 aplicadas antes de mergear, textos de las 8 plantillas aprobados, y se sigue lo recomendado en las decisiones 5, 6 y 7 del [plan de plantillas](PLAN-PLANTILLAS.md).

## Para tener en cuenta

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Sin probar:** la suite completa de e2e, las plantillas en un tema claro, las pantallas del PR 147 a ojo y en celular, y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado. La suite completa la corre Alejo una vez, el 29 o el 30.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
