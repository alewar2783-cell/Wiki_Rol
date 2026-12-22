# Mockup: Combate en vivo

## Estado al 2026-12-22 (leer primero)
Completo y funcionando. Es solo un mockup: en la app no hay nada hecho.

**Reglas del dueño ya aplicadas**
1. De un enemigo, el jugador ve solo nombre, dibujo y turno. El GM puede mostrar la vida (palabras o números) o los estados, y volver a taparlos.
2. Cada jugador ve en los enemigos solo los estados que puso su personaje.
3. Sangrado, veneno y quemadura se descuentan solos al cerrar la ronda, con aviso al GM y deshacer.
4. El jugador ataca desde su celular; el GM elige la defensa y acepta antes de que cambie la vida.

**Falta que el dueño conteste** (el mockup ya toma una opción)
- Cuando un enemigo cae: hoy desaparece de la lista del jugador sin decir por qué. Alternativa recomendada: «Fuera de combate».
- Vida de los compañeros: hoy en palabras.
- Al programarlo: los efectos bajan al cerrar la ronda (acá) o al empezar cada turno (Simulador). Hay que elegir uno solo.

**Probado de verdad**, con guiones automáticos en Chrome y en el motor: peleas completas de 4 contra 4 en PC y a 390 px, clics, teclado, arrastrar, deshacer, recargar, dos pestañas conectadas, 1024 px, y que nada del enemigo ni de un oculto llegue al celular. Los guiones no están en esta carpeta.
**No probado:** en un celular real, en otros navegadores, ni con gente en la mesa.

Se abre con doble clic en `index.html` (necesita internet para las fuentes y los íconos). Datos inventados, guardados solo en el navegador. Especificación: `docs/superpowers/plans/2026-12-21-combate-en-vivo.md` (rama del traspaso o main).

Arriba, fuera de la app: **GM**, **Jugador** o **Los dos**. `?ver=jug&pj=bruno` abre directo un celular; dos pestañas del mismo navegador se actualizan solas.

## Archivos
| Archivo | Qué tiene |
|---|---|
| `datos.js` | Personajes, mini-fichas y estados |
| `bestiario-datos.js`, `bestiario-motor.js` | Copia sin cambios del mockup del Bestiario: especies, grupos y lectura de «3 lobos gigantes» |
| `reglas.js` | Las cuatro defensas y la Reacción. Mismas cuentas que `src/engines/combat/rolleandou/defenses.ts` |
| `combate.js` | La pelea: orden, turnos, vida, efectos, ataque guiado y `paraJugador()` |
| `app.js`, `gm.js`, `jugador.js`, `inicio.js` | Estado y deshacer; pantalla del GM; pantalla del jugador; arranque |
| `sistema.css`, `combate.css` | Sistema de diseño sin cambios; lo propio de esta pantalla |

## Clics medidos (pelea completa de 4 contra 4, en PC y en celular)
| Acción | Meta | Medido |
|---|---|---|
| Empezar con el grupo y 4 enemigos sueltos | 5 | 5 (2 con un grupo guardado) |
| Aplicar un daño | 2 | 2, más escribir el número (a varios: uno más por cada uno) |
| Pasar el turno | 1 | 1 |
| Poner un estado | – | 3 |
| Ataque guiado sin vueltas extra | – | 4 en PC, 5 en celular |
| Resolver un ataque que mandó un jugador | – | 2 (defensa y aplicar) |
| Mostrar u ocultar la vida de un enemigo | – | 2 |
| El jugador ataca desde su celular | – | 4 toques |
| Terminar y descansar | – | 2 |

## Teclado del GM
`N` siguiente turno · `1` a `9` elegir por orden · número y `Enter` o `D` daño · `C` o `Mayús+Enter` curar · `A` atacar · `Z` o `Ctrl+Z` deshacer · `Esc` soltar o cerrar.

## Qué ve el jugador (decidido por el dueño el 2026-12-22)
«El jugador no tiene que saber cuanto saco el enemigo, cuanta vida tiene ni nada de el a menos que el master lo revele.»

| De un enemigo visible | Sin revelar | Si el GM lo muestra |
|---|---|---|
| Nombre, dibujo y turno | Sí | Sí |
| Vida | Nada | En palabras o en números |
| Estados | Solo los que puso su propio personaje | Todos, sin las rondas |
| Tiradas, defensa elegida, cuánto perdió | Nunca | Nunca |

