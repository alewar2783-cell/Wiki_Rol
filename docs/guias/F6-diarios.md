# Guía F6 — Diarios, solicitudes de conocimiento y avisos → v1.0

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F6): que cada personaje lleve su **diario de viaje** en cada partida, que los jugadores puedan
> **pedir información** al GM sin descubrir nada por pedirla, y que todos se enteren de lo nuevo con una **campana de
> avisos**.
> **DoD v1.0:** cubre la wiki + la mesa de juego para una partida real durante un mes sin incidencias de secretos.

Como la F5, esta fase va **por partes pequeñas**: al terminar cada una te cuento qué hay y qué puedes probar, y seguimos
cuando me digas.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F6.1** | **Diario de viaje** por participación: el jugador crea entradas **públicas** (las lee todo el mundo, W-07) o **privadas** (él y el GM), las escribe con el editor de bloques y quedan apuntadas en la sesión en curso (DIA-01, DIA-02, SES-02) | ✅ |
| **F6.2** | **Privacidad de las menciones del diario**: los enlaces desde una entrada privada solo los ven su autor y el GM; bloques privados dentro de una entrada pública (DIA-02, DIA-03, DIA-04) | ✅ |
| **F6.3** | **Solicitudes de conocimiento (jugador)**: botón "Solicitar información", pedir "más sobre esto" de una parte, estado de sus solicitudes, máximo 5 pendientes (REQ-01, REQ-04..06) | ✅ |
| **F6.4** | **Bandeja del GM**: ver lo que el personaje aún no sabe, revelar todo, una parte o rechazar, y a quién (REQ-02, REQ-03) | ✅ |
| **F6.5** | **Menciones a bloques** (`@Aldric › Trasfondo`) y pedir información desde un `???` (NAV-09, REQ-01c, REQ-08) | ✅ |
| **F6.6** | **Campana de avisos**: solicitudes, revelaciones y cambios, con textos que nunca dicen lo que el destinatario no puede ver (NOTIF-01..04) | ✅ |
| **F6.7** | Comprobación del **DoD v1.0** (canario ampliado con diarios y solicitudes) | ✅ |

## Decisiones

- **El diario es de cada personaje en cada partida** (R-10): "Diario de Lyra · Los Lobos" y "Diario de Lyra · Solo de
  Ana" son distintos.
- **Un diario es una carpeta de páginas normales.** Cada entrada es una página de la wiki dentro de la carpeta del
  diario, así hereda todo: bloques, menciones, búsqueda, historial. No hay un editor aparte.
- **El jugador escribe solo en lo suyo** (R-04, ROLE-09): puede editar los bloques de **sus** entradas, nada más. La base
  de datos lo hace cumplir con una regla de RLS en `blocks`; las páginas del diario se crean, renombran y borran con
  funciones que comprueban que el diario es suyo.
- **Privado, salvo lo que compartes** (desde FP.5). Una sección del diario es **privada** (el jugador y el GM) o
  **compartida** con compañeros elegidos de su partida. Dentro de una compartida, cada bloque puede ser **como la
  sección** o **privado** (F6.2); nunca "oculto" ni "revelado a…". (Antes de FP.5 había entradas **públicas**, que leía
  todo el mundo: ya no existen.)
- **Un `???` nunca dice qué es**, ni siquiera al guardarlo: viaja con una firma opaca (F6.2).

## El cuaderno (FP.5)

Tras el primer feedback de un jugador, el diario pasó a ser **un cuaderno continuo y privado**:

- La carpeta del diario muestra **todas las secciones en una sola página**, en orden, cada una **plegable**. Abre con la
  **última escrita** desplegada y lista para escribir; **Escribir aquí** cambia a otra (una a la vez).
- **Buscar en el cuaderno** filtra las secciones por título y texto; **Expandir todo / Contraer todo** para leerlo
  entero o ver solo los títulos.
- **Nota rápida** (abajo): escribes y pulsas **Anotar** (o Ctrl+Intro). Va al final de la sección de la **sesión en
  curso**, o de la última si es de las últimas 12 horas; si no, abre una sección nueva ("Notas del 31 de octubre").
