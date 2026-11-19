# Simulador de combates (Rolleandou)

Fecha: 2026-11-19. Estado: borrador para aprobación.

Una herramienta **solo del GM**, solo de texto, que hace pelear a fichas de la Wiki, simula los turnos con una inteligencia que
elige ataques, defensas y habilidades, y cuenta **todo** lo que pasa en un registro. Sirve para dos cosas:

1. **Comparar habilidades** en la práctica: repetir la misma pelea muchas veces y ver qué habilidad rinde más (% de victorias,
   daño, aciertos, costo).
2. **Resolver rápido un combate** que no vale la pena jugar en la mesa (por ejemplo, NPCs peleando lejos de los jugadores), con
   el registro completo turno por turno.

No lee ni resume combates ya jugados. **Nunca toca las fichas reales:** trabaja con copias y lo que pasa en la simulación no se
guarda en ninguna ficha.

## Objetivos

- Reglas de combate de **Rolleandou** completas (las de abajo), escritas en una pieza propia para poder sumar D&D u otro sistema
  más adelante.
- Una **inteligencia por puntajes** que calcula las probabilidades reales de cada opción y decide como un jugador que juega bien,
  explicando cada decisión en el registro.
- Datos de combate en las **habilidades** (sección nueva «En combate»), para que el simulador pueda usarlas.
- Pelea única con registro completo, **paso a paso**, **muchas peleas** con estadísticas, **Comparar A contra B**, **Calculadora
  rápida**, **personalidad**, **órdenes fijas** y **guardar simulaciones**.

## No objetivos (por ahora)

- **D&D u otros sistemas.** El código queda preparado, pero solo se escribe Rolleandou.
- **Stats secundarias de Rolleandou** (Voluntad, Suerte, Karma, Talento, Miedo, Inteligencia, Cansancio, Rango, manejos, Magia de
  invocación, Hechicería). El simulador las ignora.
- **Distancias y mapa.** No hay posiciones; «Empujado» se anota en el registro pero no mueve a nadie.
- **Que una pelea «cuente»**: nada se escribe en las fichas.
- **Jugadores:** no ven el simulador ni reciben nada de él.
- Semilla visible para repetir una pelea (se usa por dentro, para las pruebas, sin botón).
- Copiar el registro a una página de la Wiki.

## Anti-objetivos (fallaría aunque funcione)

- Que la inteligencia tome decisiones que **no se puedan explicar**: cada elección tiene que verse en el registro con sus números.
- Que simular **cambie una ficha real** o deje rastros en el registro de tiradas de la partida.
- Que 1 000 peleas **congelen la pantalla**.
- Que las reglas queden «aproximadas»: donde la regla es clara, el resultado tiene que ser exactamente el de la mesa.

## Decisiones tomadas con la persona usuaria (2026-11-18/19)

### Las stats de Rolleandou que usa el simulador

| Stat | Tipo | Para qué |
|---|---|---|
| HP | puntaje (recurso `vida`) | Aguante. Con 0 o menos, **fuera de combate**. |
| Velocidad (V) | dado | Iniciativa, si un ataque cuerpo a cuerpo o mágico pega, Esquivar, Desviar, llegar a interponerse, huir. |
| Reacción | puntaje | **2 × el máximo posible de V** (V = 1d20 → 40). No es un campo: se calcula. |
| Fuerza (F) | dado | Daño desarmado cuerpo a cuerpo. |
| DMG | dado | Daño con arma cuerpo a cuerpo. |
| DMG.D | dado | Daño a distancia. |
| Precisión | dado | La «velocidad» de un ataque a distancia. |
| DMG.M | dado | Daño mágico. |
| Maná | puntaje (recurso `mana`) | Se gasta en habilidades. |

### Ataque básico

Al armar la pelea se marca qué ataques básicos tiene cada combatiente (vienen marcados según qué dados tenga cargados) y la
inteligencia elige el mejor en cada turno:

| Tipo | Velocidad del ataque | Daño |
|---|---|---|
| Cuerpo a cuerpo con arma | V | DMG |
| Desarmado | V | F |
| A distancia | Precisión | DMG.D |
| Mágico | V *(llamada mía)* | DMG.M |

### Rondas y turnos

- Al empezar, todos tiran V. Ese orden queda fijo para todo el combate. Una ronda termina cuando actuaron todos.
- La pelea termina cuando **queda un solo bando en pie** (los demás fuera de combate, huidos o rendidos), con un **tope de rondas**
  para que nunca sea infinita.
