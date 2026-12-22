# Combate en vivo (plan para el mockup)

Estado: el dueño pidió el mockup el 2026-12-21. Sin código ni migraciones. Junta las mejoras 1 y 2 de [la propuesta](2026-12-21-propuesta-combate.md): el combate, y que una tirada tenga consecuencia.

## Para qué
Que el GM lleve una pelea en la mesa sin papel: de quién es el turno, cuánta vida queda y qué efectos siguen. Los jugadores lo siguen desde el celular. Es de verdad (cambia la vida de las fichas), a diferencia del Simulador, que solo prueba.

**Falla si** es más lento que hacerlo de memoria. Metas: empezar una pelea con el grupo entero y 4 enemigos en 5 clics o menos; aplicar un daño en 2; pasar el turno en 1.

## Reglas de Rolleandou que toca
- Al empezar todos tiran Velocidad; ese orden queda fijo. Empate: se vuelve a tirar entre ellos. El GM lo puede cambiar arrastrando.
- Un ataque tira velocidad y daño juntos. El defensor elige Esquivar, Bloquear, Desviar o Contraatacar. Si la velocidad supera su Reacción (el doble del máximo de su Velocidad), no hay defensa.
- Con 0 de vida, fuera de combate. También se puede huir o rendirse.
- La ronda termina cuando actuaron todos: ahí bajan los efectos por rondas. Nada se recupera solo.
- Detalle completo: `docs/superpowers/specs/2026-11-19-simulador-combate-design.md`.

## Pantalla del GM
1. **Armar:** el grupo de la partida ya viene puesto. Se suman enemigos desde el Bestiario, las mini-fichas o a mano (nombre y vida alcanza), con cantidad. «Empezar» tira la iniciativa de todos.
2. **Pelea:** la lista en orden, con el turno actual destacado. En cada uno: vida (barra y número), estados, efectos con las rondas que faltan y ojito para ocultarlo a los jugadores.
3. **Turno actual:** sus ataques y habilidades a mano. Botón grande «Siguiente turno». Al cerrar la ronda avisa qué terminó.
4. **Daño y cura rápidos:** se toca a uno o varios, se escribe el número, «Daño» o «Curar». Siempre con «Deshacer».
5. **Ataque guiado (opcional):** atacante, objetivo y tirada; el defensor elige; la app hace la cuenta y propone el daño con el motivo en un renglón. El GM lo acepta o lo cambia. Nada se aplica solo.
6. **Entrar y salir en medio:** sumar un refuerzo, huir, rendirse, caer.
7. **Terminar:** resumen corto, «Descansé» para todo el grupo si se quiere, y queda en la sesión en curso.

## Pantalla del jugador (celular primero)
- De quién es el turno y quién sigue; aviso claro cuando le toca.
- Su vida y sus efectos con números, sus ataques y habilidades, y el aviso para elegir su defensa.
- De cada enemigo visible, solo nombre, dibujo y turno (ver «Decidido por el dueño»).
- Sus compañeros: decidir en el mockup si con número o en palabras; por defecto, en palabras.

**Secretos:** un combatiente oculto no aparece para los jugadores de ninguna manera: ni en la lista, ni en un contador, ni como hueco en el orden, ni en los avisos. Mientras actúa, ellos siguen viendo el turno anterior. Un nombre se puede mostrar cambiado («Figura encapuchada»).

## Fuera del mockup
Distancias y movimiento en el plano, D&D, combates entre varios GM y todo cambio en los mapas.

## Para después del OK
Necesita tablas nuevas, permisos y tiempo real, y escribe en la vida de las fichas: coordinar con Tamara. Usa el Bestiario ([plan del Bestiario](2026-12-21-bestiario-por-piezas.md)).

## Decidido por el dueño (2026-12-22)
Manda sobre lo de arriba.

1. **El jugador no sabe nada del enemigo** (vida, ni en palabras; lo que sacó; estados) salvo que el GM lo revele.
2. **Ve solo los estados que causó su propio personaje.** Hay que guardar quién causó cada uno.
3. **El sangrado se descuenta solo al cerrar la ronda.** Se tomó igual para veneno y quemadura.
4. **El jugador también ataca desde su celular.** El GM acepta antes de que cambie la vida.

En la app esto lo tiene que cumplir la base (RLS o RPC), no el navegador.

## Sin decidir
- ¿Los compañeros ven la vida exacta entre ellos? En el mockup, en palabras.
- Los efectos bajan al cerrar la ronda en el mockup y al empezar cada turno en el Simulador: al programarlo hay que elegir uno solo para los dos.
- Cuando un enemigo cae, ¿el jugador ve «Fuera de combate» o desaparece de su lista? En el mockup, desaparece.