- **+ Nueva sección** para empezar un capítulo con título.
- **Compartir** en cada sección: eliges compañeros de tu partida; ellos la leen (sin poder escribir) en tu cuaderno.
  Sin nadie marcado vuelve a ser privada. El GM lo lee todo.
- **Abrir sola** lleva a la sección como página (para renombrarla o borrarla); **← Ver en el cuaderno** vuelve.
- Las secciones ya no salen en el árbol de páginas, y los títulos del diario usan la letra normal (no Cinzel).

## El diario (F6.1)

**Dónde está:** el jugador llega a su diario con **Mi diario** (barra de arriba), **Diario** (panel lateral) o
**Diario** (barra de abajo del móvil). Es el del **personaje activo**. La primera vez sale **Abrir mi diario**, que crea
la carpeta "📔 Diario de Lyra · Los Lobos" dentro de la carpeta **Diarios** del mundo. Las dos las ve todo el mundo: que
un diario exista no es secreto, lo que lleva dentro sí puede serlo.

**Escribir una entrada:** en la carpeta del diario, **Nueva entrada**:
- un título;
- **Pública** (la lee todo el mundo, también quien juega otras partidas, W-07) o **Privada** (solo tú y el GM).

La entrada es una página normal. Se escribe con el mismo editor de bloques que usa el GM (texto, títulos, listas,
menciones `@`, botones de tirada…) y **se guarda sola**. En modo jugador el editor no tiene:
- "¿Quién lo ve?" en los bloques: lo decide la entrada entera;
- puntos de guardado (son del GM);
- imágenes ni vistas de colección (necesitan permisos de GM).

Arriba de la entrada, el autor puede cambiarle el **título**, hacerla **pública o privada** y **borrarla** (va a la
papelera: el GM puede recuperarla durante 30 días).

**Sesión:** si hay una sesión de juego en curso en esa partida, la entrada queda apuntada en ella (SES-02). Escribir el
diario no abre una sesión automática.

**Quién hace qué (lo comprueba la base de datos):**

| | Su jugador | Otro jugador | GM |
|---|---|---|---|
| Abrir el diario | ✅ | ❌ | ✅ |
| Crear, renombrar, publicar/ocultar y borrar entradas | ✅ | ❌ | (con sus herramientas de siempre) |
| Escribir en los bloques de sus entradas | ✅ (sin cambiar su visibilidad) | ❌ | ✅ |
| Leer una sección compartida (FP.5) | ✅ | ✅ si es su compañero y se la compartió | ✅ |
| Leer una entrada privada | ✅ | ❌ (ni sabe que existe) | ✅ |

**Por dentro:**
- `pages.journal_participation_id` dice de qué participación es una página del diario.
- `participations.journal_page_id` apunta a su carpeta, y `worlds.journals_folder_id` a la carpeta "Diarios".
- El jugador escribe los bloques con el `apply_block_ops` de siempre: una regla de RLS (`blocks_write_journal`) le deja
  hacerlo solo en **sus** entradas vivas y sin cambiar la visibilidad.
- Las páginas del diario se crean y cambian con `open_journal`, `create_journal_entry`, `rename_journal_entry`,
  `share_journal_entry`, `add_journal_note` y `trash_journal_entry` (FP.5).
- Lo escrito sin internet entra por `receive_journal_send` (T6b), que no usa esa regla pero comprueba lo mismo: solo secciones
  vivas del diario propio.
- `journal_page_info` le dice a la pantalla si una página es un cuaderno o una sección, y si es tuya.

**Qué puedes probar:**
- Como Ana, pulsa **Mi diario** → **Abrir mi diario**, escribe dos secciones y comparte una con Tork.
- Como Bruno, en **Diarios → Diario de Lyra · Los Lobos**, verás solo la compartida, sin poder escribir en ella.
- Como Ana, en **Diarios → Diario de Tork · Los Lobos**, verás "La puerta de la fortaleza" (Bruno la comparte con Lyra)
  pero no la privada de Tork:
  lleva un CANARIO y el test canario vigila que nunca llegue.

## Privacidad de las menciones (F6.2)

