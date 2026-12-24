# Handoff de Tamara

Actualizado el 2026-12-23 por Tamara. Para retomar en una sesión nueva, sin leer nada más antes. Reglas: [AGENTS.md](../AGENTS.md). Todas las tareas: [ROADMAP.md](ROADMAP.md#pendientes).

## Qué sigue

**Cambio de plan (Tamara, 2026-12-23):** lo que estaba para enero se adelanta. T3, T4 y T11 se programan ahora, cada una en su PR. **Cuándo se publica lo sigue decidiendo Alejo:** desde el 30 de diciembre, solo arreglos.

**Todo lo que falta publicar está en dos PR**, uno encima del otro: el [183](https://github.com/alewar2783-cell/Wiki_Rol/pull/183) (T6a a T6c, T9 y T10a a T10c) y el de la rama `claude/publicar-resto`, que ya incluye el 183 y suma la T6d, la T10d, la A6, la A7, la A9, la A10 y las columnas ocultas (PR 184, 186, 187, 188, 189, 191, 192 y 193). Los pasos para Alejo están más abajo.

**Próxima migración:** va después de `20261231238000`. `20261231180000` quedó sin usar y no se usa: un número menor que lo aplicado obliga a `--include-all`.

**Cambió la pantalla (A10, 2026-12-23), para tener en cuenta al programar:**

- **Mazmorras y mapas** ocupan todo el panel. Ver, Editar y Dirigir están en una cápsula flotante (`dungeons/mode-capsule.tsx`, sobre `shell/gm-capsule.tsx`) y ya no en `tool-bar.tsx`. La T5 ya está unida a esto.
- **Las páginas `/p/…` se abren para leer.** Para escribir hay que tocar «Editar»; en los e2e, `editPage` de `e2e/helpers.ts`. Lo recién creado, lo vacío, los borradores de plantilla y los resúmenes de sesión se abren en edición.
- **En una ficha, la lista y los dados arrancan achicados**, y lo que se elija ahí no cambia el resto de las pantallas.

**Probar a mano:** la T4 y la T6a a T6d en un Android real, con una página larga, una ficha cargada y un capítulo compartido ([guía](guias/F12d-pwa.md)).

**Reparto (Alejo, 2026-12-23):** Tamara toma todo lo pesado. Alejo carga datos en la base real, aplica migraciones y publica. Para Tamara, en este orden:

1. **T6, T9, T10, A6, A7, A9 y A10:** programadas, sin publicar. De la A8 hay solo un plan, en el [PR 185](https://github.com/alewar2783-cell/Wiki_Rol/pull/185).
2. **A4:** la suite e2e completa, el 29 o el 30, con todo unido. Desde el 30, solo arreglos: lo que no llegue pasa a enero.
3. **Para cuando esté publicado:** `pages.parent_id` deja saber que una página visible está dentro de una carpeta oculta. Lo usan varias consultas del servidor y la IA; lleva migración.

## Para retomar del lado de Alejo

Al 2026-12-23 a la noche. En este orden:

1. **Antes de publicar, decidir:**
   - Si la IA del GM puede leer los secretos (Tamara dijo que sí). Se apaga en un solo lugar, `ai_gm_reads_secrets()`: ver [PERMISSIONS §5.1](PERMISSIONS.md).
   - Los puntos 3 y 4 de [«Qué cambia de lo decidido antes»](PLAN-SIN-INTERNET-2.md): lo escrito y no enviado queda en el celular sin cifrar, y hay tiradas que no hizo el servidor, siempre marcadas «Sin conexión».
2. **Publicar todo junto:** respaldo, `--dry-run` y las catorce migraciones, de `20261231190000` a `20261231238000`, y enseguida mergear el PR de `claude/publicar-resto`. Entre una cosa y la otra fallan algunas pantallas de la web vieja. El 183 queda incluido.
3. **Encender la IA (T10):** solo con Supabase Auth 2.200.0 o posterior; con una anterior la IA podría cambiar la contraseña, y la app no deja conectar. Después, encender la entrada OAuth y probar con un Claude real ([PRUEBA-IA](PRUEBA-IA.md)).
4. **Probar a mano:** restaurar una vez el ZIP real ([guía F12c](guias/F12c-restaurar.md)), y la app sin internet en un Android ([guía F12d](guias/F12d-pwa.md)).
5. **Mirar las decisiones** Z-71, Z-73, Z-74 y Z-75 de [QUESTIONS.md](QUESTIONS.md).
6. **A2 y A3:** cargar las fichas que falten y qué saben los jugadores al empezar. Los textos van a la base, nunca al repo.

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
| T6, T9 y T10; A6, A7, A9 y A10 | Programadas, sin publicar: PR 183 y el de `claude/publicar-resto`. Catorce migraciones sin aplicar |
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