- **Mostrar:** en los tres puntitos de cada enemigo. Volver a tapar también borra los avisos que hablaban de eso.
- **Quién causó un estado:** al ponerlo, la app propone al personaje que tiene el turno y el GM lo puede cambiar. Se guarda en `causas`, con lo que duraba para cada uno: si otro lo renueva, el primero no se entera.
- **Un enemigo que cae, huye o se rinde** sale de la lista sin decir por qué, salvo que se muestre su vida.
- **Resultado de su ataque:** «Tu golpe le entró» o «no le entró». Nada más, tampoco si se cruzó otro.
- **Resumen final:** nombres de los enemigos que vio; el estado final, solo si estaba mostrado.
- El motivo del empate al esquivar se dice «No te alcanza para esquivar», sin la tirada del enemigo.

## Secretos: cómo se cuidan
- La pantalla del jugador se dibuja **solo** con lo que devuelve `paraJugador()`. En la app real eso lo tiene que devolver la base, nunca el navegador.
- Si actúa un oculto, el celular sigue en el último turno visible, con la misma ronda. Si el oculto es el primero de la pelea, para ellos todavía no empezó.
- **Cierre de ronda con un oculto primero:** el sangrado se descuenta en la pantalla del GM, pero el celular lo muestra recién con el próximo turno visible. Si no, la baja de vida delataría que la ronda cerró.
- **Atacar mientras actúa un oculto:** el celular todavía dice «Te toca». Si manda un ataque responde igual que siempre, y al GM le queda en espera. No se rechaza, porque el rechazo delataría.
- Un oculto no figura como objetivo. Los objetivos llegan por posición, sin identificadores internos.
- **Números en los nombres:** un oculto no gasta número. Así no se ve «Esqueleto 1, Esqueleto 3»; al aparecer toma el siguiente.
- Con nombre cambiado también cambia el dibujo. Si un oculto ataca a un jugador, no le llega el pedido de defensa.
- **Lo que no se puede tapar:** si un oculto lastima a alguien, esa persona ve bajar su vida, sin decir quién fue. Y si la velocidad de un ataque deja menos defensas, el jugador ve menos opciones.

### Pruebas
- La misma pelea con y sin el oculto, 500 peleas y los cuatro celulares: idénticos en 58.320 comparaciones, con sangrado y ataques mandados.
- Cambiarle a un enemigo vida, maná, tiradas, defensa o estados ajenos no cambia ni una letra en ningún celular (500 peleas).
- Se rompió el código a propósito en cuatro lugares para confirmar que las pruebas lo detectan.

## Decisiones
- **Dados:** cada número es el máximo del dado (velocidad 18 = 1d18). Todas las tiradas se pueden pisar a mano, por si tiran dados de verdad.
- **Efectos:** bajan al cerrar la ronda, como dice el plan. El simulador los descuenta al empezar el turno de cada uno: hay que elegir uno solo.
- **Sangrado, veneno y quemadura:** se descuentan solos al cerrar la ronda. El GM ve el aviso y puede «Devolver esa vida» sin volver el turno atrás, o deshacer el turno entero.
- **Ataque desde el celular:** el jugador elige con qué, a quién y tira o escribe sus dados. No cambia nada hasta que el GM elige la defensa y acepta. Uno por turno; «Atacar otra vez» está por si el GM lo permite. El maná se cobra al aceptar.
- **Ataque guiado:** propone, el GM acepta o cambia el número. Sigue solo con contraataques, golpes gratis y empates; se puede cortar en cualquier paso.
- **Caído:** con 0 de vida sale del orden y queda abajo. Curarlo no lo devuelve; está «Vuelve a la pelea» en los tres puntitos.
- **Refuerzo:** entra en su lugar del orden. Si su turno ya pasó, actúa en la ronda siguiente.
- **Al terminar:** los efectos por rondas se van; los «hasta quitarlo» (Quebrado) quedan en la ficha, también después de «Descansé».
- **Deshacer:** guarda los últimos 40 cambios, también terminar la pelea. Incluye lo que hizo un jugador.
- **Palabras de vida:** ileso 100 %, herido más de 50 %, malherido más de 25 %, al borde el resto.

## Simulado
La sesión, las fichas y los avisos entre celulares. No hay base ni red. «Tus combinaciones» son las de ejemplo del Bestiario, no las que se hayan creado en su mockup.

## No está
Distancias, perseguir al que huye (el GM lo marca), tirar concentración y efectos automáticos de las habilidades (el GM pone el estado). En PC, la pantalla del jugador se ve con forma de celular.

## Dudas para el dueño
1. Cuando un enemigo cae, hoy desaparece de la lista del jugador sin aviso. ¿Está bien, o preferís que diga «fuera de combate»?
2. ¿Los jugadores ven la vida de sus compañeros en palabras, como ahora?
