# Guía SC — Simulador de combate (parte 1: motor y pelea única; parte 2a: habilidades)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo: que el GM arme una pelea entre fichas de la Wiki (y enemigos inventados al momento), la corra y lea **todo** lo
> que pasó en un registro en español, sin tocar ninguna ficha. Esta función se pidió el 2026-11-18/19, no estaba en el ROADMAP
> original, y es un proyecto grande: se hace en **cuatro partes** y esta guía cubre la **parte 1** (motor y pelea única) y la **parte 2a** (habilidades en combate, entrega 1; ver su sección más abajo). La spec y el plan están en
> `docs/superpowers/specs/2026-11-19-simulador-combate-design.md` y
> `docs/superpowers/plans/2026-11-19-simulador-combate-1-motor.md` (**la spec es la autoridad** con todas las reglas); la parte 2a tiene la suya en `docs/superpowers/specs/2026-12-05-simulador-combate-2-habilidades-design.md`.
>
> Solo el **GM** ve el simulador, y solo en mundos que activaron un sistema de combate. Un jugador recibe «Página no
> encontrada» y no ve la entrada del menú.

## Qué hay

| Qué                                                                                                                                    | Dónde                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Motor puro** (sin React ni Supabase): tipos, azar con semilla, dados, eventos, probabilidades exactas, interfaz de «sistema»         | `src/engines/combat/` (`types.ts`, `rng.ts`, `dice.ts`, `events.ts`, `odds.ts`, `system.ts`)                                                                                                                                |
| **Reglas de Rolleandou** — ataque, las 4 defensas, Reacción, crítico, interponerse, huir, rendirse, rondas e inteligencia por puntajes | `src/engines/combat/rolleandou/` (`attack.ts`, `defenses.ts`, `fight.ts`, `ai.ts`)                                                                                                                                          |
| **Registro en español** y resumen final, hechos a partir de los eventos del motor                                                      | `src/lib/combat/log-text.ts`                                                                                                                                                                                                |
| **Ficha → combatiente** y el mapa de qué campo es cada stat                                                                            | `src/lib/combat/from-sheet.ts`, `stat-map.ts`                                                                                                                                                                               |
| **Ajustes → Combate** (sistema del mundo y mapa de stats)                                                                              | `src/components/settings/combat-settings.tsx`, `src/app/w/[worldSlug]/ajustes/page.tsx`                                                                                                                                     |
| **Base**: columnas `worlds.combat_system` y `worlds.combat_stat_map` y la función `set_world_combat_settings`                          | `supabase/migrations/20261125120000_combat_settings.sql`                                                                                                                                                                    |
| **Consultas y acciones** del servidor                                                                                                  | `src/server/queries/combat.ts` (`getWorldCombatSettings`, `getCombatRoster`), `src/server/actions/combat.ts` (`setCombatSettings`, `loadCombatant`)                                                                         |
| **Pantalla** `/w/<mundo>/simulador`                                                                                                    | `src/app/w/[worldSlug]/simulador/page.tsx`, `src/components/combat/` (`simulator.tsx`, `setup-view.tsx`, `quick-enemy-form.tsx`, `combatant-editor.tsx`, `run-view.tsx`, `log-view.tsx`, `setup-state.ts`, `run-state.ts`) |
| **Entrada del menú** (solo GM, y solo con un sistema elegido)                                                                          | `src/components/shell/sidebar.tsx`, `app-shell.tsx`, `src/app/w/[worldSlug]/layout.tsx`                                                                                                                                     |
| **Textos**                                                                                                                             | `src/i18n/es.ts` (sección `combat` y `nav.simulator`)                                                                                                                                                                       |

Cómo funciona por dentro, en pocas palabras:

- El **motor** recibe combatientes ya armados y una semilla, y devuelve una lista de **eventos** (no texto). El texto del
  registro sale de esos eventos. La misma semilla da la misma pelea.
- **Corre en el navegador**, no en la base: no usa `roll_dice`, así que **no escribe nada** (ni fichas, ni recursos, ni el
  Registro de tiradas) y es instantáneo.
- Un **combatiente** es una foto: al agregar una ficha se leen sus valores (con los efectos ya aplicados) y desde ahí todo
  pasa en la copia. Editarlo en el simulador («Editar a …») cambia solo la copia.
