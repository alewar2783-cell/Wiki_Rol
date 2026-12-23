# Enlaces lindos (T11): plan

**Estado:** pedido y aprobado por el dueño el 2026-12-23, con las tres recomendaciones del final. Tamara pidió adelantarlo a diciembre. **Programado en dos PR, a la espera de la revisión del dueño**: fichas (PR 1), con la migración `20261231150000`, que ya trae también las funciones de las páginas; y páginas (PR 2), sin migración.

**Qué se logra:** que la dirección de una ficha o de una página se pueda leer, sin códigos largos, y que en una partida no haya dos personajes de jugador con el mismo nombre.

| | Hoy | Propuesta |
|---|---|---|
| Ficha | `/w/eldoria/fichas/eb224a35-9f3a-4e2d-99b3-411b9b7512c9` | `/w/eldoria/fichas/los-lobos/lyra` |
| Página del mundo | `/w/eldoria/p/la-cueva-f5270756` | `/w/eldoria/p/la-cueva` |
| Página de una partida | `/w/eldoria/p/la-cueva-1b9c04de` | `/w/eldoria/p/los-lobos/la-cueva` |

## La regla

1. **El código nunca deja de funcionar.** Todas las direcciones de hoy siguen abriendo lo mismo. Los enlaces dentro de la wiki se guardan por id, así que no se tocan.
2. **La dirección linda se busca solo entre lo que esa persona puede ver**, con los permisos de la base.
3. **Si esa persona ve dos cosas con la misma dirección, queda el código** en las dos, como hoy.
4. Una dirección que no existe y una de algo oculto responden igual: «no encontrada».

## Personajes: un nombre por partida

- En una partida no puede haber dos personajes de jugador activos con el mismo nombre. En partidas distintas, sí.
- Se compara sin mayúsculas, tildes ni espacios de más.
- Lo controla la base, al unirse a la partida, al cambiar el nombre y al volver a activar a alguien. Necesita una migración.
- **Solo cuentan los personajes que los jugadores de esa partida ya pueden ver.** Si el nombre lo tiene un personaje oculto del GM, el jugador no recibe ningún error: se enteraría de que existe.
- Las mini-fichas y los modelos del catálogo quedan afuera: es normal tener dos «Lobo». Conservan el código.
- En la base real no hay ningún repetido hoy (revisado el 2026-12-23), así que la regla entra sin corregir datos.

## Páginas: por qué no conviene prohibir títulos repetidos

La idea original era que un título no se pudiera repetir en todo el mundo. Tiene dos problemas:

- **Delata secretos.** Si un jugador crea «La traición del rey» y la app contesta «ese nombre ya existe», acaba de enterarse de que el GM tiene esa página oculta. Rompe la regla principal de [PERMISSIONS](PERMISSIONS.md).
- **Los repetidos de hoy son a propósito.** En la base real hay 46 títulos repetidos, y en 43 cada página es de un ámbito distinto (el mundo, una campaña o una partida). Prohibirlos obligaría a renombrarlas.

Con la partida en la dirección, esos casos se distinguen solos. Para los que quedan alcanza con la regla 3. Se puede sumar un aviso al crear, «Ya tienes una página con este título», que mire solo lo que esa persona ve y no impida seguir.

## Qué hay que saber

- **Cambiar un nombre cambia la dirección linda.** Un enlace viejo pegado en un chat dejaría de abrir. Por eso «Copiar enlace» entrega la dirección con código, que no se rompe nunca, y la linda es la que muestra la barra.
- **Dos personas pueden ver direcciones distintas para la misma página:** el GM ve dos «La cueva» y le queda el código; el jugador ve una sola y le queda linda. Las dos abren bien, salvo que la linda del jugador, abierta por el GM, coincide con dos: ahí se muestra una lista corta para elegir, solo con lo que el GM ve.
- El nombre de una campaña o partida aparece en la dirección solo si esa persona puede verlo.

## Partes del trabajo

1. **Fichas** (PR 1, con migración): la regla del nombre por partida, una función que busca la ficha por partida y nombre con los permisos de quien pregunta, y una sola función que arme la dirección. Hoy `/fichas/${id}` está escrito a mano en unos 20 lugares.
2. **Páginas** (PR 2): lo mismo sobre `src/lib/page-path.ts`, que ya separa el título del código.
3. En los dos: `src/lib/panels/routes.ts` (hoy un panel acepta un solo tramo después de `p/` o `fichas/`, y `/importar` no puede confundirse con un personaje) y `CanonicalPagePath`, que cambia solo la barra sin volver a montar la pantalla.

Primero se prueba si es el código y después si es un nombre. Un título hecho solo de símbolos conserva el código.

**Terminado cuando** pgTAP muestra que un jugador recibe la misma respuesta por algo oculto y por algo que no existe, y que la regla del nombre no delata personajes ocultos; y un e2e abre una ficha y una página por su dirección linda, por la vieja, y en un panel al lado.

## Qué decidió el dueño (2026-12-23: las tres recomendaciones)

| Nº | Decisión | Recomendación |
|---|---|---|
| 1 | ¿La campaña también va en la dirección (`/eldoria/campaña/partida/nombre`)? | No: queda larga y la partida ya alcanza. Si dos partidas se llaman igual, queda el código |
| 2 | ¿Se permiten títulos repetidos en la wiki, con aviso? | Sí, por lo explicado arriba |
| 3 | ¿Cuándo? | En enero. No es un arreglo, y desde el 30 de diciembre solo se publican arreglos |
