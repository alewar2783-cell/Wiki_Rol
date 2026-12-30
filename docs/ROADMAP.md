# ROADMAP — Qué falta y qué se hizo

> Pendientes primero. Lo hecho está resumido con su PR; el detalle de cada entrega está en su [guía](guias/) (histórica) y en los specs de `docs/superpowers/` (históricos).
> Los IDs remiten a [SPECS.md](SPECS.md). El **orden** de la cola y quién hace cada cosa están acá; cómo se trabaja cada entrega, en [CODESTYLE.md §10](CODESTYLE.md#10-flujo-de-trabajo).
> Al 2026-12-24: `main` está publicado y todas las migraciones, hasta `20261231240000`, están en la base real.

---

## Pendientes

### Quién hace qué (decidido por el dueño, 2026-12-22; ampliado el 2026-12-23)

| Quién | Qué hace |
|---|---|
| **Tamara y su Claude** | Programan todo lo pesado: las T, y desde el 2026-12-23 también A4 y A6 a A10. De a una. Prueban en su PC y dejan el PR en verde |
| **Alejo y su Claude** | Revisan cada PR, aplican las migraciones a la base real, mergean y comprueban la web. Cargan fichas y datos en la base real. Solo programan arreglos mínimos (A1, A2, A3 y A5) |

- **Publica siempre Alejo.** Cada migración pide su OK, un respaldo del momento y `--dry-run`, y va antes del merge.
- **Dos migraciones a la vez, nunca.** La última en la base real es `20261231242000`; el PR 215 lleva hasta la `20261231251000`. La próxima lleva un número mayor. Las programa Tamara; Alejo las aplica.
- **Para no pisarse:** Tamara toca el código de la app. Alejo, los datos, el importador de fichas y los documentos. `src/i18n/es.ts` y `e2e/helpers.ts` los tocan los dos: unir `main` antes de abrir cada PR.
- Un PR por tarea, con `pnpm verificar` y los e2e de lo tocado antes de subir.

### Antes del 2027-01-01, cuando entran los jugadores

Las cuatro cosas las eligió el dueño: mazmorras seguras, entrada de jugadores, resumen de sesión y leer sin internet. **Desde el 30 de diciembre solo se publican arreglos.** Lo que no llegue pasa a enero, y lo primero que se deja es T4. *Tamara adelantó la programación de T4 y T11 el 2026-12-23; cuándo se publican lo decide Alejo.*

#### Tamara

**T1. Mazmorras: dirigir sin accidentes.** Sin migración. Código en `src/components/dungeons/`. *Publicada el 2026-12-23 (PR 151). Decisiones: Z-59 y Z-60 en [QUESTIONS](QUESTIONS.md).*
- «Dirigir» empieza en una herramienta «Mirar», que solo abre la ficha de la sala. Hoy arranca en «Revelar salas» y un toque de más la muestra (`use-play-tools.ts`, `use-direct-mode.ts`).
- Revelar es un botón de esa ficha. «Revelar piso» y «Ocultar piso» piden confirmación, y hay «Deshacer» de los últimos cambios.
- Borrar una sala con nombre, textos o notas pide confirmación aunque no tenga pines (`room-has-content.ts` ya existe).
- Si falla el guardado de una sala, el texto escrito no se pierde y se puede reintentar (`room-form.tsx`).
- Cambiar el tamaño de un piso avisa que borra la niebla pintada de todas las partidas (`floor-settings.tsx`, Z-43).
- La pantalla de los jugadores sigue al grupo cuando cambia de piso, y junta los avisos en una sola lectura (`use-player-dungeon-live.ts`; el combate ya lo hace en `use-live-combat.ts`).
- Desde el celular, la ficha de la sala permite revelar, traer al grupo, abrir puertas y resolver pines. Dibujar y el pincel quedan para la computadora.
- *Terminado cuando:* un e2e muestra que tocar una sala no revela nada, que «Deshacer» la vuelve a ocultar y que en 375 px se puede dirigir.

**T2. Mazmorras: que el jugador no se entere de más.** Migración `20261231130000`, en un PR aparte de T1. *Publicada el 2026-12-23 (PR 153). Decisión: Z-61 en [QUESTIONS](QUESTIONS.md).*
- La lectura del jugador no distingue las salas de jefe y de tesoro de una sala común. Se resuelve en la base: taparlo solo en la pantalla no alcanza. Cambia la decisión Z-49.
- Los avisos en vivo salen solo si cambió algo que los jugadores ven, y solo para quien participa hoy de la partida.
- *Terminado cuando:* pgTAP lo prueba como jugadora, como alguien que ya no juega y como GM.

**T3. Plantilla de resumen de sesión** (etapa 8, M3 del [plan](PLAN-PLANTILLAS.md)). Migración `20261231140000`, después de T2. *En `main` desde el 2026-12-23 (PR 157). Decisión: Z-62 en [QUESTIONS](QUESTIONS.md).*
- Una plantilla de resumen por partida, que se usa sola al empezar una sesión. Sin plantilla elegida, todo sigue como hoy.
- *Terminado cuando:* pgTAP prueba que un jugador no se entera de que existe, y un e2e empieza una sesión con y sin plantilla.

**T4. Leer sin internet** (NFR-04c). **Primero el diseño, en una página, y el OK del dueño; recién después el código.** Hoy no se guarda nada del mundo en el celular, por decisión de privacidad. *Diseño aprobado por el dueño el 2026-12-23, con las cuatro recomendaciones: [PLAN-SIN-INTERNET](PLAN-SIN-INTERNET.md). Publicada el 2026-12-23 (PR 158).*
- El diseño contesta: qué páginas se guardan y cuánto ocupan, qué pasa al cerrar sesión o si el celular es compartido, y qué pasa si el GM vuelve a ocultar algo ya guardado.
- Primera versión: solo leer, en el celular de cada uno, lo que esa persona ya podía ver. Escribir el diario sin conexión va después.
- *Terminado cuando:* en modo avión se abre una página ya visitada, y al cerrar sesión no queda nada guardado.

**Pasadas a Tamara el 2026-12-23** (conservan su número):

- **A10. Las pantallas como el mockup aprobado** (decidido por el dueño el 2026-12-23). *Hecho sin migración el 2026-12-23:* la ficha con más lugar, las páginas de la wiki en modo lectura, los botones flotantes del GM en fichas, mapas y mazmorras, «Para atender» en el inicio y plantillas de lienzos. *Programado, falta publicar, con la migración `20261231234000`:* Pendientes en el Diario, historial de vida y maná, y notas secretas del GM. *Programado, sin migración, en el PR que sigue a ese:* el bloque «Etapas» para invocaciones, «Ancladas acá» en las notas y «Acomodar imágenes».
- **A4. Suite e2e completa** una vez, el 29 o el 30, con todo unido.

#### Alejo y su Claude

- **A1. Publicar** lo que Tamara deje listo, el mismo día si está en verde.
- **A2. Entrada de jugadores:** cargar las fichas que faltan, asignarlas, y comprobar con los permisos de cada uno que vean solo lo suyo.
- **A3. Qué saben los jugadores al empezar:** el dueño lo define y su Claude lo carga con la visibilidad que corresponde.
- **A5. Arreglos chicos** que aparezcan al probar.

#### Solo el dueño puede hacerlo, antes del 2027-01-01

- *Hecho el 2026-12-24:* entrar con Google desde el celular, instalar la app en un Android y usarla en modo avión.
- Entrar a Supabase para encender OAuth Server (T10), y conectar su Claude.

### Después del 2027-01-01

Lo primero es lo que moleste en la primera sesión real. Las cuatro tareas que le quedan a Tamara tienen su plan escrito (2026-12-23) y van en este orden: **T6, T9, T10**; la T8 ya está. Alejo confirmó el 2026-12-23 que siga con T6 y T9.

| # | Qué | Quién |
|---|---|---|
| T5 | **Mazmorras, etapa 2:** descubrir pines por partida, turnos con luz y encuentros, trampas con tirada, y que cambiar el tamaño de un piso no borre la niebla. **Hecho** | Tamara |
| T6 | **Usar la app sin internet:** ficha, diario, dados y las secciones de la wiki que cada uno elija, en cuatro entregas. [Plan](PLAN-SIN-INTERNET-2.md). Con el OK de Tamara (2026-12-23); reemplaza a A-18. **T6a, elegir qué bajar y leer ficha y diario: programada**, sin migración. **T6b, escribir el diario: programada**, con la migración `20261231200000`. **T6c, cambiar la ficha, los objetos y las habilidades: programada**, en dos PR, con la migración `20261231210000`. **T6d, los dados: programada**, con la migración `20261231232500`. **Publicada el 2026-12-23 (PR 194)**. **T6e, que no quede vacía** (la wiki, las imágenes y el aspecto de la ficha): pendiente, es lo próximo | Tamara |
| T7 | **Árbol completo:** sin el corte de 1 000 filas y con una sola lectura por página (ver Rendimiento). **Hecho** ([PR 163](https://github.com/alewar2783-cell/Wiki_Rol/pull/163)) | Tamara |
| T8 | **Páginas largas más rápidas** en el celular: texto en 2 s y todo en 4 s. **Hecho** (PR 170; quedó en 2,5 s y 5,1 s). [Plan](PLAN-RENDIMIENTO.md) | Tamara |
| T9 | **Restaurar un mundo desde su ZIP** (F12a), siempre como mundo nuevo. Antes de sumar otros DM. [Plan](PLAN-RESTAURAR.md). T9a (la base, migración `20261231190000`) y T9b (la pantalla) hechas. **Publicada el 2026-12-23 (PR 194).** Probada con el ZIP real el 2026-12-24: volvió todo | Tamara |
| T10 | **Conectar la IA de cada uno** (MCP, AI-01 a AI-07), primero con Claude. [Plan](PLAN-IA.md). Quedan para después AI-08 y REQ-07. **T10a** (conectar, ver y desconectar), en PR con la migración `20261231230000`; ver la [prueba de seguridad](PRUEBA-IA.md). **T10b** (leer la wiki e instrucciones para la IA), en un PR que va después, con la migración `20261231231000`. **T10c** (la IA propone en la ficha y el diario, y la persona aprueba), en otro PR después, con la migración `20261231232000`. **T10d** (la IA del GM propone en la wiki), en el último PR, con la migración `20261231233000`. **Publicada el 2026-12-23 (PR 194)**, con el OK de Alejo para encenderla (2026-12-24); falta encender OAuth Server | Tamara |
| T10f | **Chat «Mi IA»** (AI-09, I-06) en el panel derecho, con la clave de cada uno, más la página «Mi IA» y la guía en PDF. Sin migración. [Diseño](superpowers/specs/2026-12-28-chat-mi-ia-design.md). Falta probarlo con una clave real | Alejo |
| T11 | **Enlaces lindos:** direcciones sin códigos para fichas y páginas, y un solo personaje con cada nombre por partida. [Plan aprobado](PLAN-ENLACES.md) el 2026-12-23. Migración `20261231150000`. Publicada el 2026-12-23 (PR 159 y 160) | Tamara |
| A6 | **Reacomodar campos de la ficha:** mover uno propio entre módulos, cambiarle el tipo o pasarlo a Notas. **Programado**, con deshacer. Migración `20261231236000`. **Publicada el 2026-12-23 (PR 194)** | Tamara |
| A7 | **Accesibilidad:** revisión automática (axe), teclado y contraste en ficha, dados, diario y lectura. **Programada**, sin migración, en su PR (va después del de la T6d); la cuida `e2e/accesibilidad.spec.ts`. **Publicada el 2026-12-23 (PR 194)** | Tamara |
| A8 | **DM invitados:** tope de mundos por DM, uso a la vista, y qué pasa con los archivos al borrar un mundo y con los mundos al borrar una cuenta. [Plan](PLAN-DM-INVITADOS.md) para 2 o 3 DM invitados (Alejo, 2026-12-24). A8a (tope y uso) programada, migración `20261231250000`, y A8b (borrado) programada, migración `20261231251000`: las dos sin publicar | Tamara |
| A9 | **Cerrar una lectura:** la plantilla habitual de una colección (`collections.default_template_id`) la lee solo el GM. **Hecho:** migración `20261231235000`. **Publicada el 2026-12-23 (PR 194)** | Tamara |

**Sin dueño todavía, según lo que pida la mesa:**
- **La ficha por bloques, etapas 2 y 3:** tamaños, columnas e imágenes de las tarjetas, y después las pestañas de fábrica hechas de bloques. [Plan](PLAN-FICHA-MODULAR.md); la 3 empieza por un dibujo y va después de la primera sesión real. No se programan sin el OK del dueño.
- **Mazmorras, etapa 3:** botín a la ficha, llaves, relojes de peligro, música por sala y notas de la partida.
- **Portadas:** una para las páginas comunes (PG-01: `pages.cover_asset_id`, `can_read_asset` y `get_page_view`), y que los compañeros vean la que sube un jugador.
- **Combate:** simulador más rápido ([propuesta](superpowers/plans/2026-12-21-propuesta-combate.md)), calculadora rápida, la parte 2b (Lazo curativo y Maná del invocado) y abrir el armador del Bestiario desde la partida.
- **Notas:** en capas dentro de objetos y habilidades, y lo que quede de la [información del jugador](superpowers/specs/2026-12-19-informacion-del-jugador-design.md).
- **Errores visibles:** historial de más de una hora, y que `readOrThrow` (`src/server/read.ts`) deje registro de `42501` y `PGRST301`.
- **Otros:** ofrecer plantillas al crear un mundo, presets de tema, otras notaciones de dados (DICE-02b), audio para todos (AUD-05), relaciones bidireccionales (DB-05), vista de sesión (SES-04) y expansiones que cambian información (EXP-09, pregunta X-07).
- **A futuro:** varios DM por mundo (hoy lo impide a propósito el índice `world_members_one_gm`), y DM desconocidos con su propia copia.

### Rendimiento y deuda técnica

- **Una página de 200 bloques, en un mundo de 10 000, muestra el texto en 2,5 s y termina en unos 5 s con la red frenada** (metas de la T8: 2 y 4; antes de la T8, 15 y 27). Qué queda por hacer, en la [guía F12e](guias/F12e-rendimiento.md).
- **`inventory.spec.ts:193` tuvo un primer fallo sin causa probada** (Ana no ve en 20 s el límite que sube el GM; no se reproduce en local). Su reintento ya no arrastra escudos del primer intento.
- Búsqueda abierta de ~405 ms a menos de 300 ms (opcional; la base responde en ~65 ms).
- Unas **80** lecturas de `src/server` con la forma `const { data } = await …` siguen sin mirar el error (87 en la auditoría; con el mismo criterio de conteo, 133 → 126 líneas). Ya pasan por `readOrThrow` (`src/server/read.ts`: registra código, ruta y causa y lanza un error con código para `error.tsx`) las de mundo, árbol, página con bloques, ficha y diario; el resto se pasa de a poco con esa misma función. Falta además guardar el registro más de una hora (Vercel gratis lo borra): ver las opciones en el informe del PR de errores.
- Dos cruces de capas (`src/lib/dungeons/player-view.ts`, `src/lib/quests/proposal.ts`) y ninguna regla de ESLint que los vigile.
- La lista de fichas del GM muestra valores sin efectos.
- Un e2e intermitente en la spec de mini-fichas (visto una vez en el CI del PR 75).
- **Menores aplazados.** F12a: el guardián no verifica que `order` sea la clave primaria real; el chequeo de correos cubre 2 tablas; el texto y los enlaces de Markdown no se escapan; los conteos del plan incluyen filas en papelera; barra de progreso y `aria-live`. F12b: el diálogo no atrapa el foco; ambigüedad con ` | ` o `, ` en títulos u opciones; el texto `'=` se pierde en ida y vuelta; el mismo `entryId` dos veces en un lote se aplica dos veces. F12e: la guarda «el jugador ve menos que el GM» corre después de medir; `next build` incrusta la URL de Supabase; la mediana descarta `null` sin avisar. F11d: no hay «Crear página» desde una misión.

### Solo el usuario puede hacerlo, sin apuro

- Probar el ZIP del mundo con archivos reales. (El respaldo diario ya se abrió con la llave real el 2026-12-19: 70 tablas y 9 905 filas, igual que la copia manual; solo se abrió y se comparó, no se restauró en una base.)
- Bajar el ZIP de archivos cada tanto: el respaldo diario no incluye Storage.
- Confirmar a qué base apuntan las vistas previas de Vercel (no comprobado).
- Jugar una sesión real con los jugadores y anotar qué molesta: es la mejor fuente de tareas.
- Cualquier pago (Supabase Pro, Vercel Pro) es decisión suya: ninguna sesión registra tarjetas.

---

## Hecho

| Qué | PR | Fecha |
|---|---|---|
| F00 entorno y F0 fundaciones (login, base con RLS probada, CI), F1.1–F1.2 | antes del PR 1 | oct 2026 |
| **F1** mundos, campañas, partidas, invitaciones, árbol con visibilidad por audiencias, papelera, mundo demo y canario | 1–6 | 2026-10-25 |
| **F2** editor de bloques (TipTap), contenedores, imágenes, Infobox, «Ver como…», historial y restaurar | 7–17 | 2026-10-25 a 27 |
| **F3** enlaces, menciones, backlinks y búsqueda global (Ctrl+K) → MVP | 18–21 | 2026-10-27 a 28 |
| **F4** colecciones con vistas, plantillas, expansiones (DLC) y lore de campaña | 22–27 | 2026-10-28 |
| **F5** motores de fórmulas y dados, fichas, tiradas en el servidor con registro en vivo, sesiones | 28–33 | 2026-10-29 a 31 |
| **F6** diarios, solicitudes de conocimiento, menciones a bloques, avisos → **v1.0** | 34–40 | 2026-10-31 |
| **FP** publicación: solo Google, invitaciones, respaldo diario, móvil, papelera, ficha al unirse, diario continuo | 41–45 | 2026-10-31 a 11-01 |
| **Fichas modulares** (base, inventario, efectos, habilidades y magia, mini-fichas) | 46–50 | 2026-11-01 a 07 |
| **F7** temas por mundo y campaña, íconos de página | 51 | 2026-11-08 |
| **F8a** audio persistente · **F8b** mapas con capas y pines | 52 · 53 | 2026-11-09 · 10 |
| **Editor tipo Notion:** arrastre con puntero (ratón y dedo), barra de formato (color, resaltado, tamaño), «+» y asa, tablas simples y código | _(en su rama)_ | 2026-12-19 |
| **F9a** editor de imágenes · **F9b** niebla de guerra | 54 · 55–56 | 2026-11-13 · 14 |
| **F10a** grafo de conexiones · **F10b** conexiones manuales y posiciones | 57–58 · 66 | 2026-11-14 · 12-10 |
| **Mazmorras** (pedida 2026-11-17): editor del GM, contenido al azar, estado por partida y «Dirigir», pincel de niebla y fichas, vista para jugadores | 59, 60, 62, 63, 64 | 2026-11-17 a 12-06 |
| **Simulador de combate** (pedido 2026-11-18): parte 1 motor y pelea única; parte 2a habilidades en combate | 61 · 65 | 2026-11-19 · 12-09 |
| **F11a** calendarios · **11b** línea de tiempo · **11c** partidas en la línea · **11d** misiones | 67 · 69 · 70 · 71 | 2026-12-10 a 16 |
| Fix: borrar partidas nombradas en audiencias custom (queda mapas) | 72 | 2026-12-16 |
| **F12a** exportar el mundo (ZIP) · **12b** CSV de colecciones · **12c** guía de restauración probada · **12d** app instalable (PWA) · **12e** medición de rendimiento | 73 · 74 · 75 · 76 · 77 | 2026-12-16 a 19 |
| Reglas de merge y flujo, traspaso del orquestador, auditoría del flujo y la arquitectura | 78, 79, 80 | 2026-12-19 |
| Respaldo: `age` 1.4.0 para llaves post-cuánticas | 81 | 2026-12-19 |
| **`pnpm verificar`** y Supabase de pruebas aparte | 82 | 2026-12-19 |
| **Árbol y grafo rápidos** con `viewer_scope` (árbol del GM de 12 s a ~30 ms; migración en la nube) | 83 | 2026-12-19 |
| **CI liviano** (canario por PR, e2e completo semanal) y **respaldo que falla en rojo** sin secretos; funciona desde 2026-12-19 | 84 | 2026-12-19 |
| **Errores visibles:** `error.tsx`, registro y lecturas principales que ya no ignoran fallos | 88 | 2026-12-19 |
| **Ficha con IA, PR 1 de la spec:** formato, validador y descarga | 90 | 2026-12-19 |
| **Menos minutos de CI:** un PR que solo toca `docs/` ya no los gasta | 91 | 2026-12-19 |
| **Objetos: categorías del mundo** (pedido 2026-12-22): rarezas y tipos en el orden del GM, categoría de 1 a 10 para los tipos que él marque y usos a la vista; migración `20261226130000` | 130 | 2026-12-22 |
| **Bestiario por piezas** (pedido 2026-12-21): piezas propias, armador, combinaciones y grupos, «Probar en el Simulador» y «Poner en la partida» (migración `20261228120000`). Falta: abrir el armador desde la partida | 123, 135 | 2026-12-21 y 22 |
| **Combate en vivo** (pedido 2026-12-21): el GM lleva la pelea y cada jugador juega desde su celular; migración `20261226120000` | 125 | 2026-12-22 |
| **Música** (pedido 2026-12-22): escenas, mezcla y efectos para el GM, con su carpeta de la PC (nada se sube) y música libre de Incompetech | 127 | 2026-12-22 |
| **Cofre** (pedido 2026-12-30): el GM abre un cofre y ve qué sale, con sus tiradas y las del jugador (todo con D20), si confirma una Poli y cuánta suerte gasta; no guarda nada ni toca las fichas. Sin migración | en su PR | 2026-12-30 |
| **Ruleta de habilidades** (pedido 2026-12-22): catálogo del GM y tiradas por partida; migración `20261227120000` | 133 | 2026-12-22 |
| **De la mazmorra al combate** (pedido 2026-12-22): un pin de enemigo lleva su criatura del Bestiario, la sala arma la pelea o la simulación, y al terminar los vencidos quedan resueltos; migración `20261229120000` | [139](https://github.com/alewar2783-cell/Wiki_Rol/pull/139) | 2026-12-22 |
| **Ficha:** los cambios hechos mientras se abre se ven sin recargar | 134 | 2026-12-22 |
| **Plantillas** (pedido 2026-12-22): las de ficha con pantalla nueva, dónde aplicar los cambios, copiar módulos y archivos (143); las de página por tipo, con la habitual, borrador, y sumar los datos que faltan con vista previa y deshacer, migraciones `20261230120000` y `20261230130000` (144); «Empezar con la base», con 8 plantillas de fábrica, y archivos con páginas (147) | 143, 144, 147 | 2026-12-22 |
| **Ficha a gusto del jugador** (pedido 2026-12-23): categorías de habilidades anidadas, pestañas propias con páginas, diario por capítulos y por día, recursos con puntitos o espacios por nivel; migraciones `20261231125500` a `20261231125700` | 152 | 2026-12-23 |
| **Mapas:** borrar una partida o un mundo nombrado en una audiencia; migración `20261231120000` | 146 | 2026-12-22 |
| **Crear mundos solo por invitación** del administrador; migración `20261229130000` ([guía](guias/crear-mundos.md)) | 141 | 2026-12-22 |
| **Base de fábrica de plantillas de página** (TPL-05): 8 plantillas, una por tipo del menú «Tarjeta», con «Empezar con la base»; sin migración. Falta: que Alejo apruebe los [textos](plantillas-base-textos.md) | sin PR | 2026-12-22 |
| **Ordenar la ficha a mano** (pedido 2026-12-25), etapa 1 del [plan](PLAN-FICHA-MODULAR.md): arrastrar tarjetas y partes del Resumen, habilidades y sus grupos, objetos, módulos, campos y bloques; sacar tarjetas del Resumen y «Volver al orden original». Sin migración | en su PR | 2026-12-25 |

---

## Riesgos principales

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Fugas de secretos | Crítico | RLS probada con pgTAP, canario en cada PR y [PERMISSIONS.md](PERMISSIONS.md) |
| Pérdida de datos (borrado, IA, error) | Alto | Auditoría con restauración, papelera de 30 días, respaldo diario cifrado (ADR-010); los archivos de Storage requieren el ZIP |
| Una IA que escribe de más | Alto | Solo propone; el jugador revisa y puede deshacer todo (ver «Conexión de la IA» en Pendientes) |
| Minutos de CI (~2 000 al mes) | Medio | Canario por PR, completo semanal ([CODESTYLE §10](CODESTYLE.md#10-flujo-de-trabajo)); si se agotan también se frena el respaldo |
| Límites de los planes gratuitos (1 GB de archivos, 500 MB de base, pausa a los 7 días sin uso) | Medio | Compresión y caché ([STRUCTURE §6.1](STRUCTURE.md)); robot anti-pausa; pagar Supabase Pro primero si hace falta (decisión del usuario) |
| Vercel Hobby es solo para uso no comercial | Medio | Cobrar a los DM obligaría a cambiar de plan; hoy no se cobra |
| Alcance grande para una sola persona | Alto | Entregas chicas, flujo por riesgo y documentación corta |
