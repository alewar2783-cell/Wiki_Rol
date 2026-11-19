# Guía SC — Simulador de combate (parte 1: motor y pelea única)

> Objetivo: que el GM arme una pelea entre fichas de la Wiki (y enemigos inventados al momento), la corra y lea **todo** lo
> que pasó en un registro en español, sin tocar ninguna ficha. Esta función se pidió el 2026-11-18/19, no estaba en el ROADMAP
> original, y es un proyecto grande: se hace en **cuatro partes** y esta guía es la **parte 1**. La spec y el plan están en
> `docs/superpowers/specs/2026-11-19-simulador-combate-design.md` y
> `docs/superpowers/plans/2026-11-19-simulador-combate-1-motor.md` (**la spec es la autoridad** con todas las reglas).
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

## Pruebas

- **Vitest** (`pnpm test`): motor (dados, azar con semilla, probabilidades exactas, cada defensa con tiradas fijas, empates,
  Reacción, crítico, iniciativa, fin de pelea y tope de rondas, inteligencia), registro en español, conversión de ficha a
  combatiente, mapa de stats, acciones y consultas del servidor (con mocks: jugador, sin mundo, «Ver como…», sin sistema) y
  las vistas puras de la pantalla. Los motores exigen cobertura ≥ 95 %.
- **pgTAP** (`pnpm db:test`): `combat_settings.test.sql` — el GM cambia el sistema y el mapa; un jugador y alguien de
  afuera reciben `42501`; sistema o mapa inválidos dan `22023`.
- **e2e** (`pnpm e2e e2e/combat.spec.ts`): el GM activa Rolleandou y aparece «Simulador», arma a Lyra contra un «Bandido»,
  corre una pelea única (acepta cualquier ganador: el resultado es azaroso), comprueba que la vida de Lyra y el Registro de
  tiradas no cambian, recorre el paso a paso, y Ana recibe «Página no encontrada» y no ve la entrada del menú.

## Lo que queda para las partes 2 a 4

- **Parte 2, habilidades en combate:** una columna `combat jsonb` en `sheet_abilities` y `world_abilities` y la sección «En
  combate» del panel (ficha, mini-ficha y catálogo): tipo de acción, a quién apunta, modificadores con duración, efectos con
  probabilidad y tablas de azar, daño o curación por turno, concentración e interrupción, y valor por punto de un recurso. El
  motor y la inteligencia las usan (hoy solo hay ataques básicos).
- **Parte 3, análisis:** muchas peleas (hasta 5 000) en un Web Worker con resumen y estadísticas, **Comparar A contra B**,
  **Calculadora rápida** y **órdenes fijas** por combatiente.
- **Parte 4, guardar simulaciones:** la tabla `combat_simulations` (solo del GM), historial, volver a abrir y repetir.
- **Ideas para después:** D&D Simplificado como segundo sistema, usar las stats secundarias (Miedo, Suerte…), simular el
  encuentro de una sala de Mazmorras y copiar el registro a una página de la Wiki.
- **Sin botón todavía:** repetir una pelea con su semilla.
