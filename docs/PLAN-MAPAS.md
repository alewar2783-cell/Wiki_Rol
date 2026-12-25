# Mapas que se acercan, dentro de la wiki: plan

**Estado:** plan del 2026-12-23. **La M1 (ver e importar) está publicada desde el 2026-12-24 (PR 199). La M2 (enlazar y descubrir) está programada desde el mismo día, sin publicar, en dos partes (PR 203 y el que le sigue)**; lo demás, no. Tamara probó la idea con una herramienta de escritorio, que desde el 2026-12-23 está en [scripts/mapas](../scripts/mapas/README.md), y quiere que termine dentro de la wiki. Contó que Alejo le delegó el sistema de mapas. La M1 no cambia `maps`, `map_fog` ni ninguna función que ya exista. Alejo contestó que sí a las [preguntas](#preguntas-para-alejo) 2 (islas), 3 y 8 el 2026-12-24.

**Qué se logra:** un solo mapa del mundo que se explora como Google Maps. Al acercarse aparece el detalle de cada región, después la ciudad y después un edificio. Cada lugar abre su página de la wiki, y cada jugador ve solo lo que su partida descubrió.

Los mapas de hoy, una imagen con pines, siguen igual. Lo nuevo es otra clase de mapa que convive con ellos.

## Qué existe y qué falta

| Ya está en la app | Se reutiliza | Qué falta |
|---|---|---|
| Un mapa con nombre, imagen, página asociada, expansión y visibilidad (`maps`) | **Sí.** Cada nivel (mundo, región, ciudad) es una fila de `maps`, y su imagen es el suelo pintado | Decir qué mapa va dentro de cuál, y en qué punto |
| Pines que llevan a una página o a otro mapa (`map_pins`) | **La regla, no la tabla.** Un pin es de un solo mapa, y hay un tope de 300 | Un lugar que aparece en varios niveles con un solo nombre, una sola página y una sola visibilidad |
| Capas de imagen (`map_layers`) | No | Dibujos sueltos: árboles, casas, calles y murallas |
| Visor y edición de pines (Leaflet) | No. Muestra una imagen por pantalla | El motor de la herramienta de Tamara, que ya dibuja por niveles y está separado del editor |
| Subida directa, dirección estable `/w/<mundo>/mapa/<id>` y copia en el dispositivo | **Sí** | Un tamaño mediano de cada suelo |
| Buscador de páginas del formulario de un pin, y elección de quién ve algo | **Sí** | Nada |
| Niebla por mapa y por partida (`map_fog`) | **Sí, más adelante** | Leer la de varios mapas a la vez y pintarla en el visor nuevo |
| Bloque «Mapa» dentro de una página | **Sí** | Abrir en un lugar determinado |

## Cómo se enlaza un lugar con su página

- Al tocar un lugar, el GM elige una página con el buscador que ya existe, o crea una nueva con ese nombre.
- **El lugar es uno solo aunque se vea en tres niveles.** Se enlaza, se renombra y se descubre una vez.
- Con página, el lugar muestra el título de la página, y cambia si la página cambia de título. Sin página, muestra el nombre que escribió el GM.
- Quien mira toca el lugar y ve la vista previa de siempre. Otro toque abre la página sin recargar.
- Si el lugar es visible pero su página está oculta, sale «???» sin enlace, como los pines (S-06).
- Se guarda el id de la página, no la dirección: cambiar un título no rompe nada.
- En la página, el GM puede poner el bloque «Mapa» centrado en ese lugar.

## Cómo se respeta lo oculto

**Lo que un jugador no puede ver no sale del servidor.** Taparlo en la pantalla no alcanza.

1. **Una sola función de lectura en la base** (`get_atlas`) arma el mapa para quien pregunta. Las tablas nuevas no se leen directo, igual que las de la ficha.
2. Un lugar o una zona ocultos no viajan: ni nombre, ni posición, ni id, ni cuántos hay.
3. Un camino viaja solo si se ven sus dos puntas.
4. **Un mapa de adentro aparece solo si se ven el mapa y el lugar o la zona que lo contiene.** Si no, no viajan su dibujo, su imagen ni el dato de que existe.
5. Todo nace oculto. Se descubre para todos, una campaña, una partida o un personaje, con las audiencias de hoy.
6. «Ver como…» funciona desde el primer día. En los mapas de hoy todavía no (M-05).
7. **El suelo y los dibujos sueltos se ven con el mapa.** Un secreto no se pinta en el suelo: se pone como lugar o zona. El editor lo avisa. Una isla secreta va en una imagen aparte.

Al descubrir algo en plena sesión, a los jugadores les llega un aviso sin datos, como el de la niebla, y cada uno vuelve a pedir su mapa.

## Cuánto ocupa

Medido el 2026-12-23 con un juego de 9 mapas: 204 lugares (contando los que se repiten en varios niveles), 1 654 dibujos y suelos de 4 000 × 3 000 píxeles.

| Qué | Peso | Dónde |
|---|---|---|
| 9 suelos grandes | 12,5 MB | Archivos de Supabase |
| 9 suelos medianos (2 000 px) | 1,9 MB | Archivos de Supabase |
| 9 miniaturas | 0,4 MB | Archivos de Supabase |
| Las 161 piezas de dibujo, en WebP | 1,8 MB | En la app, iguales para todos |
| Lugares, zonas, caminos y dibujos | 0,3 MB | Base de datos |

- **Espacio:** unos 15 MB de archivos, el 1,5 % del plan gratis (1 GB). En la base (500 MB) casi no se nota.
- **Primera visita:** unos 2 MB, porque baja el suelo mediano del mundo y las piezas. El resto se baja al acercarse.
- **Recorrer todo de cerca:** unos 16 MB por dispositivo. Los 5 GB por mes de Supabase alcanzan para unos 300 recorridos completos, si no se usaran para otra cosa. Lo ya bajado queda en el dispositivo.
- **Riesgo 1, el historial.** Guardar el dibujo entero en la auditoría con cada cambio sumaría hasta 100 KB por guardado: 1 000 guardados serían 100 MB. Por eso el dibujo va fuera de la auditoría, con sus últimas 20 versiones por mapa (unos 6 MB en total). Lugares, zonas y visibilidad sí quedan en la auditoría.
- **Riesgo 2, los suelos viejos.** Cada vez que se repinta un suelo se sube otro archivo, de hasta 2 MB. Hay que borrar el que ya no se usa; hoy la app no lo hace (M-16).
- **Riesgo 3, la copia en el dispositivo.** Audios y mapas comparten 50 lugares. Estos mapas usarían hasta 27, así que necesitan un tope propio.

## Qué se toca en la base

**Tablas nuevas**, que apuntan a `maps` y se borran con él. Esta era la idea; la M1 quedó con cuatro: lugares, zonas e islas van juntos en `atlas_marks`, y su posición en cada mapa, en `atlas_spots`. `atlas_versions` llega con la M3.

| Tabla | Qué guarda |
|---|---|
| `atlas_maps` | Mapa de arriba, centro, escala, qué lo contiene, dibujo y número de versión |
| `atlas_places` | El lugar: nombre, página y quién lo ve |
| `atlas_spots` | Dónde está ese lugar en cada mapa, con qué pieza y tamaño |
| `atlas_zones` | Zonas e islas: borde, color, página y quién las ve |
| `atlas_roads` | Caminos entre dos lugares |
| `atlas_versions` | Las últimas 20 versiones de cada dibujo |

**Lo que ya existe:**

| Pieza | Cambio | ¿Se puede evitar? |
|---|---|---|
| `maps` | Ninguno en columnas, permisos ni disparadores. Recibe claves foráneas desde las tablas nuevas, y filas nuevas por el alta normal | — |
| `map_layers`, `map_pins` | Ninguno | — |
| `map_fog`, `map_fog_events` | Ninguno en la base. En la entrega 4, el código lee y guarda la niebla con las acciones de hoy | Sí, si se deja la niebla afuera |
| `can_read_asset` | Una condición más: el suelo mediano y la imagen de una isla se leen si se ve su mapa o su isla | Sí para el mediano, bajando siempre el grande: la primera visita pasa de 2,1 a 2,4 MB, y las siguientes regiones pesan unas seis veces más |
| `prune_deleted_audience` y el recálculo al entrar o salir de una partida | Sumar las tablas nuevas. Sin esto, borrar una partida puede fallar, como pasó con los mapas | No |
| Exportar y restaurar un mundo (F12a) | Sumar las tablas nuevas a `EXPORT_TABLES` | No |

La visibilidad del mapa se consulta al leer, no se copia a las tablas nuevas. Así no hace falta ningún disparador en `maps`.

**Cómo se combina con la niebla:** cada mapa conserva la suya, y la del mapa de arriba también tapa a los de adentro. Sigue siendo solo visual (S-05): lo secreto se protege ocultando el lugar, no con niebla. Si un suelo se repinta con el mismo tamaño, su niebla no se borra.

## Entregas

Cada una es un PR y se publica sola.

### M1. Ver

- Tablas nuevas, `get_atlas` y el visor, también en celular. Una migración.
- El GM importa un archivo que exporta la herramienta de Tamara. Los mapas de la campaña entran por ahí: **nunca pasan por el repositorio**.
- Todo entra oculto, aunque el archivo diga otra cosa.

*Terminado cuando:* pgTAP prueba que una jugadora no recibe un lugar oculto, un camino con una punta oculta ni un mapa de adentro sin descubrir, y un e2e con un mapa inventado se acerca del mundo a una ciudad en 375 px.

*Cómo quedó (2026-12-24):* migración `20261231240000_atlas.sql`. Para no tocar funciones que ya existen, la M1 deja tres cosas para la M2:

- **El suelo mediano.** Se baja siempre el grande: la primera visita pesa 2,4 MB en vez de 2,1.
- **Las islas** las ve solo el GM, porque su imagen necesita la condición nueva en `can_read_asset`.
- **Exportar y restaurar.** Sale la imagen de cada mapa, no lo del atlas: la copia completa es el archivo de la herramienta.

La limpieza de audiencias usa disparadores propios, así que `prune_deleted_audience` no cambia. El e2e queda pendiente: el visor se probó a mano con el mundo de ejemplo.

### M2. Enlazar y descubrir

- Elegir la página de cada lugar, decidir quién lo ve, un botón «Descubrir para esta partida», «Ver como…» y el aviso en vivo.

*Terminado cuando:* el GM descubre un lugar y aparece en la pantalla de la jugadora sin recargar; el jugador de otra partida no lo recibe.

*Cómo quedó (2026-12-24):* migración `20261231241000_atlas_discover.sql`, que solo agrega. No cambia `maps`, `map_fog`, `can_read_asset` ni las funciones de exportar y restaurar.

- **Descubrir** muestra el lugar a la partida en curso y también su mapa de adentro, si lo tiene. Los mapas se muestran con la misma acción que ya usan sus ajustes.
- **Enlazar:** se busca una página o se crea una con el nombre del lugar. Nace oculta: hasta que se muestre, los jugadores ven «???» en vez del nombre, como en cualquier mención. La ficha lo avisa.
- **El aviso en vivo** no trae datos y le llega solo a quien le cambió algo que ve.

*Segunda parte (2026-12-24, con el sí de Alejo a las preguntas 2, 3 y 8):* migración `20261231242000_atlas_islands_backup.sql`, que va después de la anterior.

- **Las islas** se descubren como un lugar. Su imagen se abre solo si se ven la isla y algún mapa donde está: es una condición más en `can_read_asset`.
- **Exportar y restaurar** guardan el atlas entero: qué se descubrió, a qué página lleva cada lugar y cómo se anidan los mapas. Al restaurar, quién ve cada marca se vuelve a calcular.
- **Mostrar u ocultar un mapa entero** avisa enseguida a quien le cambió, con un disparador en `maps`. Quien ya lo veía no se entera de que se mostró a otra partida. Reemplaza a `announce_atlas_map`, que se borra.

Queda afuera el suelo mediano (pregunta 2): se sigue bajando el grande.

### M3. Editar

- El editor completo dentro de la wiki, solo en escritorio: mover, piezas, pincel, caminos, zonas, deshacer y guardado automático.
- Si el mapa cambió en otra pestaña, avisa antes de pisar.
- **Pintar el suelo sigue en la PC de Tamara:** es un programa en Python que tarda medio minuto. En la web se sube la imagen terminada. Pasarlo al navegador es otra tarea.

*Terminado cuando:* se puede hacer desde la wiki todo lo que hoy hace la herramienta, menos pintar el suelo.

Va en tres partes, cada una en su PR:

1. **Mover, cambiar el tamaño, duplicar, quitar, renombrar y guardar**, con deshacer, versiones y los avisos para no pisar nada.
2. Piezas nuevas, pincel y goma.
3. Caminos, calles, murallas y bordes de zonas.

*Primera parte (2026-12-24):* migración `20261231244000_atlas_editor.sql`, que solo agrega: la tabla `atlas_versions`, dos columnas en `atlas_maps` y las funciones del editor. Vuelve a crear `import_atlas` y `atlas_import_state`. No cambia `maps` ni `map_fog`.

- **Dónde está:** botón «Editar» arriba del mapa, solo para el GM y solo con mouse.
- **Guardar:** solo, casi un segundo después de cada cambio. Cada mapa tiene una revisión que se renueva al guardar. Si otra pestaña lo cambió, no se guarda nada y se pregunta: «Traer lo último» o «Quedarme con lo mío». Si se corta internet a mitad de un guardado, primero mira qué llegó.
- **Un lugar es uno solo:** moverlo, renombrarlo o quitarlo vale para todos los mapas donde está. El tamaño es propio de cada mapa.
- **No se quitan** las islas ni lo que tiene un mapa adentro. Un lugar con página no se renombra acá: manda el título de su página.
- **Versiones:** las últimas 20 por mapa. Al editar se guarda una cada 10 minutos (cómo estaba antes de empezar), y siempre antes de importar o de volver atrás.
- **Los jugadores** no reciben revisiones, versiones ni avisos porque algo se movió o se quitó: lo ven la próxima vez que el mapa se actualiza. Un lugar nuevo nace oculto. Cambiarle el nombre a algo que ya ven avisa como siempre.
- **Borrar un mapa** lo saca enseguida de la pantalla de quien lo veía. Avisa la función que lo borra, sin otro disparador en `maps`.

*Segunda parte (2026-12-24):* sin migración.

- **Poner** un lugar o un dibujo suelto, de los 75 que hay. Un lugar nuevo nace oculto y queda listo para escribir su nombre.
- **Pincel** con las doce mezclas de la herramienta, o con un solo dibujo, y **goma**. Esquiva lugares, calles y caminos.
- **Diferencia con la herramienta:** acá el pincel también pinta sobre el agua, porque la costa no se sube a la wiki. Lo que caiga en el mar se saca con la goma.
- El tamaño de cada pieza sale de lo que ese mapa ya tiene dibujado.
- **Tope:** 5 000 dibujos sueltos por mapa. El editor avisa desde los 4 500, y otra vez al llegar.

*Tercera parte (2026-12-24):* sin migración.

- **Caminos:** se toca un lugar y después otro, y en el medio los puntos por donde pasa. Si los lugares están en mapas distintos, el camino va en el mapa que contiene a los dos, y el lugar de adentro aparece también ahí.
- **Zonas:** a mano alzada o punto por punto. Nacen ocultas. Se les cambia el nombre, el color y si son tierra libre.
- **Formas:** los puntos blancos cambian un camino, una calle, un muro o el borde de una zona. Si es la frontera de un mapa, los vecinos la acompañan, para que no quede un hueco.
- Dentro del mapa de un reino, el motor dibuja solo la zona de ese reino. Una zona nueva marcada ahí se guarda en el mapa de afuera, donde sí se ve.
- **Calles y murallas:** se marcan los puntos y se toca el último para terminar. Una muralla se cierra tocando el primero, y puede ser como las del castillo.
- **Lo elegido** también cambia de dibujo o de forma, y un lugar de un mapa de adentro se puede mostrar en el de afuera. Si un jugador ya veía ese lugar, lo ve también ahí.

**Qué pasa al volver a importar un mapa.** Si no se editó en la wiki, se actualiza como siempre. Si se editó, el importador pregunta antes de guardar nada:

| Qué | «Conservar lo editado» | «Reemplazar por el archivo» |
|---|---|---|
| Suelo, islas y dónde encaja el mapa | Los del archivo | Los del archivo |
| Lugares, zonas, dibujos y caminos | Los de la wiki | Los del archivo |
| Lugar agregado en la wiki | Se queda | Sale del mapa, y está en la versión guardada |
| Lugar quitado en la wiki | Sigue quitado | Vuelve, con su página y quién lo ve |
| Lugar nuevo en el archivo | No entra en ese mapa | Entra oculto |
| Nombre cambiado en la wiki | Se queda | El del archivo |
| Quién ve cada lugar y su página | Se queda | Se queda |
| Antes de cambiar | — | Se guarda una versión |

La respuesta vale para todos los mapas editados de ese archivo. Si alguien edita mientras se importa, no se importa nada y se avisa. La aplicación de antes, con la base nueva, tampoco pisa: le da error.

### M4. Niebla (opcional)

- Ver y pintar la niebla en estos mapas, sin cambiar sus tablas.

**Afuera por ahora:** usar estos mapas sin internet, pines de los jugadores (M-04) y fichas que se mueven por el mapa.

## Preguntas para Alejo

1. **¿Autorizás tablas nuevas que apunten a `maps`, y que un mapa con dibujo se abra con el visor nuevo?** No cambian columnas, permisos ni disparadores de `maps`, `map_layers` ni `map_pins`. *Recomendado: sí. Sin esto no hay plan.*
2. **¿Autorizás sumar una condición a `can_read_asset`** para el suelo mediano y las islas? *Recomendado: sí. Si no, se baja siempre el suelo grande y las islas secretas quedan para después.* **Alejo dijo que sí a las islas (2026-12-24).**
3. **¿Autorizás sumar las tablas nuevas a la limpieza de audiencias y a exportar y restaurar?** Son funciones que hoy también usan `maps`. *Recomendado: sí. Va junto con la 1.* **Alejo dijo que sí (2026-12-24).**
4. **Niebla: ¿la dejamos afuera hasta la M4, o autorizás desde ahora que el visor nuevo lea y guarde en `map_fog`?** *Recomendado: afuera. Descubrir lugares ya cubre lo secreto.*
5. **¿El dibujo puede quedar fuera de la auditoría, con sus últimas 20 versiones aparte?** **Sí** (Alejo, 2026-12-24): el dibujo queda fuera de la auditoría, con sus últimas 20 versiones aparte. La M3 está hecha así.
6. **¿Las 161 piezas (árboles, casas, torres) pueden ir en el repositorio?** Son dibujos genéricos hechos por código, sin nada de la campaña. Así no gastan la transferencia de Supabase. *Tamara dio su OK el 2026-12-23: están en `scripts/mapas/kit/piezas/`, con el resto de la herramienta. Falta el de Alejo, que es mergear ese PR.*
7. **¿Cuándo entra?** *Recomendado: después de publicar T6, T9 y T10, y nunca antes del 2027-01-01. La migración toma el primer número libre ese día.*
8. **¿Autorizás un disparador en `maps`** que avise en vivo cuando cambia quién ve un mapa del atlas? *Recomendado: sí. Sin eso, al ocultar un mapa entero, quien lo tiene abierto lo sigue viendo hasta que vuelve a la pestaña o navega.* **Alejo dijo que sí (2026-12-24), solo para ese aviso.**

Aplicar cualquier migración a la base real sigue pidiendo un OK aparte, con respaldo y `--dry-run`.