- **Nada se recupera solo** ronda a ronda (ni HP ni maná), salvo que una habilidad, una pasiva o un objeto lo diga.
- Redondeo: **al más cercano** (el 0,5 sube).

### Cómo se resuelve un ataque

1. El atacante tira su velocidad de ataque y su daño, los dos al principio.
2. Se aplica el multiplicador de daño de la habilidad (Disparo certero: ×1,5).
3. **Crítico:** todo ataque tiene **1 %** base; las habilidades suman. Crítico = daño ×2, y se aplica **antes de la defensa**
   (el daño duplicado es el DE que se compara en Bloquear y Desviar). Vale para cualquier ataque, también los improvisados,
   contraataques y ataques extra.
4. **Reacción:** si la velocidad del ataque **supera la Reacción** del defensor, pega sin defensa. Excepción: si el defensor tiene
   marcada **«Lejos o preparado»** (casilla al armar la pelea), puede **Bloquear** (solo eso).
5. Si no, el defensor elige una de las **4 defensas**. El defensor tira lo suyo en ese momento (VJ/DJ = defensor, VE/DE =
   atacante; contra un ataque a distancia, la velocidad del atacante es su Precisión y su daño DMG.D; el defensor siempre usa su V
   y, para el daño, DMG si tiene arma y F si no).
6. El daño que entra se multiplica por 1,2 si el defensor está concentrado, **se redondea una sola vez** (al final) y nunca baja
   de 0.

**Esquivar** (V contra V):
- VJ > VE: el ataque falla.
- VJ < VE: recibe el 100 % y los efectos.
- **Empate:** se golpean los dos. El defensor elige entre:
  - **Ataque rápido improvisado:** recibe el ataque completo y, a la vez, hace un ataque básico normal, sin habilidades. Tira V:
    si **supera la V con la que empataron**, el atacante original puede elegir una defensa; si no, pega sin defensa. No le gasta
    su turno.
  - **Bloquear débilmente:** en lugar de recibir el ataque completo, hace un Bloquear normal (con sus efectos) usando la **mitad**
    de su tirada de daño.

**Bloquear** (daño contra daño; el defensor bloquea con DMG si tiene arma y con F si no):
- DJ > DE: no recibe daño, sí los efectos.
- DJ < DE: recibe **85 % × (DE − DJ)** y los efectos. Ejemplo: DE = 20, DJ = 10 → 8,5 → **9** (redondeo al más cercano).
- **Empate:** recibe el **15 % de DE** y los efectos.

**Desviar** (V y daño contra V y daño):
- Pierde en las dos: recibe el ataque y queda **desprotegido**: el mismo atacante le hace **otro ataque** con tiradas nuevas, del
  que solo puede **Bloquear o Contraatacar** (ni Esquivar ni volver a Desviar).
- Gana en las dos: evita el ataque y tiene un **contraataque gratis** (no le gasta el turno; el otro se defiende normal).
- Empata en una, o **gana una y pierde la otra**: recibe una **parte** del daño y los efectos, sin ataques extra. La parte es la
  diferencia en la stat que no empató (o que perdió), dividida por la tirada mayor de esa stat, **aplicada siempre al daño del
  atacante** (DE, ya con el crítico). Ejemplos: VJ = 20, VE = 30, DJ = DE = 10 → (30 − 20) / 30 = 33 % de 10 = **3**.
  VJ = VE = 20, DJ = 10, DE = 30 → (30 − 10) / 30 = 67 % de 30 = **20**. Tope: el daño entero. Si el que pierde esa stat es el
  atacante, el daño parcial lo recibe él, sobre el daño del defensor («lo mismo en el caso opuesto»). La stat con más diferencia
  da el nombre al efecto del registro (V → «Empujado»).
- **Empata en las dos:** loop de golpes mutuos. *(Llamada mía:)* en cada vuelta los dos se pegan con tiradas nuevas y daño
  completo; antes de cada vuelta cada uno decide con su inteligencia si sigue; tope de 20 vueltas.

**Contraatacar:**
- El ataque del enemigo llega primero y el defensor lo recibe con todos sus efectos; después el defensor ataca.
- Si la V del defensor en el contraataque es **al menos 70 % mayor** que la VE (V ≥ 1,7 × VE), ataca él primero; si con eso deja
  al enemigo fuera de combate, el ataque del enemigo no llega.