**Bloques privados:** en una sección (útil sobre todo en una **compartida**), el menú ⋮⋮ de cada bloque tiene **🔒 Privado**. Un bloque privado solo
lo leen su autor y el GM (y lo que tenga dentro, igual). Se ve con un borde punteado violeta y un candado. Si pulsas
Intro al final de un bloque privado, o lo duplicas, el nuevo también nace privado: lo privado nunca se hace público
sin querer. Fuera del diario no hay bloques privados (ni para el GM: la base lo rechaza).

**Backlinks con privacidad dual (DIA-03):** una mención `@Capitana Vesna` en un bloque público deja un backlink en la
página de Vesna que ve todo el mundo; desde un bloque o una entrada privada, solo lo ven su autor y el GM. No hizo falta
nada nuevo: los backlinks ya exigen poder ver el **bloque** que menciona.

**Solo mencionas lo que ves (DIA-04):** el selector `@` ya solo ofrecía páginas visibles; ahora además la base de datos
rechaza guardar una mención a cualquier otra página ("Solo puedes mencionar páginas que ves"), aunque alguien
conozca su id. Una página que no existe da el mismo error: no se puede usar para averiguar nada.

**Un `???` no se pierde:** si el GM oculta una página que Ana mencionó en su diario, Ana ve `???`. Antes, al seguir
escribiendo en ese bloque, el guardado fallaba (el navegador no sabía a qué página apuntaba). Ahora cada `???` llega
con una **firma** (`ref`): el id del bloque y un código HMAC hecho con una clave que solo tiene PostgreSQL
(`mention_ref_key`, que nadie puede leer). Al guardar, la base traduce la firma otra vez a su página. La firma:
- no dice qué página es, ni si dos `???` son la misma (cambia con cada aparición);
- solo se traduce si quien guarda ve el bloque de donde salió (copiar un `???` de un bloque ajeno oculto no sirve);
- sobrevive a partir el bloque con Intro o a copiar y pegar; una inventada simplemente desaparece.

**Por dentro:**
- `blocks.visibility = 'private'` solo en páginas del diario; `blocks_compute_visibility` le pone como dueño al autor
  de la entrada. La regla `blocks_write_journal` deja al jugador elegir `all` o `private`.
- `get_page_blocks` le devuelve al autor la visibilidad de los bloques de **su** entrada (a nadie más) y pone la
  firma en cada `???` (`resolve_block_mentions`); `blocks_canonical_mentions` las traduce al guardar
  (`restore_hidden_mentions`) y comprueba las menciones nuevas.
- Test pgTAP `journal_privacy.test.sql`.

**Qué puedes probar:**
- Como Ana, en una entrada **pública** de su diario, abre el ⋮⋮ de un párrafo y marca **🔒 Privado**.
- Como Bruno, abre esa entrada: verás el resto, pero no ese párrafo.
- En **Diarios → Diario de Tork · Los Lobos → La puerta de la fortaleza** hay un párrafo privado de Tork que menciona a
  la Capitana Vesna: Bruno y el GM lo ven (y su backlink en la página de Vesna); Ana no ve ni el párrafo ni el backlink.

## Solicitudes de conocimiento: el jugador (F6.3)

**Pedir información:** en cualquier página que ves (menos tu propio diario) hay un botón **Solicitar información**. Se
abre un formulario con:
- **¿Por qué tu personaje lo sabría?** (obligatorio): el motivo, para que el GM decida;
- **Pruebas de tu diario** (opcional): hasta 5 entradas del diario del personaje activo.

**Pedir más sobre una parte:** junto a cada párrafo que ves aparece **❓ Pedir más sobre esto** (en el ordenador, al
pasar el ratón). Abre el mismo formulario citando ese párrafo.

La solicitud queda en tu **personaje activo** (el de "Jugando como"). Pedir **no te enseña nada** (REQ-04): solo puedes
pedir sobre lo que ya ves, y lo que el GM apruebe lo verás porque te lo **revela**, con el sistema de siempre.

**Mis solicitudes** (panel lateral → **Solicitudes**): cada una con su estado (**Pendiente**, **Aprobada**, **Aprobada en
parte**, **Rechazada**), la página, la parte citada, tu motivo, tus pruebas y, cuando llegue, la respuesta del GM.
Las pendientes se pueden **retirar**.

