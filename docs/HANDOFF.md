# Handoff de Tamara

Actualizado el 2026-12-23 por Tamara. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Todas las tareas: [ROADMAP.md](ROADMAP.md#pendientes).

## Qué sigue

**Cambio de plan (Tamara, 2026-12-23):** lo que estaba para enero se adelanta. T3, T4 y T11 se programan ahora, cada una en su PR. **Cuándo se publica lo sigue decidiendo Alejo:** desde el 30 de diciembre, solo arreglos.

**No queda nada por publicar.** T3, T4, T5, T7 y T11 están en `main`, con sus migraciones aplicadas y respaldo previo. Las decisiones de la T5 (fila Z-71 de [QUESTIONS.md](QUESTIONS.md)) las mira Alejo al probarla.

**Próxima migración:** cualquiera nueva va después de `20261231170000`. Una sola abierta a la vez. La de la ficha (A10) toma `20261231180000`; todavía no está empezada. La T9 usa `20261231190000`; de `20261231200000` en adelante, la T6.

**Cambió la pantalla (A10, 2026-12-23), para tener en cuenta al programar:**

- **Mazmorras y mapas** ocupan todo el panel. Ver, Editar y Dirigir están en una cápsula flotante (`dungeons/mode-capsule.tsx`, sobre `shell/gm-capsule.tsx`) y ya no en `tool-bar.tsx`. La T5 ya está unida a esto.
- **Las páginas `/p/…` se abren para leer.** Para escribir hay que tocar «Editar»; en los e2e, `editPage` de `e2e/helpers.ts`. Lo recién creado, lo vacío, los borradores de plantilla y los resúmenes de sesión se abren en edición.
- **En una ficha, la lista y los dados arrancan achicados**, y lo que se elija ahí no cambia el resto de las pantallas.

**T6a, programada, en su PR:** elegir qué guardar (mi ficha, mi diario, la wiki por secciones) y leerlo sin internet. Sin migración. Dónde está cada cosa: [STRUCTURE §3.6](STRUCTURE.md). 

**T6b, programada, en su PR, que va después del de la T6a:** escribir el diario sin internet. Lleva la migración `20261231200000`, que aplica Alejo antes de publicar.

**T6c, primera parte, en su PR, que va después del de la T6b:** cambiar los valores y los objetos de la ficha sin internet, y confirmar la lista al volver. Lleva la migración `20261231210000`, que ya sirve para la segunda parte. 

**T6c, segunda parte, en otro PR, que va después:** usar, agregar, editar y borrar habilidades sin internet. Sin migración.

**T6d, programada, en su PR, que va después del PR 183** (el que une T6a a T6c, T9 y T10a a T10c)**:** tirar los dados sin internet. Lleva la migración `20261231232500`, que aplica Alejo antes de publicar. **Alejo tiene que confirmar el punto 4 de [«Qué cambia de lo decidido antes»](PLAN-SIN-INTERNET-2.md):** hay tiradas que no hizo el servidor, siempre marcadas «Sin conexión». Con esto termina la T6.

**Probar a mano:** la T4 y la T6a a T6d en un Android real, con una página larga, una ficha cargada y un capítulo compartido ([guía](guias/F12d-pwa.md)).

**Reparto (Alejo, 2026-12-23):** Tamara toma todo lo pesado. Alejo carga datos en la base real, aplica migraciones y publica. Para Tamara, en este orden:

1. **T6, usar la app sin internet:** [plan](PLAN-SIN-INTERNET-2.md). Lleva migración desde la segunda entrega. Antes de publicar cada una, Alejo confirma los puntos del final del plan.
2. **T9, restaurar un mundo:** programada, en dos PR (T9a, la base; T9b, la pantalla). Falta aplicar la migración y probarla con el ZIP real: [guía F12c](guias/F12c-restaurar.md).
3. **A10:** Pendientes en el Diario, historial de vida y maná, y notas secretas del GM ya están programados, con la migración `20261231234000`; falta que Alejo la aplique (respaldo y `--dry-run`) y mire la fila Z-73 de [QUESTIONS.md](QUESTIONS.md). En el PR siguiente, sin migración: el bloque «Etapas», «Ancladas acá» y «Acomodar imágenes» (fila Z-74). Con eso la A10 queda completa.
4. **A4:** la suite e2e completa, el 29 o el 30, con todo unido. Desde el 30, solo arreglos: lo que no llegue pasa a enero.
5. **T10, conectar la IA:** [plan](PLAN-IA.md). Cuatro PR, en este orden: la **T10a** (conectar, ver y desconectar; migración `20261231230000`), la **T10b** (leer la wiki e instrucciones para la IA; migración `20261231231000`), la **T10c** (la IA propone en la ficha y el diario, y la persona aprueba; migración `20261231232000`) y la **T10d** (la IA del GM propone en la wiki; migración `20261231233000`). La T10d espera que Alejo confirme que la IA del GM lea los secretos.
   - **Solo funciona con Supabase Auth 2.200.0 o posterior.** Con una versión anterior la IA podría cambiar la contraseña de la persona; la app lo comprueba y no deja conectar. Ver [PRUEBA-IA](PRUEBA-IA.md).
   - Alejo: aplicar la migración, encender la entrada OAuth y probar con un Claude real. Los pasos están en el PR.
   - Alejo confirma que la IA del GM lea los secretos (así lo decidió Tamara). Se apaga en un solo lugar, `ai_gm_reads_secrets()`: ver [PERMISSIONS §5.1](PERMISSIONS.md).
6. **A6 a A9.** La A7 (accesibilidad) está programada, en su PR, que va después del de la T6d: ver [DESIGN §8](DESIGN.md).

La T8 y el error del panel lateral ya están (PR 170 y 171). **Una sola migración abierta a la vez:** `20261231180000` la toma la primera que llegue, y la siguiente sigue después.

## Para retomar del lado de Alejo

Al 2026-12-23 a la tarde: publicados la T8, el arreglo de los paneles y los planes. En este orden:

1. **Alejo prueba lo publicado** y anota qué molesta. En el celular, la T5: el ojo de un pin, una trampa y pasar un turno (Mazmorras, «Dirigir», tocar una sala). Y si le cierran las decisiones de la fila Z-71 de [QUESTIONS.md](QUESTIONS.md).
2. **A2 y A3:** cargar las fichas que falten y qué saben los jugadores al empezar. Los textos van a la base, nunca al repo.
3. **Publicar** lo que Tamara deje en verde. Cada migración pide el OK de Alejo, un respaldo y `--dry-run`.

**Detalles vistos, sin arreglar:**

- En una pantalla baja, la cápsula del GM tapa las últimas filas del plano hasta que se desplaza.
- Recargar justo después de pasar una página a una partida puede dar «no encontrada», si la barra todavía tenía la dirección vieja.
- Las páginas del GM mandan la lectura y el editor a la vez, y «Para atender» consulta el inventario ficha por ficha.
- «Para atender» y las plantillas de lienzos no tienen e2e propios.

## En qué está cada parte

| Parte | Estado |
| --- | --- |
| T1, dirigir mazmorras sin accidentes | En la web, [PR 151](https://github.com/alewar2783-cell/Wiki_Rol/pull/151) |
| T2, que el jugador no se entere de más | En la web, [PR 153](https://github.com/alewar2783-cell/Wiki_Rol/pull/153). Migración `20261231130000` aplicada con respaldo |
| T3, plantilla de resumen de sesión | En la web, [PR 157](https://github.com/alewar2783-cell/Wiki_Rol/pull/157). Migración `20261231140000` aplicada con respaldo |
| T4, leer sin internet | En `main`, [PR 158](https://github.com/alewar2783-cell/Wiki_Rol/pull/158). Sin migración |
| T11, enlaces lindos | En `main`, [PR 159](https://github.com/alewar2783-cell/Wiki_Rol/pull/159) y [PR 160](https://github.com/alewar2783-cell/Wiki_Rol/pull/160). Migración `20261231150000` aplicada con respaldo |
| T5, mazmorras etapa 2 | En `main`, unida a la pantalla nueva. Migración `20261231170000` aplicada con respaldo. Falta probarla a mano en un celular: el ojo de cada pin, una trampa y los turnos |
| T7, árbol completo | En `main`, [PR 163](https://github.com/alewar2783-cell/Wiki_Rol/pull/163). Sin migración |
| T9a, restaurar un mundo: la base | En su PR, sin pantalla. Migración `20261231190000`, sin aplicar. Antes de aplicarla, los pasos del PR |
| T9b, restaurar un mundo: la pantalla | En su PR, que sale del de la T9a. Sin migración propia. No publicarla sin la migración de la T9a: exportar también la usa |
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

- **Paneles laterales en la app compilada:** una pantalla no abría al lado de otra de otro tipo. Next dibuja lo que devuelve una acción solo con los componentes de la ruta que la recibe, así que `src/proxy.ts` pasa el pedido del panel a la dirección del panel (`src/lib/panels/request.ts`). No agrega JavaScript a ninguna pantalla. En `pnpm dev` el error no se ve: lo cubre `e2e/paneles.spec.ts` contra la app compilada.
- **T4 y T6a, volver atrás:** revertir el merge no borra las copias ya guardadas en los celulares, y el código de la T4 no puede abrir la base de la T6a (versión 2): dejaría de guardar y de borrar. Conviene arreglar hacia adelante.
- **La app sin conexión se compila:** `pnpm dev` y `pnpm build` la arman antes que la web (`scripts/sin-conexion/compilar.mjs`). Si se cambia la forma de la copia de la ficha o del diario, sube `OWN_FORMAT` en `src/lib/offline/policy.ts`.
- **Lo escrito sin internet y sin enviar vive en otra base del navegador** (`wiki-sin-enviar`, `src/lib/offline/unsent.ts`). Nada que borre copias puede tocarla. Si cambia la forma de una fila, tiene que seguir leyendo las viejas: no vencen.

- **Aplicar una plantilla a fichas que ya existen no se puede deshacer.** No pisa valores, pero sí nombre, configuración y fórmula de los campos. En páginas sí hay «Deshacer», y lo agregado nace oculto.
- **Sin probar:** las plantillas en un tema claro, las pantallas del PR 147 a ojo y en celular, y las migraciones sobre una copia de la base real.
- **Pendiente aparte:** un jugador todavía puede leer por la API el id, sin nombre, de la plantilla habitual de una colección (`collections.default_template_id`).
- **Pruebas:** solo lo indispensable. Un control por PR y los e2e de lo tocado. La suite completa la corre Tamara una vez, el 29 o el 30.
- **Entorno de pruebas:** es uno solo por PC. Si `pnpm verificar` avisa que otra corrida lo está usando, esperar. Con la PC cargada, algunos tests de combate se pasan de tiempo; solos pasan.