- El contraataque es **extra**: no le gasta su turno. El atacante original puede defenderse de él con las 4 defensas.

### Interponerse, concentración, huir y rendirse

- **Interponerse:** cuando atacan a un aliado, otro puede tirar V contra la velocidad del ataque. Si llega, recibe el ataque en
  su lugar y defiende con **Contraatacar, Bloquear o Desviar** (no puede Esquivar porque está cubriendo a otro).
- **Concentración** (requisito de algunas habilidades, como Disparo certero):
  - Se intenta **cuando se quiera**, sin gastar el turno. Sale con una probabilidad propia del personaje o de la habilidad
    (normalmente 55–60 %).
  - Al concentrarse, **un enemigo** (el que elija la inteligencia) tiene un **ataque gratis** para interrumpir.
  - Mientras está concentrado recibe **20 % más de daño**. Si lo atacan y el ataque le da, **80 %** de perder la concentración;
    si lo esquiva o falla, **40 %**.
- **Huir:** gana si es más veloz que su perseguidor (V contra V), o si nadie decide perseguirlo.
- **Rendirse:** solo si el combatiente tiene **«Puede rendirse»** (apagado de fábrica en animales y en la personalidad
  berserker; se cambia al armar la pelea).
- Huir y rendirse sacan de la pelea sin llegar a 0 HP.

### Reglas que completé yo (a revisar por la persona usuaria)

Huecos que encontró la revisión del documento; las reglas de la mesa no los cubren y los decidí así:

- **Una acción por turno:** atacar, usar una habilidad, huir o rendirse. Concentrarse es gratis. Interponerse, los ataques
  improvisados, los contraataques y las interrupciones son reacciones fuera del turno y no lo gastan.
- **Iniciativa empatada:** los empatados vuelven a tirar V entre ellos.
- **Reacción:** «supera» es estrictamente mayor. Se recalcula con el máximo **actual** de V: un efecto «al máximo del dado» o un
  debuff de V la cambia; uno «a la tirada» no. Vale para ataques cuerpo a cuerpo, desarmados y mágicos (velocidad V) y para los a
  distancia (Precisión). «Lejos o preparado» es una casilla fija por combatiente; el Bloquear que permite es uno normal.
- **Interponerse:** se decide antes de que el atacado elija defensa. Por cada ataque, como mucho uno se interpone (el que elija la
  inteligencia de su bando). Llegar es V estrictamente mayor que la velocidad del ataque. Una vez que llega, la Reacción no
  aplica (ya está delante).
- **Concentración:** la probabilidad está en el requisito de la habilidad (por defecto 55 %). Orden: tira para concentrarse; si
  sale, un enemigo tiene su ataque gratis (si no sale, no hay ataque). El chequeo de 80 % / 40 % corre en cada ataque recibido,
  incluido ese. Dura hasta que usa la habilidad que la pedía, la pierde o termina la pelea.
- **Huir:** gasta el turno. Persigue el enemigo más rápido que decida perseguir (lo decide la inteligencia del enemigo); no hay
  ataque gratis al que huye. **Rendirse** gasta el turno y siempre se acepta. La inteligencia nunca se rinde con «Puede rendirse»
  apagado.
- **Fin de la pelea:** se comprueba después de cada acción.
- **Efectos:** el mismo efecto de la misma habilidad se renueva (no se apila); sangrados de fuentes distintas se suman. Una
  sostenida (Lazo curativo) se paga al empezar el turno de quien la mantiene; si no alcanza el maná o queda fuera de combate, se
  corta. Quien llega a 0 HP no vuelve a la pelea, aunque lo curen.

### Habilidades en combate

Las habilidades de Rolleandou suman una sección **«En combate»** en su panel (en la ficha, en las mini-fichas y en el catálogo).
Se carga **con un formulario y fórmulas** (las de siempre, `@dano_distancia * 1.5`), no con un mini-lenguaje. Lo que tiene que
poder expresar, sacado de cuatro habilidades reales:

| Habilidad | Qué pide |
|---|---|
| **Batido de velocidad** | Mejora a uno mismo o a un aliado: V +25 % por 2 turnos, 15 de maná. |
| **Disparo certero** | Ataque a distancia: daño +50 %, crítico +15 %, requiere concentración, 50 % de debuff según la parte del cuerpo (pierna −4 V, brazo −4 DMG, torso 3 de sangrado por turno) y, si hay debuff, 10 % de **quebrado** (pierna −25 % V, brazo −25 % DMG, torso +6 de sangrado). |
| **Lazo curativo** | Sostenida: el aliado recupera 15 % de su HP máximo cada turno mientras esté conectado y se pague el costo (15 de maná por turno). |
| **Maná del invocado** | Pasiva: cada punto de maná vale 5 (una barra de 10 rinde 50; un costo de 15 gasta 3 puntos). |

