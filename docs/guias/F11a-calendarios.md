# Guía F11a — Calendarios

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Primera de las cuatro partes de la F11 (SPECS TL-01, TL-02, TL-09 y la propiedad «Fecha» de DB-02).
> La spec y el plan están en `docs/superpowers/specs/2026-12-09-f11a-calendarios-design.md` y
> `docs/superpowers/plans/2026-12-09-f11a-calendarios.md`.

## Qué es (y qué no es)

Tu mundo ahora puede tener **calendarios propios**: con tus meses, tus días de la semana, tus eras y tus lunas.

- Hay una pantalla **«Calendario»** que ven todos los que están en el mundo.
- Podés marcar una luna como **secreta**: a los jugadores directamente no les llega.
- Las fichas y las tablas pueden tener datos de tipo **«Fecha»** (por ejemplo, «Fundación: 12 de Brumal de 1203 E.H.»).

Lo que **todavía no** hay: eventos, línea de tiempo, «qué día es hoy» en cada partida ni misiones. Eso viene en las
partes siguientes. Tampoco hay años bisiestos, horas ni búsqueda por fecha.

## Cómo funciona (en dos ideas)

1. **Cada fecha se guarda como un número de día.** El calendario solo dice cómo se escribe ese número. Gracias a eso las
   fechas se pueden ordenar. La contra: si cambiás la **cantidad de meses** o los **días de un mes** de un calendario que
   ya usaste, las fechas guardadas se van a leer distinto (la app te avisa antes de guardar). Cambiar un nombre no mueve nada.
2. **Cada propiedad «Fecha» recuerda con qué calendario se creó.** Si después cambiás el calendario predeterminado, las
   fechas viejas siguen igual.

## Cómo se usa (GM)

### Crear o cambiar un calendario

**Ajustes** del mundo → **«Calendarios»** → **«Editar los calendarios»**.

- **«Nuevo calendario»** arranca con un ejemplo ya cargado (12 meses de 30 días, semana de 7, dos lunas y dos eras). Cambiá
  lo que quieras y tocá **«Guardar»**. Nada se guarda hasta ese botón.
- **Meses:** de 1 a 40, cada uno con su nombre y sus días.
- **Semana:** sin semana, o de 2 a 20 días. «Sigue de largo» continúa de un mes al otro; la otra opción hace que cada mes
  empiece en el primer día de la semana. Con más de 7 días (o sin semana), el mes se ve como una lista.
- **Eras:** cada una vuelve a contar desde el año 1. También podés poner una era «anterior», que cuenta hacia atrás.
- **Lunas:** hasta 6. Cada una tiene nombre, duración del ciclo en días, color y la casilla **«Secreta»**.
- **«Usar como predeterminado»:** es el que la pantalla abre primero y el que se propone al crear una fecha.
- **«Borrar»:** no te deja si alguna propiedad, columna o plantilla usa ese calendario.

### Poner una fecha en una página

En la ficha de la derecha de la página: **«Añadir propiedad»** → nombre → tipo **«Fecha»** → elegí el calendario →
**«Añadir»**. Después completá la era, el año y, si querés, el mes y el día. Podés dejar solo el año («1203 E.H.») o el
mes y el año («Brumal de 1203 E.H.»). Las listas se guardan al elegir; los números, al apretar Enter o al hacer clic afuera.
Si escribís un día que el mes no tiene, queda en el último.

Si en un mundo no hay ningún calendario, la opción «Fecha» sale apagada: primero creá uno.

### Fechas en tablas (colecciones)

- En la tabla, el **«+»** al final de la fila de títulos agrega una columna; elegí **«Fecha»**.
- Para completarla, clic en la celda, escribí y hacé clic afuera para cerrar el cuadrito.
- Clic en el título de la columna ordena por fecha (las vacías quedan al final).
- **«Filtrar por»** → tu columna → **«Antes de»** o **«Desde»**, un año y una era.

## Qué ven los jugadores

La pantalla **«Calendario»** con las lunas que no son secretas, y las fechas escritas en las fichas y tablas que ya
puedan ver. No pueden cambiar nada.

## Qué probar

> **Estado (2026-12-10):** las pruebas automáticas de esta entrega pasan en la compu (base de datos, unitarias, build y los
> recorridos de navegador de calendarios y del canario, con la app compilada). Para que pasaran hubo que acelerar a mano,
> solo en la base local, una consulta vieja del Bestiario (ver el último punto de «Límites»). Falta tu prueba a mano.

### En tu compu, con el mundo de prueba

Cuentas: **GM** (`gm@wiki.local`) y **Ana** (`ana@wiki.local`, jugá «Lyra · Los Lobos»). Usá una ventana privada para Ana.

Si volvés a cargar la base con `pnpm db:reset` (**borra todo lo que tengas en la base local**), el mundo de prueba trae el
«Calendario de Eldoria», con la luna **Selene** (a la vista) y la secreta **«Ira CANARIO-6b1d9f3a-luna»**. Ese final raro
es una marca que usa la prueba automática para detectar si se filtra; no es un error.

**Mirar el calendario:**

