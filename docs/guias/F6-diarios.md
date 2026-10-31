# Guía F6 — Diarios, solicitudes de conocimiento y avisos → v1.0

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
| **F6.4** | **Bandeja del GM**: ver lo que el personaje aún no sabe, revelar todo, una parte o rechazar, y a quién (REQ-02, REQ-03) | ⏳ |
| **F6.5** | **Menciones a bloques** (`@Aldric › Trasfondo`) y pedir información desde un `???` (NAV-09, REQ-01c, REQ-08) | ⏳ |
| **F6.6** | **Campana de avisos**: solicitudes, revelaciones y cambios, con textos que nunca dicen lo que el destinatario no puede ver (NOTIF-01..04) | ⏳ |
| **F6.7** | Comprobación del **DoD v1.0** (canario ampliado con diarios y solicitudes) | ⏳ |

## Decisiones

- **El diario es de cada personaje en cada partida** (R-10): "Diario de Lyra · Los Lobos" y "Diario de Lyra · Solo de
  Ana" son distintos.
- **Un diario es una carpeta de páginas normales.** Cada entrada es una página de la wiki dentro de la carpeta del
  diario, así hereda todo: bloques, menciones, búsqueda, historial. No hay un editor aparte.
- **El jugador escribe solo en lo suyo** (R-04, ROLE-09): puede editar los bloques de **sus** entradas, nada más. La base
  de datos lo hace cumplir con una regla de RLS en `blocks`; las páginas del diario se crean, renombran y borran con
  funciones que comprueban que el diario es suyo.
- **Pública o privada, nada más.** En su diario el jugador no tiene el selector "Revelar a…": una entrada es **pública**
  (la lee todo el mundo, W-07) o **privada** (él y el GM). Dentro de una pública, cada bloque puede ser **como la
  entrada** o **privado** (F6.2); nunca "oculto" ni "revelado a…".
- **Un `???` nunca dice qué es**, ni siquiera al guardarlo: viaja con una firma opaca (F6.2).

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
| Leer una entrada pública | ✅ | ✅ (aunque juegue otra partida) | ✅ |
| Leer una entrada privada | ✅ | ❌ (ni sabe que existe) | ✅ |

**Por dentro:**
- `pages.journal_participation_id` dice de qué participación es una página del diario.
- `participations.journal_page_id` apunta a su carpeta, y `worlds.journals_folder_id` a la carpeta "Diarios".
- El jugador escribe los bloques con el `apply_block_ops` de siempre: una regla de RLS (`blocks_write_journal`) le deja
  hacerlo solo en **sus** entradas vivas y sin cambiar la visibilidad.
- Las páginas del diario se crean y cambian con `open_journal`, `create_journal_entry`, `update_journal_entry` y
  `trash_journal_entry`.
- `my_journal_page` le dice a la pantalla si una página es de tu diario (y nada de las ajenas).

**Qué puedes probar:**
- Como Ana, pulsa **Mi diario** → **Abrir mi diario** y escribe una entrada pública y otra privada.
- Como Bruno, en **Diarios → Diario de Lyra · Los Lobos**, verás solo la pública, sin poder escribir en ella.
- Como Ana, en **Diarios → Diario de Tork · Los Lobos**, verás "La puerta de la fortaleza" pero no la privada de Tork:
  lleva un CANARIO y el test canario vigila que nunca llegue.

## Privacidad de las menciones (F6.2)

**Bloques privados:** en una entrada **pública**, el menú ⋮⋮ de cada bloque tiene **🔒 Privado**. Un bloque privado solo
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
