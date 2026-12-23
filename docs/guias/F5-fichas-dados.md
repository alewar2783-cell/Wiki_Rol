# Guía F5 — Fichas, fórmulas, dados y sesiones

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F5): que cada personaje tenga una **ficha** viva (contadores, barras, estados y fórmulas que se
> calculan solas), que se pueda **tirar dados** desde la ficha o desde una bandeja, que todos vean las tiradas **al
> instante** y que la mesa se organice en **sesiones de juego**.
> **DoD:** en una sesión (presencial u online), los jugadores tiran desde sus fichas en el móvil y todos ven el registro
> al instante, agrupado bajo "Sesión N"; el GM tira en secreto.

Esta fase se hace **por partes pequeñas**: al terminar cada una te cuento qué hay y qué puedes probar, y seguimos cuando
me digas.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F5.1** | **Motores** (lógica pura, sin pantallas): el de **fórmulas** (`floor((@fuerza - 10) / 2)`, funciones, comparaciones, variables, ciclos, 🔒) y el de **dados** (`2d8 + 1d14 + 4`, cualquier dado de 2 a 1000 caras, `4d6kh3`, `2d20kl1`, desglose). Tests con cobertura ≥ 95 % (98 %) | ✅ |
| **F5.2** | **Bloques de ficha**: contador (− valor +), barra (actual/máx), casillas de estado y bloque de fórmula; **variables de página** (`@fuerza`) y 🔒 cuando una fórmula depende de algo oculto | ✅ |
| **F5.3** | **Tiradas**: se tira en el **servidor** (azar seguro), botón de tirada en el texto (`[Ataque: 1d20 + @fuerza]`), bandeja de dados con botones rápidos, micro-panel (ventaja, +N, ×2, oculta), **registro de tiradas** en tiempo real y tiradas secretas del GM | ✅ |
| **F5.4** | **Sesiones de juego** por partida: iniciar/terminar, "Sesión N", página de resumen y tiradas agrupadas por sesión | ✅ |
| **F5.5** | **Fichas de los jugadores**: ficha de partida de cada personaje que su jugador puede usar (vida, contadores), cambios en tiempo real y cómoda en el móvil | ✅ |
| **F5.6** | Sesiones automáticas, informe de sesión, panel de auditoría y comprobación del DoD | ✅ |

## Decisiones

- **Los motores son lógica pura** (`src/engines/`): no saben de React ni de la base de datos. Reciben texto y devuelven un
  resultado; el azar se les pasa desde fuera. Así se prueban a fondo.
- **Los dados los tira la base de datos** (F5.3, DICE-05): `roll_dice` saca cada dado con el azar seguro de PostgreSQL
  (`gen_random_bytes`) y lo guarda; nadie puede escribir en el registro directamente. La app manda la fórmula ya resuelta
  y, al leer, el motor reproduce esos dados para calcular el total y el desglose. Así nadie puede inventarse un
  resultado y no hace falta guardar ninguna clave secreta de servidor (ADR-006). La excepción son las tiradas hechas sin
  internet (T6d): las tira el celular y llevan siempre la marca «Sin conexión».
- **Un solo lenguaje para fórmulas y dados.** Las dos cosas comparten números, `+ − × ÷ ^`, paréntesis, variables `@fuerza`
  y funciones; los dados solo añaden `NdX`. Así una fórmula de ficha y una tirada se escriben igual.
- **Errores como valores:** una fórmula mal escrita no rompe la página; devuelve un error con un mensaje claro en español
  que se muestra en el bloque (SHEET-05).
- **Las fichas son bloques normales** (F5.2): contador, barra, casillas y fórmula guardan su valor en el bloque, así que
  heredan todo lo que ya tienen los bloques (visibilidad, deshacer, puntos de guardado, plantillas). No hay tabla nueva.
- **Las fórmulas se calculan con lo que ya llegó** (F5.2): quien mira solo recibe los bloques y la Infobox que puede ver.
  La base de datos solo añade la lista de variables que **usan sus fórmulas** y están ocultas para él, para mostrar 🔒.
  El valor oculto nunca viaja, y el nombre de una variable oculta que ninguna fórmula visible usa, tampoco.

## Los motores (F5.1)

Todavía no se ven en la app: son las piezas que usarán las fichas y las tiradas de las próximas partes.

**Fórmulas** (`src/engines/formula/`) — lo que se puede escribir en una ficha:

| Escribes | Significa |
|---|---|
| `@fuerza`, `@{Verdadera Lealtad}` | El valor de una variable de la página (el nombre se lee sin tildes ni mayúsculas) |
| `+ − × ÷ ^ ( )` (también `* /`) | Operaciones; `^` es potencia. Decimales con punto o coma |
| `< <= > >= = !=` (también `≤ ≥ ≠`) | Comparaciones: dan 1 (sí) o 0 (no) |
| `floor`, `ceil`, `round`, `abs`, `min`, `max` | Redondear hacia abajo/arriba/al más cercano, valor absoluto, mínimo, máximo |
| `if(condición, si sí, si no)` | Elige un valor. Ej.: `if(@vida <= 0, 1, 0)` |

- Ejemplo: `floor((@fuerza - 10) / 2)` con Fuerza 16 da **3**.
- **Variables que usan otras:** se calculan en el orden correcto. Si `@a` usa `@b` y `@b` usa `@a`, el bloque dice
  "Referencia circular: @a → @b → @a" en lugar de colgarse.
- **🔒** Si una fórmula usa algo que quien mira no puede ver, no se calcula (ni el resto): así el resultado no delata el
  secreto (SHEET-07).
- **Errores claros:** "No se puede dividir entre cero.", "Falta cerrar un paréntesis (posición 6).", "No existe la
  variable @destreza."…

**Dados** (`src/engines/dice/`) — lo mismo que una fórmula, más:

| Escribes | Significa |
|---|---|
| `1d20`, `d20` | Un dado de 20 caras (cualquier dado de 2 a 1000 caras: `1d14`, `3d7`…) |
| `2d8 + 1d14 + 4` | Varios dados distintos y números |
| `2d20kh1` / `2d20kl1` | Ventaja / desventaja: tira 2 y se queda con el más alto / más bajo |
| `4d6kh3` | Tira 4d6 y suma los 3 mejores |
| `1d20 + @fuerza` | Usa las variables de la ficha |

- El resultado trae el **desglose**: `4d6kh3 [6, 2, 5, ~2~] = 13` (los dados descartados van tachados).
- Límites: como mucho 100 dados por término y 500 por tirada. `0d6`, `1d1` o `3d6kh4` dan un error que explica por qué.
- El azar se le pasa desde fuera: en el servidor será un azar seguro (F5.3), y en los tests uno fijo para comprobar cada caso.
- Los tests de los motores tienen que cubrir al menos el **95 %** del código (ahora 98 %): si baja, `pnpm test` falla.

## Bloques de ficha (F5.2)