- La **inteligencia** puntúa cada opción con las probabilidades reales (conoce los dados de todos) y cada decisión se puede
  leer en el registro («<nombre> piensa: …»).

## Decisiones

- **El simulador no escribe en la base, nunca.** Sirve para probar «qué pasaría si», no para jugar. _Si estaba mal:_ si algún
  día una pelea tiene que «contar», hay que agregar una acción explícita que escriba, no cambiar esto.
- **Solo Rolleandou, pero preparado para más.** Las reglas son un «sistema» detrás de una interfaz (`system.ts`); sumar D&D
  Simplificado después no toca la pantalla. _Si estaba mal:_ la interfaz se ajusta cuando llegue el segundo sistema.
- **Qué campo es cada stat lo elige el GM** en Ajustes → Combate (viene relleno con las claves del molde Rolleandou:
  `velocidad`, `precision`, `fuerza`, `dano`, `dano_distancia`, `dano_magico`, `vida`, `mana`). Si la ficha no tiene un
  campo, esa stat queda vacía y se completa a mano al armar la pelea. _Si estaba mal:_ el mapa se cambia en Ajustes, sin
  migración.
- **Cada corrida usa una semilla nueva.** La semilla se muestra («Semilla N») pero todavía no hay botón para repetirla.
  _Si estaba mal:_ es agregar un campo.
- **Solo el GM, también con «Ver como…».** Como las mazmorras, el simulador no existe para un jugador, así que el GM que
  simula ser uno recibe «Página no encontrada».
- **Límites:** 6 bandos, 24 combatientes, 200 rondas por pelea (al llegar termina por «tope de rondas»), 20 vueltas de
  forcejeo en Desviar y 3 niveles de reacciones encadenadas.
- **Reglas que completó quien lo construyó** (sección «Reglas que completé yo» de la spec, a revisar si alguna no coincide
  con la mesa): una acción por turno, la iniciativa empatada se vuelve a tirar, «supera» la Reacción es estrictamente mayor,
  «Lejos o preparado» es una casilla fija, cómo se interpone, quién persigue al que huye, que rendirse siempre se acepta y
  que el fin de la pelea se comprueba después de cada acción. Además, el ataque mágico usa V como velocidad (llamada mía, spec
  «Ataque básico») y el forcejeo de Desviar con doble empate (tope de 20 vueltas, spec «Desviar») es otra decisión mía.

## Reglas (resumen)

El detalle completo, con ejemplos numéricos, está en la spec (secciones «Cómo se resuelve un ataque», «Interponerse,
concentración, huir y rendirse» y «Reglas que completé yo»). Lo esencial:

- **Orden:** todos tiran V al empezar y ese orden queda fijo. Una acción por turno: atacar, huir o rendirse.
- **Ataque básico:** cuerpo a cuerpo (V y DMG), desarmado (V y F), a distancia (Precisión y DMG.D) o mágico (V y DMG.M). Hay
  un 1 % de crítico en todo ataque (daño ×2, antes de la defensa).
- **Reacción** = 2 × el máximo de la V del defensor. Si la velocidad del ataque la supera, pega sin defensa (salvo «Lejos o
  preparado», que aún puede Bloquear).
- **Defensas:** Esquivar (V contra V, con empate: ataque improvisado o bloqueo débil), Bloquear (daño contra daño: 85 % de la
  diferencia, 15 % si empatan), Desviar (V y daño a la vez, con parcial y forcejeo) y Contraatacar (va primero si V ≥ 1,7 × la
  del ataque).
- **Interponerse, huir y rendirse** como en la spec. Redondeo al más cercano (0,5 sube), una sola vez, al final de cada daño.
- **Fin:** queda un solo bando en pie (los demás caídos, huidos o rendidos), caen todos, o tope de rondas.

## Qué probar

Esta sección es para probar a mano en la **web publicada de Vercel** (no hace falta instalar nada). Entrá con tu cuenta de
GM. Para el último paso hace falta una cuenta de jugador de tu mundo (o pedile a un jugador que lo pruebe): «Ver como…» no
sirve porque el GM también recibe «Página no encontrada».

**Antes de empezar:** las fichas que vas a usar tienen que tener los campos del mapa de stats (con esa **clave**). Sirve el
molde Rolleandou, que ya los trae: `velocidad`, `precision`, `fuerza`, `dano`, `dano_distancia`, `dano_magico`, `vida` y
`mana`. Si a una ficha le falta alguno no pasa nada grave: ese dado aparece vacío y lo completás a mano en el paso 5.