De ahí salen las piezas del formulario:

- **Tipo de acción:** ataque, mejora, curación, pasiva.
- **A quién apunta:** uno mismo, un aliado, un enemigo, varios.
- **Ataque:** tipo (cuerpo a cuerpo, desarmado, distancia, mágico), multiplicador de daño, crítico extra.
- **Modificadores de stat** con duración en turnos. Un % sobre un dado dice si va **a la tirada**, **al máximo del dado** o **a los
  dos** (Batido: a la tirada).
- **Efectos con probabilidad y tablas de azar**, encadenables (50 % → pierna/brazo/torso → 10 % quebrado).
- **Daño o curación por turno** (sangrado, Lazo curativo), fijos o en % del HP máximo.
- **Costo por turno** para las sostenidas.
- **Requisitos** (concentración).
- **Valor por punto** de un recurso (Maná del invocado).
- Quitar debuffs (curar).

Un «turno» de duración es una ronda del que recibe el efecto y se descuenta al empezar su turno. Los debuffs como los de Disparo
certero duran **hasta que los curen**, aunque termine el combate; el resumen final dice con qué terminó cada uno.

### La inteligencia

- **Por puntajes:** en cada decisión calcula las probabilidades reales (conoce los dados de todos) y puntúa cada opción por la
  chance de dejar a un enemigo fuera de combate, la vida que salva de un aliado, el riesgo para sí mismo y el costo. Pesa más los
  riesgos grandes cuanto menos HP tiene. Ejemplo validado con la persona usuaria: contra un Ogro fuerte y lento, Lyra rápida elige
  **Esquivar** (nunca Bloquear ni Contraatacar); en su turno, si el Ogro tiene poca vida lo ataca para terminar, si no, asegura
  primero a su compañero; interponerse solo si es «ligeramente óptimo», sabiendo que con poca HP es muy arriesgado.
- **Conoce todas las stats de todos** (no estima): para analizar habilidades, cada uno juega lo mejor posible.
- **Personalidad** por combatiente: cauta, equilibrada, temeraria, berserker. Cambia cuánto le teme al riesgo y si se rinde.
- **Órdenes fijas** por combatiente, por encima de los puntajes: «siempre al más débil», «nunca usar X», «usar X apenas pueda»,
  «objetivo preferido».
- Cada decisión sale en el registro con los puntajes de las opciones:

```
Turno 3 · Lyra piensa (HP 30 %, Maná 20):
  Atacar al Ogro (arco)   puntaje 4,2   Ogro 70 % HP, no cae este turno
  Lazo curativo al Lobo   puntaje 7,8   Lobo 8 % HP, salva ~2 golpes
  Concentrarse            puntaje 3,1   interrupción probable del Ogro
→ usa Lazo curativo en el Lobo gris (−15 Maná, queda 5)
```

### Quiénes pelean

- **Varios bandos** (cada bando pelea contra todos los demás).
- Combatientes de cuatro orígenes: **fichas de personajes** de una partida (con sus efectos y objetos equipados tal como están),
  **mini-fichas** existentes, **modelos** del Catálogo → Mini-fichas usados como enemigos («agregar 3 Ogros» = tres copias) y
  **enemigos rápidos** creados ahí mismo (nombre, HP, maná y dados), sin guardarse en el catálogo.
- **«¿Y si…?»:** sobre la copia se puede cambiar cualquier dado o número y prender o apagar habilidades y objetos. La ficha real no
  cambia.

### Funciones

- **Pelea única** con el registro completo.
- **Paso a paso:** avanzar acción por acción viendo qué piensa cada uno antes de actuar.
- **Muchas peleas:** la misma pelea N veces, con estadísticas.
- **Comparar A contra B:** dos versiones de la misma pelea (por ejemplo, Lyra con Disparo certero contra Lyra con Batido), N veces
  cada una, lado a lado.
- **Calculadora rápida:** sin pelea completa. «¿Qué chance tiene V 1d20 de ganarle a V 1d30?», «¿cuánto daño promedio hace
  Disparo certero contra este Ogro con cada defensa?».
