# Guía F11c — Partidas en la línea de tiempo

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Tercera de las cuatro partes de la F11 (SPECS TL-10 a TL-14 y PG-08, decisiones W-02, T-04 y T-05).
> La spec y el plan están en `docs/superpowers/specs/2026-12-15-f11c-partidas-design.md` y
> `docs/superpowers/plans/2026-12-15-f11c-partidas.md`.

## Qué es (y qué no es)

Hasta ahora la línea de tiempo era una sola historia para todo el mundo. Ahora cada **campaña** puede decir cuándo empieza
y cada **partida** puede tener su propio «hoy»:

- **Historia común:** lo que pasó antes de que empiece tu campaña. Es del mundo, lo ven todas las partidas (siempre que
  se lo hayas mostrado, como en la parte b).
- **Eventos de partida:** lo que pasa después del inicio y es solo de **una** partida («Los Lobos mataron al rey»).
  Otra partida de la misma campaña no se entera.
- **Inicio de campaña (⚑):** una banderita en la línea.
- **«Hoy» de cada partida:** una marca que dice en qué momento de la historia va esa partida.
- **«En tu partida…»:** en cada página aparece una sección con los eventos de tu partida que la enlazan.

Lo que **todavía no** hay: misiones (parte d). Los eventos tampoco se mueven arrastrándolos.

## Cómo funciona (en tres ideas)

1. **Cada evento es común o de una partida.** Un jugador recibe lo común (según lo que le mostraste) más lo de **las
   partidas en las que juega**. Lo de las demás no le llega, ni escondido.
2. **El inicio y el «hoy» también son secretos.** Un jugador solo recibe el inicio de **su** campaña y el «hoy» de **sus**
   partidas. Con «Ver como…» pasa lo mismo que si fuera ese jugador.
3. **La pregunta «¿De qué partida es?» aparece sola.** Solo cuando el evento queda **después del inicio** de una campaña.
   Si no marcaste ningún inicio, todo funciona como antes.

## Cómo se usa (GM)

### Marcar el inicio y el «hoy»

En **«Línea de tiempo»**, arriba aparece el filtro **«Ver:»** y los botones **«Marcar inicio de campaña»** y
**«Mover el hoy»** (solo si el mundo tiene campañas y partidas).

- Elegí la campaña (o la partida), poné la fecha y tocá **«Guardar»**. **«Quitar la marca»** la borra.
- En la línea se ven como rayas verticales con su nombre; en la lista, como filas entre los eventos.

### Crear un evento de partida

**«Nuevo evento»** → título → fecha. Si la fecha queda después del inicio de alguna campaña, aparece **«¿De qué partida
es?»** y hasta que elijas no se puede guardar. Las opciones:

- **Historia común**.
- **Una partida** (agrupadas por campaña).
- **Varias partidas:** crea una **copia en cada una**; después cada copia se edita por separado.

### Copiar y convertir

Tocá un evento de partida → **«Copiar a otras partidas»** (marcás cuáles y tocás **«Copiar»**; se copia a todas o a
ninguna). **«Convertir en historia del mundo»** lo pasa a común; toca **solo ese** evento y te avisa cuántas copias quedan
en otras partidas.

### Filtrar

**«Ver:»** → «Todo», «Historia común», una campaña o una partida. Cada evento de partida lleva una etiqueta con el nombre
de su partida.

### En las páginas

Una página enlazada desde un evento de partida muestra **«En tu partida…»** (a vos, GM, una sección por partida:
**«En la partida Los Lobos…»**). Si la página no se ve, no aparece nada.

## Qué ven los jugadores

La historia común visible, los eventos de **sus** partidas (todas, si juega en dos), el inicio de **su** campaña y el
«hoy» de **sus** partidas, y «En tu partida…». No pueden cambiar nada. Lo que está en la papelera no le llega a nadie.

## Qué probar

> **Estado (2026-12-15):** las pruebas automáticas pasan en la compu (base de datos, unitarias, build y los recorridos de
> navegador de partidas, línea de tiempo, calendario y canario). Falta tu prueba a mano.