Se insertan con el menú **/** (escribe "contador", "barra", "vida", "estados", "fórmula" o "ficha"). Cada uno tiene una
rueda ⚙ a la derecha para sus ajustes: nombre, **variable** (la clave para usarlo en fórmulas) y lo propio de cada tipo.

| Bloque | Qué hace | Variables que crea |
|---|---|---|
| **Contador** | − valor +, con mínimo, máximo y paso (Fuerza, monedas…) | `@fuerza` |
| **Barra** | actual / máximo, con color. Clic en la barra = poner ese valor. El máximo puede ser una fórmula (`10 + @mod_fuerza * 2`) | `@vida` y `@vida_max` |
| **Casillas de estado** | Envenenada, Cegada… marcadas o no | una por casilla: 1 si está marcada, 0 si no |
| **Fórmula** | muestra lo que da una fórmula, recalculado al momento | `@clave` si le pones una (opcional) |

- **Variables de la Infobox:** las propiedades **Número** y **Casilla** también son variables, con su clave (`@nivel`).
  Una propiedad Número vacía avisa: "@nivel no tiene valor."
- **Claves repetidas:** si dos cosas usan la misma clave, las fórmulas lo dicen ("Hay dos variables @nivel…").
- **🔒 (SHEET-07):** si una fórmula usa una variable que el jugador no puede ver (un bloque oculto, una propiedad o un
  valor ocultos), el jugador ve 🔒 y no el número. Ejemplo en el mundo demo: la **Ficha de Lyra** tiene "Corrupción"
  oculta; el GM ve "Resistencia a la oscuridad = 6", Ana ve 🔒.
- **Quién toca qué:** por ahora solo el GM cambia valores (en su editor). Los jugadores verán su ficha y podrán usar
  vida y contadores en la F5.5, con cambios en tiempo real.

**Qué puedes probar:** entra como GM en *Personajes › Ficha de Lyra*, sube la Fuerza con **+** y mira cómo cambian el
modificador, el máximo de la Vida y el Ataque. Abre la ⚙ de una fórmula y escribe algo mal (`@fuerza / 0`, `@a` que use
`@a`…) para ver los avisos. Luego usa **Ver como… Lyra · Los Lobos**: "Corrupción" no aparece y su fórmula sale con 🔒.

## Tiradas (F5.3)

**Dónde se tira:** los botones **Dados** y **Registro de tiradas** de la barra de arriba (en el móvil, los de la barra de
abajo) abren el panel de dados en cualquier pantalla del mundo:

- **Bandeja:** escribe una fórmula (`2d8 + 1d14 + 4`) y pulsa **Tirar**, o usa los **dados rápidos** (d2 … d30 y d100).
- **Botones de tirada en el texto (DICE-03):** escribe `[Ataque con espada: 1d20 + @fuerza]` en un bloque de texto y se
  convierte en un botón 🎲. **Clic = tirar** con las variables de esa página. **Clic derecho** (o mantener pulsado en el
  móvil) = abrir los **modificadores** con esa tirada.
- **Modificadores (DICE-04):** ventaja o desventaja con 1–3 dados extra (`1d20` → `2d20kh1`), sumar/restar N y
  multiplicar ×2/×3/×4 (con etiqueta: "+2 bendición", "×2 crítico"), repetir varias veces y **quién la ve**. No cambian
  la fórmula del botón; se vacían después de tirar.

**Con qué partida se tira:** un jugador, con su personaje activo (selector de arriba); el GM, en la **partida en curso**
que elija arriba. Sin eso, el panel explica qué falta. En "Ver como…" solo se mira (no se tira).

**Quién ve cada tirada:**

| Visibilidad | La ve | Los demás ven |
|---|---|---|
| Toda la partida | todos los de esa partida | — |
| Privada (jugador) | quien tiró y el GM (D-04) | nada |
| Secreta (GM) | solo el GM | "El GM tiró en secreto", sin resultado (D-03) |

**Registro (LOG-01):** quién tiró (personaje y jugador, o GM), desde qué botón, la fórmula original y la resuelta
(`1d20 + @fuerza → 1d20 + 3`), el desglose por dado (los descartados, tachados), los modificadores, el total y la hora.
Se actualiza **solo** cuando alguien de la partida tira (tiempo real: "En directo"). El aviso de tiempo real no lleva
nada de la tirada: cada uno vuelve a pedir el registro y la base de datos le da solo lo que puede ver.

**Qué puedes probar:** como Ana, en *Ficha de Lyra* pulsa **🎲 Ataque con espada** (1d20 + Nivel + Modificador de
Fuerza). Haz clic derecho en **🎲 Daño** y tira con ventaja y ×2. En el registro verás la tirada de Tork y "El GM tiró en
secreto". Como GM, elige **Los Lobos** arriba y tira con "Secreta": tú ves el resultado; Ana, solo el aviso.

## Sesiones de juego (F5.4)

Una **sesión de juego** es una tarde de juego: pertenece a una **partida**, tiene número automático (**Sesión 1, 2,
3…**), un título opcional y la fecha real en que empezó y terminó (SES-01).

- **Iniciar y terminar (solo el GM):** en la portada del mundo, cada partida tiene su lista de **Sesiones** con el botón
  **Iniciar sesión** (con un título opcional, p. ej. "La cripta") o **Terminar sesión**. Lo mismo sale en el panel de
  dados, para la partida en curso. Solo puede haber **una sesión en curso por partida**.
- **Las tiradas se apuntan en la sesión en curso (SES-02):** la base de datos lo hace sola al tirar. Las tiradas sin
  sesión quedan en **"Fuera de sesión"**.
- **Página de resumen (SES-03):** al iniciar una sesión se crea su página "Sesión N: título" dentro de la carpeta
  **🎲 Sesiones · \<partida\>** (se crea la primera vez). Las dos **nacen ocultas**: escribe el resumen y revélalo cuando
  quieras. En la lista de sesiones sale un enlace **Resumen** para quien pueda ver esa página.
- **Las sesiones no son secretas (W-06):** todos los miembros ven las sesiones de todas las partidas, con su número,
  título y fechas. Por eso el título lo ven todos; lo secreto va en el resumen.

**El registro, agrupado (LOG-05):** en el panel de dados, el registro sale **agrupado por sesión** ("Sesión 2: La
emboscada", "Sesión 1…", "Fuera de sesión") y arriba dice qué sesión está en curso. Muestra las 50 tiradas más nuevas;
**Ver tiradas anteriores** trae 50 más. Cuando el GM inicia o termina una sesión, los paneles abiertos se actualizan
solos (el mismo aviso de tiempo real que las tiradas).

**Limpiar el registro (solo el GM):** cada grupo tiene **Borrar estas tiradas** y al final está **Limpiar todo el
registro**. Las dos piden confirmación ("¿Seguro? No se puede deshacer.") y borran de verdad.

**Qué puedes probar:** el seed trae la **Sesión 1: El camino al norte** de Los Lobos, ya terminada y con su resumen
revelado. Como GM, en la portada pulsa **Iniciar sesión** en Los Lobos con el título "La cripta": aparecen la Sesión 2
y su resumen oculto en el árbol. Elige Los Lobos arriba, abre los dados y tira: la tirada sale bajo "Sesión 2: La
cripta". Como Ana verás la lista de sesiones y el enlace al resumen de la Sesión 1, pero no la carpeta ni el resumen
nuevo.

**Arreglo del tiempo real:** el navegador a veces se conectaba al tiempo real antes de leer la sesión del usuario; entraba
como anónimo y la base de datos rechazaba la suscripción, aunque el panel dijera "En directo". Ahora espera a la sesión
antes de suscribirse, y "En directo" solo se enciende cuando la base de datos confirma la suscripción.

## Fichas de los jugadores (F5.5)

Cada personaje tiene una **ficha de partida** en cada partida en la que juega ("Ficha de Lyra · Los Lobos"). Es una
página normal de la wiki, enlazada a esa participación (ROLE-06).

- **Crearla (solo el GM, HIER-05):** en la portada del mundo, junto a cada personaje sin ficha, sale **+ Crear ficha**
  con un selector: **en blanco**, desde una **plantilla** o **copiando** la ficha que ese personaje ya tiene en otra
  partida. La ficha nueva va a la carpeta **📋 Fichas · \<partida\>** (oculta) y la ve **solo ese personaje en esa
  partida** (y el GM).
- **Al copiar (F-25):** se copian los bloques, la Infobox y las imágenes (la misma imagen, sin duplicar el archivo). Lo
  revelado al personaje en la partida de origen pasa a la de destino; lo revelado a **toda la partida de origen**
  queda **oculto**, para que el GM decida.
- **Usarla (el jugador, ROLE-09):** en **su** ficha, el jugador puede pulsar − / + en los contadores, cambiar la barra
  (también tocándola) y marcar casillas de estado. Solo eso: el texto, los bloques y la visibilidad siguen siendo del
  GM (R-04). Lo hace la función `use_sheet_block`, que comprueba que la ficha es suya, que ve ese bloque y que el valor
  está dentro de su mínimo y máximo. Un contador oculto no se puede tocar (ni se sabe que existe).
- **En directo (SHEET-08):** cada cambio de valor deja un aviso sin datos (`sheet_events`). Quien está mirando esa
  ficha la vuelve a pedir (las fórmulas se recalculan solas), y el editor del GM pone al día ese valor sin pisar lo que
  él esté escribiendo. También al revés: si el GM cambia un contador, el jugador lo ve al momento.
- **Mi ficha:** el jugador llega a la ficha de su personaje activo con el botón **Mi ficha** de la barra de arriba (en
  el móvil, **Ficha** en la barra de abajo). Los botones − / + miden 40 px en el móvil (32 px en el ordenador) y la barra se puede tocar en cualquier punto.

**Qué puedes probar:** como Ana, abre **Mi ficha** (Ficha de Lyra): sube la Fuerza y verás cambiar el Modificador y el
Ataque. A la vez, como Bruno (otra ventana), mira la Ficha de Lyra: ves los cambios al instante, sin botones. Como GM,
en la portada, pulsa **+ Crear ficha** junto a Tork; luego, como Bruno con Tork activo, **Mi ficha** te lleva a ella.

## Sesiones automáticas, informe y auditoría (F5.6)

**Sesión automática (AUDIT-05):** si en una partida alguien **tira dados**, o un **jugador mueve su ficha**, sin sesión
en curso, se abre sola una sesión **"Sesión N: Sin registrar"** (la fecha se ve junto a ella) (con la etiqueta *automática*). Así ninguna
tirada se queda suelta aunque el GM se olvide de iniciar la sesión.

- Se **cierra sola tras 3 horas sin actividad**. La base de datos la cierra la próxima vez que pasa algo en esa
  partida (con la hora de su última actividad); la app ya la muestra cerrada antes.
- Si el GM **inicia una sesión de verdad**, la automática que estuviera abierta se cierra.
- El GM tocando una ficha (desde el editor o con − / +) no abre sesiones: así preparar la partida no crea sesiones
  vacías.
- En el **informe** de una sesión, el GM puede **renombrarla** (deja de ser automática y ya no se cierra sola; si tiene
  resumen, también se renombra) o **unirla a otra** sesión de la misma partida (sus tiradas pasan a la otra y esta
  desaparece).

**Informe de sesión (AUDIT-06, solo el GM):** en la portada, cada sesión tiene el enlace **Informe**. Lo que pasó
mientras duró, sacado de las tiradas y del historial de cambios:

- **Tiradas:** quién, qué, el total (y si fue secreta).
- **Cambios en las fichas:** "Lyra · Vida: 10 → 7 (Ana)", "Lyra · Envenenada: sí".
- **Revelaciones:** páginas a las que se les cambió quién las ve ("oculta → todos").
- **Páginas creadas.**

Con **Copiar el informe** se copia como texto, para pegarlo en el resumen de la sesión (o dárselo a una IA más
adelante). **Ver todos los cambios de la sesión** abre la auditoría filtrada por esa sesión. Las revelaciones y las
páginas creadas son de todo el mundo durante esas horas (una revelación no dice para qué partida era).

**Panel de auditoría (AUDIT-03, solo el GM):** en el panel lateral, **Auditoría**. Todo lo que se ha creado, cambiado
o borrado en el mundo, lo más nuevo arriba: quién, qué, en qué página, por qué vía y cuándo, con los campos que
cambiaron (antes → después). Se filtra por **persona**, **partida**, **sesión**, **vía** (web, IA, sistema,
restauración) y **tipo de cambio**; pulsando el nombre de una página, solo esa página. Los filtros van en la dirección,
así que se pueden guardar o enlazar. "Ver más antiguos" trae 50 más.

**Detalles:**
- El historial guarda ahora la hora real de cada cambio (`clock_timestamp()`), para que el informe sepa qué pasó
  dentro de cada sesión.
- Que una sesión siga viva (cada tirada la mantiene abierta) no se apunta en el historial; abrirla y cerrarla, sí.
- El **respaldo al terminar cada sesión** (BAK-01) llega con la publicación (fase **FP**): en local no hay a dónde
  mandarlo.

**Qué puedes probar:** como Ana, tira dados sin que haya sesión: en el registro aparece "Sesión 2: Sin registrar". Como GM, en la portada, abre su **Informe**, cámbiale el nombre o únela a la Sesión 1. Mira la **Auditoría**
y filtra por Ana.

## DoD de la F5 ✅ (en local)

| Lo que pedía el ROADMAP | Dónde se ve |
|---|---|
| **Los jugadores tiran desde sus fichas en el móvil** | Ana, en tamaño móvil: **Ficha** en la barra de abajo y el botón 🎲 **Ataque con espada** de su ficha (F5.3, F5.5) |
| **Todos ven el registro al instante** | El registro "En directo" del panel de dados: Bruno ve la tirada de Ana sin recargar (F5.3) |
| **Agrupado bajo "Sesión N"** | El GM inicia "La noche del DoD" y las tiradas salen bajo ese título; sin sesión, se abre una automática (F5.4, F5.6) |
| **El GM tira en secreto** | Con "Secreta (solo tú)", los jugadores solo ven "El GM tiró en secreto" (F5.3) |

Lo comprueba entero el test e2e **"DoD F5"** (Ana en un navegador de móvil, Bruno y el GM a la vez), que además abre el
informe de la sesión y la auditoría.

**F5 completa (en local) 🎉** — Quedan para más adelante: el respaldo al terminar cada sesión (BAK-01, con la
publicación), la lista "Revisar al copiar" de las fichas copiadas (F-25), que el jugador cambie propiedades de la
Infobox de su ficha, deshacer los propios guardados (ROLL-04, con los diarios en F6), resaltar críticos (LOG-04) y la
vista de sesión para los jugadores (SES-04).
