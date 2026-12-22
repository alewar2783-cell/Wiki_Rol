# Mazmorras 4: de la mazmorra al combate

Solo para el GM, y solo si el mundo usa el sistema de combate Rolleandou (Ajustes → Reglas).

## Cómo se usa
1. En la mazmorra, **Editar** → herramienta **Pin** → tipo **Enemigo**. En «Criatura del Bestiario» buscá una o escribila entera: `lobo gigante`. Guardá.
2. Tocá la sala → **Empezar combate**. Se abre «Armar la pelea» con esos enemigos ya puestos.
3. Peleá y terminá como siempre. Al cerrar el resumen, los enemigos vencidos quedan resueltos en la mazmorra, solo en esa partida.

**Simular esta sala** manda los mismos enemigos al Simulador. No guarda nada.

## Reglas
- **Sin criatura elegida**, se busca por la etiqueta: «3 lobos» o «Guardia del portón» funcionan. Lo que no está en el Bestiario entra con 10 de vida y la pantalla lo avisa.
- **Un pin que los jugadores no ven entra oculto.** «Mostrar a todos» lo cambia antes de empezar.
- **La etiqueta no se completa sola** con el nombre de la criatura: si el pin es visible, los jugadores la leen.
- **Un pin se resuelve** cuando entraron todos sus enemigos y ninguno sigue en pie (cayó, huyó o se rindió).
- Empezar la pelea no escribe nada en la mazmorra: hacerlo mandaría un aviso a los jugadores.

## Por dentro
- `dungeon_pins.beast` guarda la receta (qué piezas usa), no los números: corregir una pieza del Bestiario corrige a los enemigos ya puestos. `get_player_dungeon` no la devuelve.
- La pelea recuerda la sala en `origin` y cada enemigo su `pin`. Las dos cosas viven en `live_combats.state`, que lee solo el GM.
- Volver a generar el contenido de una sala o un piso borra sus pines, y con ellos la criatura elegida.
