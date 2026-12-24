# Handoff de Tamara

Actualizado el 2026-12-24 por Tamara. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Todas las tareas: [ROADMAP.md](ROADMAP.md#pendientes).

## Qué sigue

**Cambio de plan (Tamara, 2026-12-23):** lo que estaba para enero se adelanta. T3, T4 y T11 se programan ahora, cada una en su PR. **Cuándo se publica lo sigue decidiendo Alejo:** desde el 30 de diciembre, solo arreglos.

**Todo lo programado está en la web** desde el 2026-12-23 a la noche, con el [PR 194](https://github.com/alewar2783-cell/Wiki_Rol/pull/194), que incluye del 173 al 193 salvo los dos planes. Las catorce migraciones, de `20261231190000` a `20261231238000`, se aplicaron con respaldo del momento.

**Para publicar, en este orden (2026-12-24).** Se unen uno tras otro sin choques:

1. [PR 202](https://github.com/alewar2783-cell/Wiki_Rol/pull/202): inventario y combate en una sola herramienta. Sin migración. Incluye el 201.
2. [PR 203](https://github.com/alewar2783-cell/Wiki_Rol/pull/203): descubrir y enlazar lugares del mapa. **Antes**, la migración `20261231241000_atlas_discover.sql`.
3. [PR 205](https://github.com/alewar2783-cell/Wiki_Rol/pull/205): islas, respaldo del atlas y aviso al ocultar un mapa. **Antes**, la migración `20261231242000_atlas_islands_backup.sql`.
4. [PR 204](https://github.com/alewar2783-cell/Wiki_Rol/pull/204), [PR 206](https://github.com/alewar2783-cell/Wiki_Rol/pull/206) y [PR 207](https://github.com/alewar2783-cell/Wiki_Rol/pull/207): la T6e, sin migración. El 207 espera que Alejo mire las capturas, que están en su descripción.

Falta probar a mano: el mapa con dos personas conectadas (que un lugar aparezca sin recargar) y en un celular; el combate en una tablet; elegir los espacios del inventario; y la app sin internet con una ficha real con muchas imágenes. Si se borra un mapa (no si se oculta), quien lo tenga abierto no recibe aviso.

**Pedido de Tamara al probar la ficha publicada, en la web desde el 2026-12-24 (PR 197):**

- **Un objeto o una habilidad se abre en otro panel de la página**, al lado de la ficha, con su dirección propia (`/fichas/<id>/objeto/<id>`, `/fichas/<id>/habilidad/<id>`). Cambia lo del PR 152: ya no es una pestaña. Las direcciones viejas (`?objeto=`) llevan a la nueva.
- **Mazmorras está en Mundo**, y el apartado **Herramientas** junta Combate, Música, Ruleta, Solicitudes y Dados. La pantalla Dados es la misma bandeja de la columna, en grande (`components/dice/dice-stage.tsx`).
- **«Linkear páginas»**, en el editor: busca en lo escrito nombres de otras tarjetas y pregunta una por una (`lib/links/suggest.ts`, `editor/link-helper.tsx`).
- **Carga más corta:** la sesión se averigua una vez por pedido, la ficha no espera al mundo, y la campana y el registro de tiradas ya no hacen fila con los paneles (van por `/avisos` y `/tiradas`). Lleva la migración `20261231239000`: el cuaderno de un diario se lee unas 10 veces más rápido.
- **Falta saber por qué tardaba 6 o 7 segundos en la web real:** en local no se reproduce. Las lecturas de más de 0,8 s quedan ahora en el registro de Vercel, con la palabra `[lento]` y el nombre de la consulta (`src/server/supabase.ts`).

**Descarga para el GM y abrir al instante, en la web desde el 2026-12-24 (PR 198):** cambia la decisión de Alejo del 2026-12-23 de dejar afuera al GM. El riesgo que la motivó sigue: en un dispositivo perdido quedan los secretos sin cifrar; la pantalla lo avisa y viene apagado. Lo guardado se muestra enseguida y la página de verdad lo reemplaza. No lleva migración. `OWN_FORMAT` pasó a 7: las fichas y los diarios guardados se bajan de nuevo solos.

**Inventario y combate unificado (Tamara, 2026-12-24), en revisión, sin migración:**

- **Inventario (PR 201):** se elige en qué espacio va cada cosa equipada, desde el espacio o desde el objeto.
- **Combate es una sola herramienta** con dos mitades, «En la partida» (`/combate`) y «Simulador» (`/simulador`: bandos, comparar, guardadas y lo que manda el Bestiario).
- **Simular desde la partida**, al armar o a mitad de la pelea: se aplica el final (la vida se puede corregir antes) o se corta al empezar una ronda y se sigue a mano. El puente con el motor es `lib/live-combat/simulate.ts`.
- **«Que lo juegue la app»** en cada turno: propone, y el GM acepta, corrige, pide otra opción o descarta.
- **Notas por turno:** privadas; el ojo las muestra a los jugadores. Quedan en el resumen de la pelea.
- **Vista de jugador:** tapa la pantalla entera (también al recargar, por la cookie `wiki-table-view`). La vida del grupo en números; de los enemigos, solo lo que el GM mostró; sin iniciativas ni ocultos. Lo que muestra sale de `tableView`, en `player-view.ts`.
- Los estados que cambian los dados («Velocidad −4») los cuenta la app cuando juega sola; al atacar a mano los suma el GM (el menú del estado lo dice).

**Mapas, M1 (ver e importar un atlas), en la web desde el 2026-12-24 (PR 199).** Los 9 mapas de la campaña ya están cargados en la base real, todos ocultos.

**Próxima migración:** va después de `20261231242000` (PR 205). La última aplicada en la base real es `20261231240000`. `20261231180000` quedó sin usar y no se usa: un número menor que lo aplicado obliga a `--include-all`.

**Cambió la pantalla (A10, 2026-12-23), para tener en cuenta al programar:**

- **Mazmorras y mapas** ocupan todo el panel. Ver, Editar y Dirigir están en una cápsula flotante (`dungeons/mode-capsule.tsx`, sobre `shell/gm-capsule.tsx`) y ya no en `tool-bar.tsx`. La T5 ya está unida a esto.
- **Las páginas `/p/…` se abren para leer.** Para escribir hay que tocar «Editar»; en los e2e, `editPage` de `e2e/helpers.ts`. Lo recién creado, lo vacío, los borradores de plantilla y los resúmenes de sesión se abren en edición.
- **En una ficha, la lista y los dados arrancan achicados**, y lo que se elija ahí no cambia el resto de las pantallas.

**Probado por Alejo (2026-12-24):** entrar con Google desde el celular, la app instalada y el modo avión funcionan. Lo que pide cambiar de la app sin internet está abajo, en el punto 1.

**Reparto (Alejo, 2026-12-23):** Tamara toma todo lo pesado. Alejo carga datos en la base real, aplica migraciones y publica. Para Tamara, en este orden:

1. **T6e, que la app sin internet no quede vacía** (pedido de Alejo, 2026-12-24): programada, en los PR 204, 206 y 207. Detalle en el [plan](PLAN-SIN-INTERNET-2.md#t6e-que-no-quede-vacía-ni-triste).
2. **e2e de «Importar atlas»:** el camino entero, con los archivos de verdad en Storage, y el visor en 375 px.
3. **A4:** la suite e2e completa, el 29 o el 30, con todo unido. Desde el 30, solo arreglos: lo que no llegue pasa a enero.
4. **En enero:** la [A8](PLAN-DM-INVITADOS.md) (Alejo ya dijo cuántos DM: 2 o 3) y la M3 de los [mapas](PLAN-MAPAS.md), el editor. La M2 está en los PR 203 y 205.
5. **`pages.parent_id`** deja saber que una página visible está dentro de una carpeta oculta. Lo usan varias consultas del servidor y la IA; lleva migración.

## Para retomar del lado de Alejo

Al 2026-12-24. En este orden:

1. **Encender la IA (T10):** Alejo dio el OK el 2026-12-24. Lo comprobado: Auth de la web es 2.200.0 y el portero `check_ai_request` está puesto. Falta encender OAuth Server en Supabase, con la ruta `/oauth/consent` y el registro dinámico de clientes. La IA del GM lee los secretos (se apaga en `ai_gm_reads_secrets()`, ver [PERMISSIONS §5.1](PERMISSIONS.md)). Con una versión anterior de Auth la IA podría cambiar la contraseña, y la app no deja conectar. Después, probar con un Claude real ([PRUEBA-IA](PRUEBA-IA.md)).
2. **Abrir un respaldo diario con la llave privada real** ([guía F12c](guias/F12c-restaurar.md)). El ZIP ya se restauró bien el 2026-12-24.
3. **Mirar las decisiones** Z-71, Z-73, Z-74 y Z-75 de [QUESTIONS.md](QUESTIONS.md).
4. **A2 y A3:** cargar las fichas que falten y qué saben los jugadores al empezar. Los textos van a la base, nunca al repo.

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
| T6, T9 y T10; A6, A7, A9 y A10 | En la web, [PR 194](https://github.com/alewar2783-cell/Wiki_Rol/pull/194). Catorce migraciones aplicadas con respaldo. La T10 está apagada |
| Plantillas y mapas (PR 143 a 148) | En la web, con sus migraciones |
| Ofrecer un paquete de plantillas al crear un mundo | Afuera: obliga a tocar el formulario del PR 141. Mientras tanto, «Traer de otro mundo mío» |

T1 y T2 se probaron unidas a la ficha nueva: base completa y los e2e de mazmorras, todo en verde.

## Qué cambió en las fichas (PR 152)

Lo hizo Alejo, con las migraciones `20261231125500`, `20261231125600` y `20261231125700`.

- **Una habilidad o un objeto se abre en otro panel, al lado de la ficha** (así quedó después del pedido de Tamara del 2026-12-24; en el PR 152 era una pestaña). En los e2e se busca como `article`, no como `complementary`.
- **Categorías de habilidades anidadas** con « / » (`src/lib/sheets/abilities.ts`). «X por aprender» se muestra dentro de X.
- **Pestañas propias** con bloques de página, habilidades, objetos y módulos.
- **Diario** por capítulo y por día de la historia. Los días salen de los títulos que empiezan con «Día» (`src/lib/journal-days.ts`). La plantilla de resumen de la T3 es de sesiones: no debería cruzarse, pero conviene saberlo.
- **Recursos** como barra, puntitos, casillas, número o espacios por nivel, y módulos que cada jugador acomoda.
- Se sacaron los botones «Pasó una ronda» y «Descansé».

## Decisiones de Alejo

**Leer sin internet (2026-12-23):** las cuatro recomendaciones. Apagado por defecto, 7 días como máximo sin conexión y el GM queda afuera de la primera versión (esto último cambió el 2026-12-24). Lo de programarla en enero cambió: se adelanta. El interruptor va en el menú de la cuenta y no en «Ajustes», porque esa pantalla es solo del GM.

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
