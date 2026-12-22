# Guía F11b — Línea de tiempo del mundo

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Segunda de las cuatro partes de la F11 (SPECS TL-03 a TL-07 y DB-09).
> La spec y el plan están en `docs/superpowers/specs/2026-12-10-f11b-linea-de-tiempo-design.md` y
> `docs/superpowers/plans/2026-12-10-f11b-linea-de-tiempo.md`.

## Qué es (y qué no es)

Una pantalla **«Línea de tiempo»** donde ordenás la historia de tu mundo: eras, guerras, coronaciones.

- Un mundo puede tener **varias líneas** (por ejemplo, «Historia general» y «Los dioses»). Cada una usa un calendario.
- Cada línea puede tener **carriles**: filas de colores, como «Reino del Norte» o «Imperio».
- Cada **evento** tiene título, fecha, fin si dura, un texto corto y, si querés, un enlace a una página.
- Los eventos **nacen ocultos**. Los jugadores solo ven lo que les mostrás.
- Las colecciones (como el Bestiario) ganan la vista **«Línea de tiempo»**.

Lo que **todavía no** hay: eventos propios de cada partida, «hoy», «En tu partida…» (parte c) ni misiones (parte d).
Tampoco se mueven eventos arrastrándolos, ni aparecen en el buscador o en el grafo.

## Cómo funciona (en tres ideas)

1. **Usa los calendarios de la parte a.** Cada fecha es un número de día; el calendario dice cómo se escribe. Por eso
   primero necesitás tener un calendario.
2. **Un jugador solo recibe lo que ya puede ver.** Si no ve ningún evento de una línea, no ve la línea. Si no ve ninguno
   de un carril, no ve el carril (así el nombre de un carril secreto no se escapa).
3. **El enlace a una página oculta se ve como «???».** El jugador ve el evento, pero no a qué página apunta. Desde ese
   «???» puede pedirte información.

## Cómo se usa (GM)

### Crear una línea y sus carriles

Menú de la izquierda → **«Línea de tiempo»**.

- Si el mundo no tiene líneas, el formulario **«Nueva línea de tiempo»** está ahí mismo. Si no tiene calendarios, te
  manda a crear uno.
- Con la pantalla ya cargada, el botón **«Líneas y carriles»** abre el panel: nombre, descripción, calendario, quién ve
  la línea, subir o bajar, borrar, los carriles (nombre, color, orden) y una línea nueva.
- Una línea nace visible, pero como los eventos nacen ocultos, los jugadores no ven nada hasta que muestres alguno.

### Cargar eventos

Hay dos formas:

- **Desde la línea:** **«Añadir»** → **«Nuevo evento»** → título → **Inicio** (año y, si querés, mes y día) → **Fin** si dura → carril,
  texto corto, página, expansión y «quién puede verlo» → **«Guardar»**.
- **Desde una página:** abrí la página → **«Agregar a la línea de tiempo»** (junto a las otras opciones de la página).
  El título y el enlace ya vienen puestos. En las páginas del diario no aparece.

La precisión sale de lo que completes: solo el año («1203 E.H.»), año y mes, o el día exacto.

### Mostrar eventos

- Uno por uno: tocá el evento → **«Editar»** → «¿Quién puede verlo?» → **«Como la línea»** (lo ven todos los que ven la
  línea) o **«Revelar a…»** (una partida, un personaje).
- Varios juntos: en la vista **«Lista»**, marcá las casillas → elegí quién → **«Cambiar quién los ve»**.

Si la línea está oculta, la app te avisa que los jugadores todavía no van a ver el evento.

### Moverse por la línea

- **«Lista»** y **«Línea»**: en la compu arranca en «Línea»; en el celular, en «Lista».
- **«+»**, **«−»** y **«Ver todo»**. Con el mouse, la rueda acerca y aleja; **Shift + rueda** baja la página. En el
  celular se pellizca con dos dedos.
- Se arrastra para los costados.
- **«Ir a fecha»** te lleva a un año.
- Si ves «3 eventos» en una pastilla, tocala: se acerca (o te los lista).

### La vista en una colección

Abrí una colección con una columna de tipo **«Fecha»** → ícono **«Línea de tiempo»** → elegí la columna en **«Fecha:»**.
Las entradas sin fecha se listan abajo. Con **«Guardar como vista…»** queda para todos. Los jugadores solo ven lo que ya
veían en la tabla.

## Qué ven los jugadores

Las líneas con al menos un evento visible para ellos, esos eventos y sus carriles. No pueden cambiar nada. Si un evento
enlaza a una página que no conocen, ven «???» y el botón **«Solicitar información»**. A vos te llega a la bandeja como
«Desde la línea de tiempo: título del evento».

## Qué probar

> **Estado (2026-12-11):** las pruebas automáticas pasan en la compu (base de datos, unitarias, build y los recorridos de
> navegador de la línea de tiempo, los calendarios y el canario). Falta tu prueba a mano.