- **Guardar simulaciones:** historial para volver a leer o comparar días después.

El registro anota **todo**: cada tirada con su desglose, quién ataca a quién y con qué, la defensa elegida y por qué, si acierta o
falla, críticos, daño y HP antes y después, costos y lo que queda, efectos que empiezan y terminan, concentraciones,
interrupciones, interposiciones, huidas, rendiciones y caídas, todo bajo su ronda y su turno.

## Formas de construirlo (consideradas)

**Cómo piensa la inteligencia** (elegida: A).
- **A. Puntajes con probabilidades.** Calcula chances reales y puntúa cada opción según la personalidad. Rápida (aguanta 1 000
  peleas), explicable en el registro; las órdenes fijas mandan por encima.
- B. Mirar hacia adelante (simular unos turnos por cada opción). Más lista en casos raros, pero mucho más lenta y difícil de
  explicar en el registro.
- C. Reglas escritas por el GM («si pasa X → hacer Y»). Predecible, pero no piensa y hay que escribirla por personaje. Queda
  absorbida en parte por las órdenes fijas.

**Cómo se cargan los datos de combate de una habilidad** (elegida: A).
- **A. Formulario con fórmulas y tablas de azar.** Difícil equivocarse, valida al guardar, reusa el motor de fórmulas.
- B. Mini-lenguaje por habilidad. Todo es posible, pero fácil de romper y difícil de leer.

**Para qué sistemas** (elegido: Rolleandou primero, preparado para sumar otros). Descartados: Rolleandou y D&D juntos (más largo
antes de tener algo andando) y reglas escritas por el GM para cualquier mundo (mucho más grande, y Desviar es muy difícil de
expresar solo con fórmulas).

## Decisiones técnicas (mías, a revisar)

- **Motor puro en `src/engines/combat/`**, como los de fórmulas y dados: sin React ni Supabase, recibe los combatientes ya
  armados y un `Rng`, y devuelve **eventos** (no texto). El texto en español del registro y todas las estadísticas salen de esos
  eventos. Reusa `rollFormula`/`Rng` de `src/engines/dice/` y `evaluate` de `src/engines/formula/`.
- **Las reglas de Rolleandou son un «sistema» del motor** (`src/engines/combat/rolleandou/`) detrás de una interfaz común, para
  sumar otro después sin tocar el resto.
- **Corre en el navegador, no en la base.** No hace falta el azar seguro de `roll_dice` (nada se guarda en el registro de tiradas
  ni se le muestra a un jugador), y así es instantáneo. Azar con semilla (para las pruebas). Las muchas peleas corren en un **Web
  Worker** para no congelar la pantalla, con barra de progreso y botón para cortar.
- **Combatiente de partida = foto de la ficha.** Al agregar una ficha se toman sus valores **con los efectos ya aplicados**
  (`resolveSheetEffects`), sus habilidades con sus datos de combate y sus objetos. Desde ahí todo pasa en la copia. Los efectos
  de combate (Batido, debuffs) los maneja el motor, no la receta de efectos de la ficha (que trata un efecto sobre un dado como
  bono plano).
- **Qué campo es cada stat:** en **Ajustes → Combate** el GM elige el sistema del mundo (Ninguno / Rolleandou) y qué campo de la
  ficha es V, Precisión, F, DMG, DMG.D, DMG.M, HP y Maná. Viene relleno con las claves del molde Rolleandou (`velocidad`,
  `precision`, `fuerza`, `dano`, `dano_distancia`, `dano_magico`, `vida`, `mana`). Un combatiente al que le falta una stat la
  muestra vacía y editable al armar la pelea. Con el sistema en «Ninguno» el simulador no aparece en el menú.
- **Datos de combate en una columna `combat jsonb`** en `sheet_abilities` y `world_abilities` (nula = la habilidad no hace nada en
  combate), validada con zod en la app y con un control de forma en SQL. Tomar del catálogo, Guardar en el catálogo, copiar una
  ficha e invocar un modelo la copian junto con el resto. Mismos permisos que el resto de la habilidad.
- **Probabilidades exactas cuando se puede:** distribuciones de los dados (convolución) para las comparaciones y la Calculadora;
  la inteligencia las usa para puntuar. Si una opción es demasiado compleja para calcularla exacta (cadenas largas de azar),
  estimación con pocas tiradas internas, marcada «≈» en el registro.