**Reglas (las comprueba la base de datos):**
- Máximo **5 pendientes** por jugador en cada mundo (K-03). Retirar una deja sitio.
- No se puede pedir dos veces lo mismo mientras está pendiente.
- Solo ves **tus** solicitudes (K-04): ni las de tus compañeros ni que existan.
- Si el GM oculta después la página, tu solicitud sigue ahí, pero como **???** (sin título ni la parte citada).
- El GM no pide información (la responde, en la F6.4).

**Por dentro:**
- Tabla `knowledge_requests` (DATA_MODEL §3.13) **sin acceso directo**: `page_id` podrá ser una página oculta para
  quien pidió (F6.5).
- Funciones `create_knowledge_request`, `withdraw_knowledge_request` y `my_knowledge_requests` (esta devuelve solo
  lo que hoy ves: título o nada, nunca texto oculto).
- Test pgTAP `knowledge_requests.test.sql`. En el mundo demo, Bruno tiene una solicitud pendiente sobre la Capitana
  Vesna con un CANARIO: el test canario vigila que Ana nunca la reciba.

**Qué puedes probar:**
- Como Ana, en **Capitana Vesna**, pasa el ratón por "Dicen que nunca ha perdido un duelo." y pulsa ❓. Escribe un
  motivo y envía.
- Abre **Solicitudes** en el panel lateral: verás la tuya **Pendiente**; puedes retirarla.
- Envía 5 y prueba una sexta: te avisará de que esperes al GM.

## La bandeja del GM (F6.4)

**Dónde está:** panel lateral → **Solicitudes**. El GM ve todas las solicitudes del mundo, las **pendientes primero**,
con quién la pidió ("Lyra · Los Lobos (Ana)"), la página y el motivo.

**Revisar una:** al abrirla ves el motivo, las pruebas del diario y la parte sobre la que preguntó. Debajo, **la página
entera en orden** (bloques, Infobox y pestañas de imagen):
- lo que ese personaje **ya ve** sale en gris con ✓;
- lo que **no ve** tiene una casilla; la parte por la que preguntó va resaltada ("← lo pidió aquí");
- si no ve ni la página, arriba sale **La página «…»**.

**Qué revelar:**
- **Revelar lo marcado:** solo lo que marques. Para ver algo hay que ver lo que lo contiene: si marcas un párrafo de un
  panel oculto, el panel se marca solo (y la página, si no la veía).
- **Revelar todo:** todo lo que ese personaje aún no ve de esa página.
- **Rechazar:** no cambia nada.
En los tres casos puedes dejarle un **mensaje** ("Lo recuerdas de tu infancia en el puerto").

**A quién (K-02):** **solo a quien lo pidió** (por defecto), **a toda su partida** o **a algunos personajes** de esa
partida. Nunca fuera de ella, y siempre incluye a quien lo pidió.