1. **Activar Rolleandou.** Entrá al mundo → **Ajustes** → sección **Combate** → en «Sistema de combate» elegí
   **Rolleandou** → «Guardar».
   _Debería:_ aparecer «Guardado» y, en el menú lateral, la entrada nueva **Simulador**. Con «Ninguno» la entrada
   desaparece.
2. **Revisar el mapa de stats.** En esa misma sección hay 8 campos (Velocidad, Precisión, Fuerza, Daño, Daño a distancia,
   Daño mágico, Vida y Maná) con las claves de las fichas. Si tus fichas usan otras claves, cambialas y guardá.
   _Debería:_ aceptar solo minúsculas sin tildes, números y guion bajo (hasta 40 caracteres); otra cosa da un aviso.
3. **Abrir el simulador.** Menú → **Simulador**.
   _Debería:_ verse «Simulador de combate», «Sistema: Rolleandou», el contador «0 / 24» y dos bandos vacíos («Sin
   combatientes todavía.»). «Pelea única» y «Paso a paso» están apagados y un aviso explica por qué (hacen falta al menos
   dos bandos con gente).
4. **Agregar fichas.** En el bando 1 abrí «Elegí una ficha…» (las fichas vienen agrupadas por partida; los modelos del
   Catálogo salen en «Modelos») y elegí un personaje. Dejá «Cantidad» en 1 y tocá **Agregar**.
   _Debería:_ aparecer el personaje con su «HP …/…» y su «Maná …/…». Si le falta un dado, abajo dice, por ejemplo, «V: sin
   valor». Con «Cantidad» 3 de un modelo salen tres copias con nombres distintos.
5. **Completar lo que falta («¿Y si…?»).** Tocá el lápiz **Editar a <nombre>**. En «Dados» escribí los que falten (por
   ejemplo V `1d20` y DMG `1d8`); si una fórmula está mal, se marca en rojo. Después tildá **Cuerpo a cuerpo** en «Ataques
   básicos» (se habilita cuando están los dos dados). Podés cambiar también HP, maná, personalidad, «Lejos o preparado» y
   «Puede rendirse». Cerrá con **Cerrar**.
   _Debería:_ verse el aviso «Los cambios son solo para esta simulación; la ficha no cambia.» Un nombre repetido da un
   aviso.
6. **Enemigo rápido.** En el bando 2, abajo, completá «Enemigo rápido»: Nombre «Bandido», HP `20` y, si querés que ataque,
   V `1d20` y DMG `1d6`, y tocá **Agregar enemigo**.
   _Debería:_ aparecer el Bandido en el bando 2. Un nombre vacío o un HP inválido muestra el error y no agrega nada.
7. **Pelea única.** Tocá **Pelea única**.
   _Debería:_ pasar a «Resultado» con «Semilla N», una línea «Gana Bando N en la ronda M.» (o «Cayeron todos…» / «Tope de
   rondas…»), el estado final de cada uno y el **Registro** agrupado en «Inicio», «Ronda 1», «Ronda 2»… Cada ataque cuenta
   las tiradas, la defensa elegida, el daño y el HP antes y después, y cada turno tiene una línea «… piensa: …» con los
   puntajes. Probá los filtros «Ronda» y «Combatiente». **Volver a armar** te lleva de vuelta al armado y una nueva
   corrida suele dar otro resultado (semilla nueva).
8. **Paso a paso.** Tocá **Paso a paso**. Cada **Siguiente** resuelve una acción (un turno con todas sus reacciones) y
   aparecen líneas nuevas; el cuadro «Estado al momento» muestra el HP de cada uno. **Hasta el final** termina la pelea y
   muestra «Gana …». Al terminar, «Siguiente» y «Hasta el final» se apagan.
9. **Las fichas no cambian.** Abrí la ficha del personaje que usaste: la **Vida** y el **Maná** son los de antes. Abrí el
   **Registro de tiradas** (botón de la barra superior): no hay tiradas nuevas del simulador.
10. **Un jugador no lo ve.** Entrá con una cuenta de jugador de tu mundo (o pedile a un jugador que lo pruebe): en el menú no está «Simulador» y la dirección
    `/w/<tu-mundo>/simulador` dice «Página no encontrada».