1. Como GM, abrí **«Calendario»** en el menú de la izquierda. Se abre en el año 1.
2. Tocá un día: abajo aparece la fecha completa y la fase de las **dos** lunas.
3. Pasá de mes con las flechas. Con **«Ir a fecha»**, andá al año 1203.
4. Como Ana, hacé lo mismo: tiene que aparecer **solo Selene**, en el mes y en el detalle del día.
5. Como GM, elegí **«Ver como…»** «Lyra · Los Lobos» y abrí el calendario: tampoco tiene que estar Ira.

**Crear y cambiar:**

6. **Ajustes** → **«Editar los calendarios»** → **«Nuevo calendario»**. Ponele un nombre, cambiá algún mes, mirá la
   **«Vista previa»** de abajo y guardá.
7. En «Calendario», elegí tu calendario nuevo en la lista de arriba.
8. Editá «Calendario de Eldoria» y cambiá los días de un mes: tiene que salir el aviso de que las fechas se van a leer
   distinto. Tocá **«Cancelar»**.

**Fechas en una página:**

9. Como GM, abrí «Puerto Niebla» → **«Añadir propiedad»** → «Fundación», tipo «Fecha». Completá 1203, Brumal, 12.
10. Como Ana, abrí «Puerto Niebla»: tiene que leer «12 de Brumal de 1203 E.H.».
11. Como GM, probá dejar solo el año, y después vaciar el año (queda sin fecha).
12. Intentá borrar el calendario que usa esa fecha: tiene que negarse.

**Fechas en la tabla:**

13. Abrí «Bestiario» → **«+»** → columna «Avistada», tipo «Fecha».
14. Completá dos criaturas con años distintos (por ejemplo, 15 y 900).
15. Clic en el título «Avistada»: ordena de más vieja a más nueva; otro clic, al revés. Las vacías quedan abajo.
16. Filtrá «Desde» el año 100: tiene que quedar solo la de 900.
17. Borrá la columna y la propiedad que creaste.

### En el celular

18. Entrá con tu cuenta de jugador de prueba, abrí el menú **☰** (arriba) → **«Calendario»**. El mes entra en la pantalla sin tener que
    mover para los costados; los días de la semana salen abreviados.
19. Tocá un día y fijate que se lea el detalle de las lunas.
20. Como GM, en el celular: completá una fecha en una página y en una celda de la tabla. ¿Se ven bien los campos?

### En Vercel

Primero tiene que estar mergeado el PR y aplicadas las migraciones en la nube (con respaldo y `--dry-run` antes). El
calendario de prueba **no existe en la nube**: empezá creando el tuyo desde Ajustes, y repetí los pasos de arriba con tu
mundo y dos cuentas.

## Límites y cosas que pueden llamar la atención

- Los meses y los días de la semana nuevos se agregan **solo al final**; para ponerlos en otro lugar hay que reescribir
  los nombres.
- El **«Día de arranque»** es un número suelto. Sirve solo para que dos calendarios coincidan; abajo del campo se muestra
  a qué fecha de los otros equivale. Si no tenés dos, dejalo en 0.
- Cada cambio de una fecha se guarda por separado. Si elegís el mes y escribís el día **muy rápido** (o con conexión
  lenta), puede borrarse lo que estabas escribiendo: esperá un instante y volvé a escribirlo.
- El cuadrito de fecha de una celda **no se cierra solo** al guardar: clic afuera o tecla Escape.
- En «Cambiar varias entradas» (varias filas a la vez), el botón de aplicar se habilita recién cuando la fecha está
  confirmada (Enter o Tab).
- La pantalla de edición de calendarios (en Ajustes) **no cambia con «Ver como…»**: ahí seguís viendo todo.
- La pantalla «Calendario» siempre se abre en el año 1: para ir a otro momento usá «Ir a fecha».
- Una luna secreta lo es para todos los jugadores: no se puede revelar a una sola partida. Los calendarios (con sus meses
  y eras) los ven todos.
- Si recuperás un punto de guardado viejo, una fecha puede apuntar a un calendario que ya borraste: dice «Fecha
  (calendario borrado)». En la ficha de la página podés elegirle otro; desde el menú de la columna de una tabla, no.
- Las fechas no entran en las fichas de personaje ni en las fórmulas.
- **Si en tu compu el «Bestiario» aparece sin la tabla** (pasos 13 a 17): no es por los calendarios. Es una consulta que ya
  existía, tarda mucho con las 300 criaturas de prueba y la base la corta a los 8 segundos. Está anotado para arreglarlo
  aparte; mientras tanto podés probar las fechas en la tabla con otra colección más chica.

## Qué hay (para quien programa)

| Qué | Dónde |
|---|---|
| Tipo de propiedad `date` | `supabase/migrations/20261201120000_date_property_enum.sql` |
| Tablas `calendars` y `calendar_moons`, permisos y funciones | `supabase/migrations/20261201120100_calendars.sql` |
| Motor (cuentas de fechas y lunas, sin React ni base) | `src/engines/calendar/` |
| Pantalla, editor y campos de fecha | `src/components/calendar/`, `src/lib/calendar/` |
| Textos | `src/i18n/es.ts` (sección `calendar`) |
| Pruebas | `supabase/tests/calendars.test.sql`, `e2e/calendar.spec.ts`, `e2e/canary.spec.ts` |
