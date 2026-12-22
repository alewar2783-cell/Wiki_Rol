# Propuesta: combate, dados, simulador y mapas (2026-12-21)
Estado: el dueño aprobó el mockup de las mejoras 1 y 2 ([plan](2026-12-21-combate-en-vivo.md)); el resto, sin empezar. Revisado sobre `main` af98ec7 (código) y usado en local (mazmorras, mapa, dados, armado del simulador).

## Medido
Motor contra 4 personajes (vida 50, dado 10): lobo 34 ms/pelea; 4 lobos 277; 4 orcos 362; dragón 456 (PC con otra sesión trabajando). «Comparar» corre A y B en el hilo de la pantalla: 1000 peleas de 4 contra 4 serían unos 10 minutos (estimado). La dificultad del mockup no coincide con el motor (corregido en el PR 123).

## Orden recomendado
1. Combate en vivo: turnos, vida, estados y efectos; «Pasó una ronda / Descansé» para todos; de los enemigos, los jugadores solo ven lo que el GM revele.
2. Tirada con consecuencia: elegir objetivo y aplicar daño o cura con un clic y deshacer; volver a tirar; mostrar una tirada secreta ya hecha.
3. Mazmorra a combate: pin de enemigo ligado a una criatura del Bestiario, «Empezar combate» y «Simular esta sala»; fichas de enemigos en el plano.
4. Simulador: respuesta directa «ganan N de cada 10», motor más rápido y fuera de la pantalla, enemigo del Bestiario en lugar de 9 campos, curación y ataques en área.
5. Mapas (requiere permiso expreso): niebla desde el celular, último trazo perdido al cerrar, ficha del grupo, error al borrar partidas.
Dependencias: 1 y 2 usan la ficha (coordinar con Tamara); 3 necesita el Bestiario y su «Poner en la partida».