**Lo que no marcas se queda como estaba.** Revelar usa la visibilidad de siempre (añade a quien elegiste a "¿Quién lo
ve?"). Lo que estaba "como su contenedor" y no marcaste se **fija** con la visibilidad que tenía el contenedor antes:
así, si revelas el panel pero no uno de sus párrafos, ese párrafo sigue oculto para todos los que no lo veían.

**Estado:** si después de revelar ese personaje ya ve toda la página, la solicitud queda **Aprobada**; si queda algo
oculto, **Aprobada en parte**. El jugador lo ve en **Mis solicitudes**, con tu mensaje.

**Por dentro:**
- `gm_knowledge_requests` (la bandeja), `knowledge_request_review` (la página marcando lo que no ve:
  `participation_knows` mira lo que ve **ese personaje en esa partida**, no su jugador con todos sus personajes) y
  `resolve_knowledge_request` (revela con `with_audience` y fija lo no elegido con `pin_unchosen`). Solo el GM; un
  jugador recibe "no encontrada".
- Una columna oculta de una colección no se revela desde aquí (cambiaría todas sus entradas): sale marcada.
- Test pgTAP `request_inbox.test.sql`.

**Qué puedes probar:**
- Como Ana, pide información sobre la **Capitana Vesna**.
- Como GM, en **Solicitudes**, ábrela: verás "Trasfondo oscuro" con casilla y lo que Lyra ya ve con ✓. Marca solo el
  párrafo de dentro (el panel se marca solo), elige **Solo a Lyra · Los Lobos**, escribe un mensaje y **Revelar lo
  marcado**.
- Como Ana, abre la Capitana Vesna: ya ves el panel y ese párrafo. Como Bruno, nada cambió.

## Menciones a bloques y pedir desde un `???` (F6.5)

**Mencionar una parte de una página (NAV-09):** al escribir una mención, pon **›** o **>** después del nombre de la
página: `[[Capitana Vesna > Apar` (o `@Vesna>Apar`, sin espacios). El selector ofrece las partes de esa página que ves
(primero los títulos). La mención se lee **Capitana Vesna › Apariencia** y lleva directamente a esa parte de la página.
Si quien lee no ve la página **o esa parte**, ve `???` (S-02), igual que con cualquier mención.

**Pedir desde un `???` (REQ-01c):** **clic derecho** sobre un `???` (o **mantener pulsado** en el móvil) →
**Solicitar información**. Se abre el formulario de siempre, citando la frase donde está el `???`.
- El navegador nunca sabe adónde apunta: solo envía la **firma** del `???` (F6.2) y la base la traduce.
- En **Mis solicitudes** sale como **???**, con la frase donde estaba; nunca el título. Tampoco si el `???` apuntaba a una
  parte oculta de una página que sí ves (diría dónde está el secreto).
- No avisa de "ya lo pediste": eso diría si dos `???` son lo mismo.

**Lo que ve el GM (REQ-08):** en la bandeja, la página **real**; en la revisión, "Lo pidió desde un enlace desconocido
(???) en **Puerto Niebla**" con la frase (y la mención ya resuelta), y "Apunta a la parte: …" con el enlace al bloque.

**Por dentro:**
- La mención guarda `page_id` y, si apunta a un bloque, `block_id`. `get_page_blocks` le pone título y texto del bloque
  (`block_label`) solo si quien lee ve los dos; `find_page_blocks` alimenta el selector.
- Las firmas firman "página" o "página#bloque"; `create_knowledge_request_from_mention` crea la solicitud con
  `page_id` y `target_block_id` del destino y `source_block_id` del bloque donde estaba el `???`.
- `knowledge_request_source` (solo GM) da el bloque de origen con su página.
- Test pgTAP `block_mentions.test.sql`. En el mundo demo, Puerto Niebla menciona **Capitana Vesna › Apariencia** y el
  panel oculto "Trasfondo oscuro" (Ana ve `???`; su título lleva CANARIO).

**Qué puedes probar:**
- Como Ana, abre **Puerto Niebla**: "Su aspecto: **Capitana Vesna › Apariencia**" (pulsa: te lleva a esa parte) y "Su
  pasado: ???".
- Clic derecho sobre ese `???` → **Solicitar información** → envía. En **Solicitudes** sale "???".
- Como GM, ábrela en **Solicitudes**: verás que se pidió desde Puerto Niebla y que apunta a "Trasfondo oscuro".
- En tu diario, escribe `[[Capitana Vesna > Apar` y elige **Apariencia**.

## La campana de avisos (F6.6)

**Dónde está:** la **campana** de la barra de arriba (también en el móvil), con un número cuando hay avisos sin leer.
Al abrirla ves los últimos avisos; al pulsar uno vas a lo que trata y queda leído. **Marcar todo como leído** los limpia.
El número se actualiza solo cada medio minuto y al volver a la pestaña.

**Qué avisos hay:**

| Para | Aviso | Lleva a |
|---|---|---|
| GM | «Lyra · Los Lobos pidió información sobre «Capitana Vesna»» | la solicitud en la bandeja |
| Jugador | «Tu solicitud sobre «Capitana Vesna» fue aprobada / aprobada en parte / rechazada» | Mis solicitudes |
| Jugador | «Nueva información en «Puerto Niebla»» (cuando el GM le revela algo de esa página, S-04) | la página |

**Nunca dicen lo que no puedes ver (NOTIF-04):** un aviso guarda solo ids y el texto se arma **cuando lo lees**, con lo
que ves en ese momento:
- si la página ya no la ves, sale **«???»** («Tu solicitud sobre «???» fue rechazada»);
- un «Nueva información» de una página que el GM volvió a ocultar **desaparece**.

**Sin ruido:** revelar varias partes de la misma página da **un solo** aviso hasta que lo leas; quien pidió algo recibe
«tu solicitud fue aprobada» (no además «nueva información»); el GM no se avisa a sí mismo; publicar una entrada del
diario o unirse a una partida no avisa a nadie.

**Revelar en silencio (S-04):** en **Ajustes → Avisos**, apaga «Avisar a los jugadores cuando les revelas algo». Las
respuestas a sus solicitudes se avisan siempre. (Es la propuesta por defecto de la duda S-04 de QUESTIONS.)

**Por dentro:**
- Tabla `notifications` (DATA_MODEL §3.14) **sin acceso directo**: los avisos los crean triggers (al crear y resolver
  una solicitud, y `notify_reveal` cuando cambia la visibilidad efectiva de una página, bloque, propiedad o pestaña y lo
  hace el GM) y se leen con `my_notifications`, `my_unread_notifications` y `mark_notifications_read`.
- Los avisos no viajan solos por tiempo real (F-09): la campana pregunta al servidor.
- Test pgTAP `notifications.test.sql`. En el mundo demo Ana tiene una solicitud rechazada sobre el `???` de la Capitana
  Vesna y un «nueva información» de una página que ya no ve: el canario vigila que su título (con CANARIO) no llegue.

**Qué puedes probar:**
- Como Ana, abre la campana: «Tu solicitud sobre «???» fue rechazada».
- Como Ana, pide información sobre la Capitana Vesna. Como GM, la campana muestra el aviso: púlsalo y resuélvela.
- Como Ana, la campana dice cómo quedó.
- Como GM, revela a Los Lobos una página oculta: Ana y Bruno reciben «Nueva información en …».

## DoD v1.0 (F6.7)

> **DoD v1.0:** cubre la wiki + la mesa de juego para una partida real durante un mes sin incidencias de secretos.

Lo comprueba el test e2e **"DoD v1.0"** (`e2e/canary.spec.ts`), con tres navegadores a la vez:

1. El **GM** juega en Los Lobos y abre la sesión "Noche del DoD v1.0".
2. Crea la página **"La torre del faro"** (nace oculta), escribe un párrafo para el grupo y otro con un **secreto**, oculta
   el secreto y revela la página a Los Lobos.
3. **Ana** y **Bruno** ven la página, pero no el secreto.
4. Ana escribe en su **diario** una sección que comparte con Tork, con un **párrafo privado**.
5. Ana pide **"más sobre esto"** de la puerta.
6. El GM se entera por la **campana**, abre la solicitud y revela el secreto **solo a Lyra**.
7. Ana recibe el aviso **"aprobada"** y ve el secreto. Bruno sigue sin verlo, no recibe ningún aviso de la torre y lee el
   diario de Ana sin su párrafo privado.
8. El GM termina la sesión.

Durante toda la prueba se leen **todas** las respuestas que le llegan a Bruno: el test falla si aparece el secreto, lo
privado del diario o el motivo de la solicitud de Ana. A Ana se le vigila que no le llegue ningún CANARIO.

**El canario, ampliado a la F6** (además de lo de siempre):
- bloque **privado** dentro de la sección que Tork comparte con Lyra, y su backlink en la Capitana Vesna;
- la **solicitud** de Bruno (Ana nunca la ve) y la de Ana (Bruno nunca la ve), y la revisión de una solicitud, que solo
  abre el GM;
- una **mención a un bloque oculto** (`???` en Puerto Niebla);
- **avisos**: la solicitud de Ana desde un `???` sale como «???» y el «nueva información» de una página que ya no ve no
  aparece.

El "mes de partida real sin incidencias" ya no lo puede comprobar un test: se comprueba jugando. Si aparece cualquier
fuga, se añade al canario antes de arreglarla.

**Pendiente para después de v1.0:** fecha de calendario en las entradas (DIA-05), la skill de IA que redacta solicitudes
(REQ-07), avisos push en Android (NOTIF-05) y los avisos de IA, deshacer propio y respaldos (llegan con sus fases).