### En tu compu, con el mundo de prueba

Cuentas: **GM** (`gm@wiki.local`) y **Ana** (`ana@wiki.local`, jugá «Lyra · Los Lobos»). Usá una ventana privada para Ana.

Con `pnpm db:reset` (**borra todo lo que tengas en la base local**) el mundo de prueba trae la línea «Historia de
Eldoria», con dos carriles y cinco eventos. Uno está oculto y se llama **«CANARIO-3d7a9c52-evento»**, igual que su
carril: ese nombre raro es una marca que usa la prueba automática para detectar si se filtra; no es un error.

**Mirar:**

1. Como GM, abrí **«Línea de tiempo»**. Tienen que aparecer los cinco eventos, dos carriles y «General» (los sin carril).
2. Acercá, alejá, arrastrá, usá «Ver todo» y «Ir a fecha» (año 1150).
3. Pasá a «Lista»: los eventos van por fecha, separados por era. Probá el filtro «Carril».
4. Como Ana, abrí la misma pantalla: **cuatro** eventos, y nada que diga CANARIO.
5. Como Ana, tocá «Un pacto en las sombras»: tiene que decir «???» en lugar de la página.
6. Desde ese «???», tocá «Solicitar información», escribí por qué y envialo. En «Mis solicitudes» tiene que decir «Desde
   la línea de tiempo: Un pacto en las sombras».
7. Como GM, abrí la bandeja de solicitudes y fijate que se entienda de dónde vino. Aprobala o rechazala, y mirá otra vez
   como Ana.

**Cargar y cambiar:**

8. Como GM: «Líneas y carriles» → creá una línea nueva y un carril.
9. «Añadir» → «Nuevo evento»: probá uno con solo año y otro con inicio y fin.
10. Abrí «Puerto Niebla» → «Agregar a la línea de tiempo».
11. En «Lista», marcá dos eventos → «Como la línea» → «Cambiar quién los ve». Mirá como Ana.
12. Ocultá la línea entera y fijate que Ana no la vea más. Volvé a mostrarla.
13. Como GM, «Ver como…» «Lyra · Los Lobos»: tiene que verse igual que como Ana.
14. Borrá lo que creaste.

**Colecciones:**

15. En «Bestiario», agregá una columna «Fecha» («Avistada»), completá dos criaturas y cambiá a la vista «Línea de
    tiempo». Escribí algo en el buscador que no exista: tiene que decir que nada coincide. Al final, borrá la columna.

### En el celular

16. Como jugador: menú **☰** → «Línea de tiempo». Arranca en «Lista» y no se mueve para los costados.
17. Tocá un evento: el detalle aparece abajo, arriba de la barra. Cerralo.
18. Pasá a «Línea»: probá arrastrar con un dedo y pellizcar con dos.
19. Como GM, cargá un evento desde el celular. ¿Se ven bien los campos de la fecha?

### En Vercel

Primero tiene que estar mergeado el PR y aplicadas las migraciones en la nube (con respaldo y `--dry-run` antes). La
línea de prueba **no existe en la nube**: creá la tuya (después de tener un calendario) y repetí los pasos con tu mundo y
dos cuentas.

## Límites y cosas que pueden llamar la atención

- Hasta 20 líneas por mundo, y 30 carriles y 2000 eventos por línea.
- Un evento guardado no se puede pasar a otra línea (borralo y crealo de nuevo).
- Borrar un evento, un carril o una línea no tiene vuelta atrás (queda anotado en la auditoría). Al borrar un carril, sus
  eventos quedan sin carril.
- Un calendario que usa una línea no se puede borrar.
- Si la página enlazada está en la papelera, el evento queda sin enlace.
- Si aprobás un pedido y revelás la página, el «???» pasa a ser un enlace. Si lo rechazás, sigue siendo «???».
- En la vista de colección cada entrada es un punto (sin duración ni carriles).

## Qué hay (para quien programa)

| Qué | Dónde |
|---|---|
| Tablas, permisos, límites y lectura (`list_timelines`, `get_timeline`) | `supabase/migrations/20261202120000_timelines.sql` |
| Pedir información desde un evento | `supabase/migrations/20261202120100_requests_from_events.sql` |
| Vista de colección | `supabase/migrations/20261202120200_timeline_view.sql` |
| Motor (escala, marcas del eje, apilado; sin React ni base) | `src/engines/timeline/` |
| Pantalla y formularios | `src/app/w/[worldSlug]/linea/`, `src/components/timeline/`, `src/lib/timeline/` |
| Textos | `src/i18n/es.ts` (sección `timeline`) |
| Pruebas | `supabase/tests/timelines.test.sql`, `requests_from_events.test.sql`, `e2e/timeline.spec.ts`, `e2e/canary.spec.ts` |
