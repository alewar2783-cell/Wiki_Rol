# Guía F5 — Fichas, fórmulas, dados y sesiones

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
| **F5.2** | **Bloques de ficha**: contador (− valor +), barra (actual/máx), casillas de estado y bloque de fórmula; **variables de página** (`@fuerza`) y 🔒 cuando una fórmula depende de algo oculto | ⏳ |
| **F5.3** | **Tiradas**: se tira en el **servidor** (azar seguro), botón de tirada en el texto (`[Ataque: 1d20 + @fuerza]`), bandeja de dados con botones rápidos, micro-panel (ventaja, +N, ×2, oculta), **registro de tiradas** en tiempo real y tiradas secretas del GM | ⏳ |
| **F5.4** | **Sesiones de juego** por partida: iniciar/terminar, "Sesión N", página de resumen y tiradas agrupadas por sesión | ⏳ |
| **F5.5** | **Fichas de los jugadores**: ficha de partida de cada personaje que su jugador puede usar (vida, contadores), cambios en tiempo real y cómoda en el móvil | ⏳ |
| **F5.6** | Sesiones automáticas, informe de sesión, panel de auditoría y comprobación del DoD | ⏳ |

## Decisiones

- **Los motores son lógica pura** (`src/engines/`): no saben de React ni de la base de datos. Reciben texto y devuelven un
  resultado; el azar se les pasa desde fuera. Así se prueban a fondo y el servidor los usa con un azar seguro
  (`crypto.randomInt`), para que nadie pueda falsificar una tirada desde su navegador (DICE-05).
- **Un solo lenguaje para fórmulas y dados.** Las dos cosas comparten números, `+ − × ÷ ^`, paréntesis, variables `@fuerza`
  y funciones; los dados solo añaden `NdX`. Así una fórmula de ficha y una tirada se escriben igual.
- **Errores como valores:** una fórmula mal escrita no rompe la página; devuelve un error con un mensaje claro en español
  que se muestra en el bloque (SHEET-05).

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