- **Simulaciones guardadas** en una tabla nueva `combat_simulations` (solo el GM del mundo, RLS como el resto de lo del GM):
  nombre, fecha, la configuración completa (los combatientes ya copiados, para poder repetirla aunque las fichas cambien), el
  resumen de estadísticas y el registro de la pelea única o de unas pocas peleas de ejemplo. Límites: 100 por mundo y un tope de
  tamaño por registro.
- **Límites:** hasta 6 bandos y 24 combatientes, hasta 5 000 peleas por tanda, tope de 200 rondas por pelea (al llegar, termina en
  «empate por tope» y se cuenta aparte).
- **Pantalla `/w/[worldSlug]/simulador`**, solo para el GM, en el menú del mundo. Partes: armar la pelea (bandos y combatientes,
  «¿y si…?», personalidad, órdenes, casillas), correr (una / paso a paso / N / A contra B), resultado (resumen + registro con
  filtros por ronda y combatiente), Calculadora en una pestaña aparte, y el historial.
- **Resumen de muchas peleas:** % de victorias por bando y empates por tope, duración promedio; por combatiente, daño hecho y
  recibido, HP final promedio, veces fuera de combate, huidas y rendiciones; por habilidad, usos, % de acierto, daño promedio, %
  de crítico, efectos aplicados y daño por punto de costo; por defensa, veces elegida y % de éxito. Se puede abrir el registro de
  cualquiera de las peleas mientras la tanda sigue en pantalla.

## Partes (tamaño: proyecto)

Es un proyecto grande; se hace **en partes**, cada una con su plan y su PR, como las fichas modulares:

1. **Motor y pelea única.** Reglas de Rolleandou sin habilidades (ataques básicos, 4 defensas con todos sus casos, Reacción,
   crítico base, interponerse, huir, rendirse), inteligencia por puntajes con personalidad, eventos y registro, Ajustes → Combate,
   pantalla para armar bandos con los cuatro orígenes y «¿y si…?», pelea única y paso a paso.
2. **Habilidades en combate.** Columna `combat`, sección «En combate» del panel (ficha, mini-ficha y catálogo), tablas de azar,
   modificadores con duración, por turno, sostenidas, concentración e interrupción, valor por punto; el motor y la inteligencia
   las usan.
3. **Análisis.** Muchas peleas en el Web Worker, resumen, Comparar A contra B, Calculadora rápida y órdenes fijas.
4. **Guardar simulaciones.** Tabla, historial, volver a abrir y repetir.

## Pruebas

- **Motor (unitarias, cobertura alta como los otros motores):** cada caso de cada defensa con tiradas fijas (incluidos todos los
  empates, el caso mixto de Desviar, el ejemplo 20/30/10/10 → 3, el 85 % de la diferencia, el 15 % del empate en Bloquear, el
  bloqueo débil a la mitad, el 70 % de Contraatacar, la Reacción y «Lejos o preparado»), redondeo al más cercano, crítico, orden de
  iniciativa, fin de pelea y tope de rondas.
- **Inteligencia:** el caso del Ogro y Lyra (elige Esquivar; ataca si el Ogro está bajo, si no asegura al Lobo) y que las órdenes
  fijas manden.
- **Habilidades:** las cuatro de ejemplo (Batido, Disparo certero con su cadena de azar, Lazo curativo, Maná del invocado).
- **Las fichas no cambian:** después de simular, las fichas, sus recursos y el registro de tiradas quedan iguales.
- **Seguridad:** un jugador no puede abrir la pantalla, ni leer `combat_simulations` (pgTAP), ni ve el menú.
- **e2e:** armar una pelea con una ficha del seed y un enemigo rápido, correrla y leer el registro; muchas peleas con resumen.

## Qué queda a criterio de quien lo construya

- La forma exacta de los eventos y del JSON de `combat`, mientras exprese todo lo de arriba.
- Los pesos de los puntajes y de cada personalidad (afinados con el caso del Ogro y Lyra y con pruebas).
- La disposición visual de la pantalla, siguiendo `docs/DESIGN.md`.
- Cuántas peleas de ejemplo se guardan y el tope de tamaño del registro.

## Ideas para después

- Sumar D&D Simplificado como segundo sistema.
- Usar las stats secundarias (Miedo para huir, Suerte para el crítico…).
- Simular el encuentro de una sala de Mazmorras con sus pines de enemigo.
- Copiar el registro a una página de la Wiki.