Si algo no se parece a lo que dice acá, anotá qué hiciste y qué viste: es un fallo o una regla para revisar.

## Parte 2a — habilidades en combate (entrega 1)

La parte 2 se entrega en dos veces. Esta es la **entrega 1**: el simulador ahora usa **habilidades**. La spec está en
`docs/superpowers/specs/2026-12-05-simulador-combate-2-habilidades-design.md` (completa la de la parte 1; las reglas de la
parte 1 siguen igual, y eso confirma Z-32).

**Qué hay de nuevo:**

- **Formulario «En combate»** en el panel de cada habilidad (ficha, mini-ficha y Catálogo): tipo de acción (ataque o mejora),
  a quién apunta, modificadores con duración, efectos con probabilidad y concentración. Sin escribir código: todo con
  casillas y campos.
- **Botón «Agregar habilidades de ejemplo»** en Catálogo → Habilidades (solo el GM, y solo con Rolleandou activo). Crea dos
  habilidades ya armadas: **Batido de velocidad** y **Disparo certero**. Si ya existen, no las duplica: el aviso dice «Ya
  estaban todas las de ejemplo.»
- **Batido de velocidad:** a vos o a un aliado, sube la V un 25 % durante 2 turnos. Cuesta 15 de maná.
- **Disparo certero:** un disparo a distancia con un 50 % más de daño y más posibilidad de crítico. Pide **concentración**. Si
  el golpe entra, hay un 50 % de que hiera una parte del cuerpo (pierna: menos V; brazo: menos DMG; torso: **sangrado**) y, si
  hubo herida, un 10 % de que empeore. La parte la elige quien dispara.
- **Concentración y sus riesgos:** concentrarse es gratis, pero deja un **ataque libre** al enemigo que elija su bando (con un
  20 % más de daño). Mientras estás concentrado, cada ataque que recibís puede hacerte perder la concentración (80 % si te
  pega, 40 % si no). Si la perdés, la habilidad no sale.
- **Efectos en el registro:** cada efecto que se aplica o termina aparece como línea («recibe …», «se le acaba …»), y el
  «piensa» de cada turno suma los puntajes de las habilidades.
- **Sangrado:** daño fijo al empezar el turno de quien sangra; si lo deja fuera, no actúa y la pelea puede terminar ahí.
- **«Sumar del catálogo»** en el editor «¿Y si…?» del simulador: se agregan habilidades a la copia del combatiente, con su
  casilla de usar, su costo de maná y sus usos (vacío = ilimitados).

**Qué probar** (en la web publicada, con tu cuenta de GM, con Rolleandou ya activado como en la sección anterior):

1. **Los ejemplos.** Menú → **Catálogo** → pestaña **Habilidades** → **Agregar habilidades de ejemplo**.
   _Debería:_ decir «Se agregaron 2.» (o «Ya estaban todas las de ejemplo.» si ya los habías creado) y aparecer **Batido de
   velocidad** y **Disparo certero** en la lista. Tocá una y mirá la sección **En combate**: el formulario ya viene lleno.
2. **Un jugador no ve el botón.** Con una cuenta de jugador, Catálogo → Habilidades: no existe «Agregar habilidades de
   ejemplo».
3. **Armar a un combatiente con habilidades.** En el simulador, agregá un personaje y tocá **Editar a …**. Cargale V `1d20`,
   DMG `1d8`, Precisión `1d20` y DMG a distancia `1d10`; **Maná máximo** y **Maná actual** `30`; tildá **A distancia**.
   En «Habilidades» elegí **Sumar del catálogo** → Batido de velocidad → **Sumar**, y lo mismo con Disparo certero.
   _Debería:_ verse cada habilidad con su casilla, su maná (15 y 0) y sus usos. Probá vaciar el campo de maná con la tecla
   de borrar: se puede, y al salir del campo vuelve al valor guardado. Sacá la tilde de una habilidad para apagarla.
4. **Un enemigo que no ataca.** En el otro bando, **Enemigo rápido** «Bandido» con HP `60` y sin dados. Editalo y poné
   **Berserker**.
5. **Pelea única.** Tocá **Pelea única** y leé el registro.
   _Debería:_ aparecer «Lyra se concentra para «Disparo certero» (… % de lograrlo)». Como el Bandido no puede pegarle, no hay
   riesgo y Lyra lo hace siempre. Después verás el disparo, las tiradas, el daño y, si entró, la herida elegida.