### En tu compu, con el mundo de prueba

Cuentas: **GM** (`gm@wiki.local`), **Ana** (`ana@wiki.local`, jugá «Lyra · Los Lobos») y **Bruno** (`bruno@wiki.local`).
Usá una ventana privada para cada jugador. Con `pnpm db:reset` (**borra la base local**) el mundo de prueba trae el inicio
de «La guerra del norte», el «hoy» de «Los Lobos» y tres eventos de partida: «Los Lobos cruzan el paso», «Lyra vuelve
sola» (Solo de Ana) y uno de **Arena** que se llama **«CANARIO-7e5b1a94-arena»**. Ese nombre raro es la marca que usa la
prueba automática para ver si se filtra: Ana **no** tiene que verlo nunca (no juega en Arena).

1. Como GM, abrí «Línea de tiempo»: tiene que verse la banderita de «La guerra del norte», los dos «hoy» y los eventos.
2. Filtrá por «Partida Arena» y después por «Historia común».
3. Como Ana: ve «Los Lobos cruzan el paso» y «Lyra vuelve sola», su banderita y «hoy · Los Lobos». **Nada** de Arena ni
   de «El desierto». Y no tiene los botones de marcar.
4. Como Ana, abrí «Puerto Niebla»: «En tu partida…» con «Los Lobos cruzan el paso» y sin el de Arena.
5. Como Bruno: ve el de Los Lobos y el de Arena, pero no «Lyra vuelve sola».
6. Como GM, «Ver como…» «Lyra · Los Lobos»: ves lo mismo que Ana, o sea los eventos de Los Lobos **y** de Solo de Ana, nunca los de Arena. («Ver como…» sigue a todo el jugador, no a una sola partida, como en el resto de la app.)
7. «Nuevo evento» con una fecha del año 1203: tiene que preguntar la partida. Elegí «Solo de Ana» y guardá. Con una fecha
   antes del inicio (por ejemplo 1100) no pregunta.
8. Creá otro evento eligiendo «Varias partidas» (dos): aparecen dos copias.
9. Abrí una copia → «Copiar a otras partidas» → una más. Después «Convertir en historia del mundo»: avisa cuántas copias
   quedan.
10. «Mover el hoy» de «Los Lobos» a otro año: Ana ve la raya moverse. Borrá lo que creaste.

### En el celular (375 px)

11. Como jugador: «Línea de tiempo» arranca en «Lista» y no se mueve para los costados, con las filas de la banderita y
    del «hoy».
12. Como GM: el filtro, los botones de marcar y la pregunta «¿De qué partida es?» se pueden usar con el dedo.

### En la web real, con tus datos

Primero tiene que estar mergeado el PR y aplicada la migración en la nube (con respaldo y `--dry-run` antes). Los datos de
prueba **no existen en la nube**: usá tu mundo y tus campañas. Con dos cuentas (la tuya de GM y una de jugador):

1. Marcá el inicio de una campaña y el «hoy» de dos partidas.
2. Creá un evento de una partida que enlace a una página y fijate que el jugador de **esa** partida lo ve (en la línea y
   en «En tu partida…») y el de otra partida, no.
3. Con un jugador que juegue en dos partidas, chequeá que ve las dos; con «Ver como…» una sola.
4. Probá copiar y convertir con eventos de verdad, y que un evento común viejo se siga viendo igual.

## Límites y cosas que pueden llamar la atención

- Una línea sigue teniendo hasta 2000 eventos, y **las copias cuentan**.
- Cambiar un evento de partida le saca el vínculo con sus copias; cada copia es independiente.
- Si una partida o campaña va a la papelera, sus eventos y marcas dejan de verse (también para vos); si la borrás para
  siempre, se borran sus eventos.
- Si dos marcas caen muy juntas con poco zoom, sus nombres se tapan: acercá.
- «En tu partida…» usa solo la página enlazada del evento (no las menciones dentro del texto) y junta todas las partidas del jugador, no solo la activa.
- Un evento sin calendario en «En tu partida…» no muestra fecha.