6. **Contra alguien que sí pega.** Repetí con un Bandido con V `1d20` y DMG `1d6`. Ahora Lyra usa menos las habilidades: la
   inteligencia pesa el riesgo («le pegaría ~…»). Si usa Batido de velocidad, buscá las líneas del efecto y cuándo se acaba.
7. **Sangrado.** Si en una pelea el Disparo certero hiere el torso, aparece el sangrado: mirá que el daño se cobre al
   empezar el turno del herido.
8. **Las fichas no cambian.** Abrí la ficha de Lyra: **Vida** y **Maná** son los de antes, y el **Registro de tiradas** no
   tiene nada nuevo del simulador.
9. **Una habilidad propia.** En una ficha, abrí una habilidad → **En combate** → elegí «Mejora», apuntá a un aliado, agregá un
   modificador (por ejemplo V, +3, 2 turnos) y guardá. Después sumala en el simulador desde el Catálogo (primero **Guardar
   en el catálogo**).

**Qué hace la inteligencia:** puntúa cada habilidad como si fuera un ataque más (con las mismas probabilidades) y la elige si
puntúa mejor. Cuando una habilidad pide concentración, compara lo que gana con el riesgo del ataque libre y de perder la
concentración. **El Disparo certero casi no se elige contra enemigos fuertes**: al pegarte el ataque libre, perdés la
concentración el 80 % de las veces, y eso es así **por las reglas**, no es un fallo. Lo normal es que lo use contra
enemigos que no pueden pegarle, o cuando está lejos de caer.

**Qué NO está todavía** (es la **entrega 2**): **Lazo curativo** (curación sostenida que se paga cada turno) y **Maná del
invocado** (cada punto de maná vale 5). Tampoco hay habilidades que apunten a varios a la vez. Los ejemplos de esta entrega
son solo dos.

## Pruebas

- **Vitest** (`pnpm test`): motor (dados, azar con semilla, probabilidades exactas, cada defensa con tiradas fijas, empates,
  Reacción, crítico, iniciativa, fin de pelea y tope de rondas, inteligencia), registro en español, conversión de ficha a
  combatiente, mapa de stats, acciones y consultas del servidor (con mocks: jugador, sin mundo, «Ver como…», sin sistema) y
  las vistas puras de la pantalla. Los motores exigen cobertura ≥ 95 %.
- **pgTAP** (`pnpm db:test`): `combat_settings.test.sql` — el GM cambia el sistema y el mapa; un jugador y alguien de
  afuera reciben `42501`; sistema o mapa inválidos dan `22023`.
- **e2e** (`pnpm e2e e2e/combat.spec.ts`): el GM activa Rolleandou y aparece «Simulador», arma a Lyra contra un «Bandido»,
  corre una pelea única (acepta cualquier ganador: el resultado es azaroso), comprueba que la vida de Lyra y el Registro de
  tiradas no cambian, recorre el paso a paso, y Ana recibe «Página no encontrada» y no ve la entrada del menú. Un segundo
  test (parte 2a) agrega los ejemplos, arma a Lyra con las dos habilidades contra un Bandido sin dados (no puede interrumpir,
  así que Lyra siempre se concentra para el Disparo certero y el registro lo dice), y comprueba que Vida, Maná y Registro de
  tiradas no cambian y que Ana no ve el botón de ejemplos.

## Lo que queda para las partes 2 a 4

- **Parte 2, habilidades en combate:** la entrega 1 (columna `combat jsonb`, sección «En combate», ejemplos, Batido de
  velocidad, Disparo certero, concentración y sangrado) está descrita arriba. **Falta la entrega 2:** Lazo curativo (curación
  sostenida que se paga cada turno) y Maná del invocado (valor por punto de un recurso).
- **Parte 3, análisis:** muchas peleas (hasta 5 000) en un Web Worker con resumen y estadísticas, **Comparar A contra B**,
  **Calculadora rápida** y **órdenes fijas** por combatiente.
- **Parte 4, guardar simulaciones:** la tabla `combat_simulations` (solo del GM), historial, volver a abrir y repetir.
- **Ideas para después:** D&D Simplificado como segundo sistema, usar las stats secundarias (Miedo, Suerte…), simular el
  encuentro de una sala de Mazmorras y copiar el registro a una página de la Wiki.
- **Sin botón todavía:** repetir una pelea con su semilla.
