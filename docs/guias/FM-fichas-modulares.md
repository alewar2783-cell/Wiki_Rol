# Guía FM — Fichas modulares

> Objetivo: que cada mundo tenga su propio **molde de ficha** y que cada jugador reciba una ficha lista para llevar el
> control de su personaje: cambiar stats, ver lo que se calcula solo y tirar desde ahí. No es para crear personajes paso a
> paso, sino para seguirlos en la mesa.
> Diseño completo: [spec de la Base](../superpowers/specs/2026-11-01-fichas-modulares-base-design.md).

Las fichas modulares se hacen **en cinco partes**, cada una con su propia spec y su propio plan.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **1. Base** | Moldes, ficha, campos, HUD, pestañas, identidad, trasfondo, stats, recursos, estados y notas | ✅ |
| **2. Inventario** | Objetos, catálogo del mundo, panel lateral, economía y espacios de equipo | ✅ |
| **3. Efectos** | Modificadores numéricos del equipo, los estados y los efectos temporales, con receta de cálculo y desglose | ✅ |
| **4. Habilidades y magia** | Categorías, hechizos, costos, botón **Usar**, efectos propios y catálogo | ✅ |
| **5. Mini-fichas** | Invocaciones, compañeros, objetos y aliados como fichas compactas, con catálogo de modelos | ✅ |

## Decisiones

- **Molde por mundo.** Cada mundo trae de fábrica **D&D Simplificado** (el predeterminado), **Rolleandou** y **En blanco**.
  El GM los edita en Ajustes: prende y apaga módulos, y agrega, renombra o quita campos.
- **Una ficha por partida.** Cada participación tiene la suya. Nace al unirse, con el molde predeterminado del mundo.
- **Modelo híbrido.** Lo exacto (números, recursos, estados) vive en tablas propias: `sheet_templates`, `character_sheets`,
  `sheet_modules` y `sheet_fields`. El texto libre vive en la pestaña **Notas**, una página de bloques normal enlazada a la
  ficha. Por eso una fórmula o una tirada puede leer `@fuerza` sin tener que buscarla dentro de un texto.
- **El GM decide cuándo cambia una ficha.** Guardar un molde no toca ninguna ficha. El GM ve una vista previa con lo que
  cambiaría y recién ahí aplica. Nunca se pisa un valor ya cargado: lo que se quita del molde se archiva, y vuelve con su
  valor si se agrega de nuevo.
- **El jugador edita libre.** Cambia valores y agrega campos propios (R-05). No puede cambiar los campos que vienen del
  molde ni lo que es oculto o público. Todo queda en el historial.
- **Lo oculto no viaja.** Un campo oculto nunca llega al navegador del jugador. Si una fórmula que sí ve lo usa, ve 🔒 en
  lugar del resultado.
- **Público solo por módulo.** Por defecto, la ficha la ven su jugador y el GM. Si el GM marca un módulo como público, los
  demás jugadores de la partida ven ese módulo y nada más.
- **Calculado y corregible.** Modificador y salvación salen de una fórmula, y se pueden corregir a mano y volver al cálculo.
- **Tiempo real sin datos.** `sheet_events` solo avisa que algo cambió. Cada persona vuelve a pedir lo que puede ver, así que
  el aviso no puede filtrar nada.
- **Pestañas por dispositivo.** Las pestañas abiertas se recuerdan en cada navegador. En PC se pueden ver dos al lado; en el
  celular, una por vez.
- **Lunaria no está en el repositorio.** El repo está en GitHub, así que se cargó a mano solo en la base local. Las pruebas y
  el seed usan personajes inventados.

## Inventario

Diseño completo: [spec del Inventario](../superpowers/specs/2026-11-01-fichas-modulares-inventario-design.md).

- **Monedas.** Son campos del molde con un valor: en D&D, 1 de plata vale 10 de cobre. **Convertir** muestra antes cuánto se
  usa y cuánto se recibe, y lo que no alcanza para una moneda entera queda donde estaba.
- **Espacios.** También vienen del molde, como Armadura con lugar para 1. Un objeto dice qué espacio ocupa y cuánto. Si no
  entra, no se equipa y se explica por qué. El GM puede subir el límite en una sola ficha, y aplicar el molde no lo pisa.
  Un objeto sin espacio se equipa sin límite y aparece en **Sin espacio**.
- **Objetos.** Se ven en una tabla, con búsqueda, filtros y orden. Al tocar uno se abre un panel a un costado (en el celular,
  a pantalla completa) con sus datos y una página para escribir. Esa página no aparece en el árbol ni en la búsqueda. Lo
  borrado queda en **Objetos borrados** y se puede restaurar.
- **Catálogo.** El GM carga objetos en **Catálogo** y decide cuáles ven los jugadores. Tomar uno hace una copia: si después
  cambia o se borra el original, la copia de la ficha no se toca.
- **Dar.** Desde el panel de un objeto se elige a quién y cuánto. El objeto se mueve recién cuando el otro acepta. Mientras
  tanto, quien lo dio lo ve como **Esperando a…** y lo puede cancelar. Si el otro rechaza, vuelve.
- **Quién ve qué.** Los objetos de una ficha los ven su jugador y el GM. Si el GM marca **Público: Objetos**, los compañeros
  ven la lista, pero nunca la página.
- **Moldes.** En Ajustes, el selector de tipo suma **Moneda** y **Espacio**. La sección **Listas de objetos** define tipos y
  rarezas, una opción por línea y en el orden que quiera el GM: así se ordenan en la ficha. **Tipos con categoría de 1 a
  10** marca los que llevan un número aparte de la rareza, con intermedios: «Reliquia 3,5». **Agregar tabla de objetos** suma la tabla a un molde que no la tenga.

## Barras y paneles

- **Barras.** Tocar una barra abre sumar y restar; **Cambiar** le pone nombre, máximo, color y cómo se ve, o la quita. El jugador
  cambia así las que agregó; las del molde, el GM. **Agregar barra** ofrece las del mundo o crear una nueva.
- **Monedas.** Cada moneda propia lleva un color distinto del oro. El GM le cambia el nombre y el color, o la quita, con **Editar**
  y los ajustes de la moneda. Una moneda nueva se agrega en el molde.
- **Paneles.** Una habilidad o un objeto se abre para leer y usar; **Editar** muestra el resto, por partes. Si está recién creado
  y vacío, se abre ya en edición.

## Efectos

Diseño completo: [spec de los Efectos](../superpowers/specs/2026-11-04-fichas-modulares-efectos-design.md).

- **Renglones.** Un efecto es una lista de renglones «qué número cambia · de qué tipo · cuánto» (por ejemplo, STR · Sumar · 2).
  Los dan los **objetos equipados**, los **estados prendidos** y los **efectos temporales**. En el panel de un objeto (y en el
  de un objeto del catálogo) hay una sección **Efectos**; en el molde, cada estado tiene los suyos y cada ficha puede sumar otros.
- **Receta.** Dice en qué orden y cómo se aplican los tipos de efecto a un número: de fábrica, Sumar, Fijar, Multiplicar,
  Porcentaje y Piso/techo. Cada paso tiene su fórmula (`@v` es el valor que va quedando, `@base` el número sin efectos y `@x`
  lo que juntan los renglones de ese tipo). El GM edita la del mundo en **Ajustes → Efectos**, y cada jugador puede tener la
  suya en su ficha; **Volver a la del mundo** la quita. Una fórmula que no se puede leer no se guarda, y el probador muestra el
  resultado de cada paso con números de ejemplo.
- **Qué cambia.** Un campo de número muestra su valor base y, si tiene efectos, **→ resultado**. Los modificadores, las
  fórmulas y las tiradas usan el resultado. Si el destino es un dado, el efecto se suma como bono plano (`D34 + 2`). Un recurso
  también puede subir su máximo.
- **Desglose.** El botón **Ver cómo se calcula …** de cada número muestra la base, cada paso con su origen y el resultado, y
  los renglones que no se aplicaron (por ejemplo, porque el destino ya no existe).
- **Temporales.** En **Efectos de estado** (HUD), junto a los estados del molde, **Agregar → Nuevo efecto temporal** crea uno con
  nombre, renglones y duración: **por rondas** o **hasta descansar**. Tocar su pastilla deja cambiarle las rondas, apagarlo o
  quitarlo. **Pasó una ronda** baja el contador de todos y avisa cuáles terminaron; **Descansé** apaga los de «hasta
  descansar». Los terminados quedan en **Terminados**, se pueden reactivar o quitar.
- **Oculto.** Solo el GM puede ocultar un renglón: el jugador sigue viendo el efecto y su resultado, pero sin el origen (en el
  desglose, **Efecto oculto**). Los renglones de un campo oculto nunca le llegan. Un compañero ve solo los efectos activos de
  los módulos públicos, sin origen y sin temporales.
- **Límite conocido.** La lista de fichas del GM (**Fichas**) todavía muestra los valores **sin** efectos; el resultado se ve
  al abrir la ficha.

## Habilidades

Diseño completo: [spec de las Habilidades](../superpowers/specs/2026-11-05-fichas-modulares-habilidades-design.md).

- **Qué es.** Hechizos, habilidades, pasivas y competencias son lo mismo con distintos datos. Viven en la pestaña
  **Habilidades** de la ficha, agrupadas por categoría. Las categorías salen del molde (Ajustes) y cada ficha puede sumar las
  suyas. Una competencia no tiene costo, usos ni efectos, así que no muestra el botón **Usar**.
- **Costos y usos.** Hasta 5 costos por habilidad: un **recurso** (Maná, Energía…) o una **cantidad de un objeto**. Además puede
  tener **usos propios** (3 por descanso) que se recuperan con **Descansé**, con **Pasó una ronda** o a mano.
- **Usar.** Descuenta todo junto, avisa en el **Registro de tiradas** («Lyra usó Bola de fuego») y se puede **Deshacer último
  uso**: devuelve los costos y el efecto, y el aviso queda tachado como «deshecho». No tira dados.
- **Barras en negativo.** Un recurso marcado «Puede quedar en negativo» baja hasta `1 − su máximo`. Si un uso lo deja bajo 0,
  la app pide confirmar y dice cuánto quedaría. Si falta un uso, un objeto o se pasa del mínimo, se bloquea y dice qué falta.
  En **Ajustes → Habilidades**, el GM puede elegir «Bloquear siempre que no alcance».
- **Efectos.** Una **pasiva** aplica sus renglones (los de la parte 3) mientras esté **Activa**. Una habilidad también puede
  crear un **efecto al usar**, por rondas o hasta descansar. Si se usa con el efecto ya activo, el modo decide: **Renovar**
  (un solo efecto, vuelve a empezar), **Apilar** (otro efecto aparte, hasta 50 por ficha) o **Acumular** (se suman las rondas y
  los valores).
- **Favoritas.** La estrella deja la habilidad en la barra de la ficha (**Habilidades favoritas**) con su botón **Usar**.
- **Oculto.** Solo el GM oculta una habilidad: el jugador nunca la recibe, y sus efectos le llegan sin origen. Si se usa, el
  aviso del registro y el efecto temporal tampoco la nombran (el temporal se ve como «Efecto»). Una habilidad puede avisar
  **solo al GM**.
- **Compañeros.** Si el GM marca el módulo como público, ven nombre, categoría, nivel, alcance y descripción de las no ocultas;
  nunca la página, los costos, los usos ni los efectos.
- **Catálogo.** En **Catálogo → Habilidades** el GM carga habilidades y decide cuáles ven los jugadores. **Del catálogo** (en la
  ficha) las toma como una **copia independiente** (sin los costos de objetos, que son de cada ficha). Desde una habilidad de
  una ficha, el GM puede **Guardar en el catálogo**.
- **Moldes.** D&D Simplificado y Rolleandou traen ahora el módulo **Habilidades** y las categorías Hechizos, Técnicas,
  Pasivas y Competencias; los moldes que ya existían las reciben al aplicar el molde, con la vista previa de siempre.

## Mini-fichas

Diseño completo: [spec de las Mini-fichas](../superpowers/specs/2026-11-07-fichas-modulares-minifichas-design.md).

- **Qué es.** Una ficha compacta para una invocación, un compañero, un objeto con stats o un aliado. Tiene lo mismo que la
  ficha de un personaje (recursos, stats, tiradas, estados, habilidades con **Usar**, efectos, inventario, retrato y notas),
  pero existe por sí sola. Se arma con un **molde de mini-ficha** (Invocación, Compañero, Objeto vivo o Aliado, editables en
  **Ajustes**).
- **Dónde está.** En la ficha del personaje, la pestaña **Mini-fichas** muestra las tarjetas (nombre, molde, primer recurso,
  estados y duración). Tocar una la abre en **su propia pantalla**. La estrella la **fija arriba** de la ficha del dueño.
- **Quién las maneja.** El jugador crea las suyas, ya asignadas a su personaje, y puede **soltarlas**, **despedirlas** o
  **borrarlas**. **Asignar y reasignar es del GM**, que también las crea sueltas (solo él las ve). El dueño anterior pierde el
  acceso al instante.
- **Duración.** Opcionalmente, en **rondas** o **hasta descansar**. **Pasó una ronda** y **Descansé**, en la ficha del dueño,
  las descuentan, y las que terminan se **despiden solas** con el aviso «Terminó: …». Despedir **archiva** (aparece en
  **Despedidas**, y se puede **traer de vuelta**); **Borrar** es definitivo y pide confirmar.
- **Tiradas y avisos.** Lo que se tira o se usa desde una mini-ficha dice cuál es y de quién: «Lobo gris (de Lyra) · Tirar
  Ataque». Una habilidad puede cobrar de la vida de la propia mini-ficha.
- **Oculto.** Como en un personaje, el GM oculta campos y habilidades y decide qué módulos son públicos; lo oculto no viaja. Un
  compañero ve las tarjetas del personaje solo si el GM hizo público el módulo **Mini-fichas**.
- **Catálogo.** En **Catálogo → Mini-fichas** el GM crea **modelos** y decide cuáles ven los jugadores. Quien **invoca** un
  modelo recibe una copia independiente (asignada a su personaje, o suelta si la saca el GM). Desde una mini-ficha, el GM puede
  **Guardar como modelo**. Las notas de un modelo se copian con él: lo que no deba leer quien lo invoque, marcalo «solo GM».
- **Límites.** 40 mini-fichas vivas por partida, 20 por personaje y 100 modelos por mundo.
- **Fuera de esta parte.** Fórmulas que lean números del dueño, varios dueños, dar objetos a una mini-ficha, mini-fichas dentro
  de mini-fichas y deshacer un borrado.

## Qué probar

Con `pnpm db:reset` y `pnpm dev`, y las cuentas de prueba del seed:

1. **Unirse:** como GM, copiá el enlace de invitación de Los Lobos. En otra ventana privada, creá una cuenta, unite con un
   personaje nuevo y abrí **Mi ficha**.
2. **Al instante:** con el GM en la misma ficha (**Fichas** en el menú), cambiá STR como jugador. El GM lo ve sin recargar.
3. **Cálculos:** el modificador y la salvación se recalculan. Corregí el modificador a mano y volvé con **Quitar corrección**.
4. **Tirar:** tocá **Tirar STR** y mirá el resultado en **Registro de tiradas**.
5. **Oculto:** como GM, agregá un campo y ocultalo. El jugador no lo ve, y ve 🔒 en una fórmula que lo use.
6. **Público:** como GM, marcá **Público: Recursos**. Otro jugador de la partida ve Recursos y nada más.
7. **Molde:** en Ajustes, editá el molde, guardá, tocá **Aplicar a fichas** y **Ver qué cambia**. Al aplicar no se pierde
   ningún valor.
8. **Pestañas:** abrí **Notas**, recargá y sigue abierta. Tocá **Ver Stats al lado** en PC. En el celular se ve una por vez.

Las pruebas automáticas de estos pasos están en `e2e/sheets.spec.ts`, en "DoD Base: del unirse a la partida al molde aplicado".

Para el Inventario, abrí la pestaña **Inventario** de una ficha:

1. **Objeto:** creá uno y sumale cantidad. El GM lo ve sin recargar.
2. **Monedas:** poné 15 de cobre y convertí 15 a plata. Quedan 5 de cobre y 1 de plata.
3. **Límite:** equipá dos objetos con el espacio Escudo. El segundo no entra y dice por qué. Como GM, subí **Límite de Escudo**
   a 2 y probá de nuevo.
4. **Panel:** tocá un objeto y escribí en su página. Volvé a la portada y buscalo: la página no aparece.
5. **Catálogo:** como GM, creá dos objetos y marcá uno como visible. Como jugador, solo ves ese. Tomalo.
6. **Dar:** para esto, Tork necesita ficha (el GM la crea en la portada del mundo). Dale 3 de 7 a Tork, y como Bruno aceptá.
   Probá también rechazar y cancelar.
7. **Público:** como GM, marcá **Público: Objetos**. Bruno ve la lista de Lyra, pero no la página de cada objeto.

Las pruebas automáticas están en `e2e/inventory.spec.ts`.

Para los Efectos, abrí la ficha de Lyra (o la tuya) con la cuenta de Ana:

1. **Anillo:** en **Inventario** creá un objeto, abrí su panel y en **Efectos** agregá «STR · Sumar · 2». Sin equipar no cambia
   nada; al equiparlo, STR muestra **→ 18** y su modificador sube. Al desequiparlo, vuelve.
2. **Desglose:** tocá **Ver cómo se calcula STR**: aparecen la base, el anillo y el resultado.
3. **Estado:** como GM, en el molde dale a un estado un efecto; al prender ese estado en la ficha, el número cambia.
4. **Temporal:** en **Efectos de estado** tocá **Agregar** y **Nuevo efecto temporal**, 2 rondas, «STR · Sumar · 3». Tocá **Pasó una ronda**
   dos veces: avisa **Terminó** y pasa a **Terminados**. Probá también «hasta descansar» con **Descansé**.
5. **Receta del mundo:** como GM, en **Ajustes → Efectos** cambiá la fórmula de Sumar a `@v + @x * 2` y guardá; el anillo
   suma el doble. Tocá **Restaurar la de fábrica** y guardá para dejarlo como estaba.
6. **Receta propia:** en la ficha, abrí **Receta de esta ficha**, cambiá un paso y guardá; **Volver a la del mundo** la quita.
7. **Oculto:** como GM, ocultá un renglón. El jugador sigue viendo el número, pero el desglose dice **Efecto oculto**.

Las pruebas automáticas están en `e2e/effects.spec.ts` (los flujos y el canario de lo oculto).

Para las Habilidades, con la cuenta de Ana en la ficha de Lyra (en el seed tiene un recurso **Maná** 10/10 que admite negativo):

1. **Hechizo:** en **Habilidades** tocá **Nueva habilidad**, «Bola de fuego», y en **Costos** agregá 3 de Maná. Tocá **Usar**: el
   Maná baja a 7. Bruno ve «Lyra usó Bola de fuego» en el registro. **Deshacer último uso** lo devuelve y tacha el aviso.
2. **Negativo:** con un costo de 12, **Usar** pide confirmar («Quedaría en −2/10»). Como GM, en **Ajustes → Habilidades** elegí
   «Bloquear siempre que no alcance» y probá de nuevo: no deja.
3. **Pasiva:** creá «Piel de roca» con «STR · Sumar · 2» en **Efectos pasivos**: STR muestra **→ 18**. Destildá **Activa** y vuelve.
4. **Efecto al usar:** en **Al usar** poné 3 rondas y «STR · Sumar · 1». Usala dos veces con cada modo (**Renovar**, **Apilar**,
   **Acumular**) y mirá **Efectos de estado**.
5. **Favorita y descanso:** con 2 usos que se recuperan al descansar, marcá la estrella, usala dos veces desde la barra y tocá
   **Descansé**.
6. **Catálogo:** como GM, en **Catálogo → Habilidades** creá una y marcá **Visible para jugadores**. Ana la toma con **Del
   catálogo**, y borrar la original no toca su copia.
7. **Oculta:** como GM, ocultá una habilidad. Ana no la ve; si el GM la usa, Ana ve el efecto como «Efecto», sin nombre.

Las pruebas automáticas están en `e2e/abilities.spec.ts`, con un canario que vigila que la habilidad oculta no llegue a Ana ni a Bruno.

Para las Mini-fichas, con la cuenta de Ana en la ficha de Lyra (el seed trae al **Lobo gris**, su compañero con la vida 12/20):

1. **Crear:** en **Mini-fichas** escribí «Chispa» y tocá **Crear**. Abrila: tiene Vida 10/10. Bajale una y poné **Duración → Rondas**, 2.
2. **Despedirse sola:** volvé a la ficha de Lyra y tocá **Pasó una ronda** dos veces: avisa «Terminó: Chispa.» y pasa a
   **Despedidas**, de donde la traés de vuelta.
3. **Tirar:** en la pantalla de Chispa, **Tirar Ataque**. Bruno ve «Chispa (de Lyra) · Tirar Ataque» en el registro.
4. **Costo propio:** creale una habilidad con un costo de 2 de Vida: **Usar** descuenta de la vida de Chispa y **Deshacer** la devuelve.
5. **Reasignar:** como GM, en la pantalla de Chispa elegí a Tork y tocá **Asignar a…**: Ana ya no la encuentra y Bruno sí.
6. **Catálogo:** como GM, en **Catálogo → Mini-fichas** creá un modelo y marcá **Visible para jugadores**. Ana lo **Invoca del
   catálogo** y recibe una copia; borrar el modelo no toca la copia.
7. **Oculto:** el campo **Instinto** del Lobo gris está oculto: Ana ve al lobo, pero ese campo nunca le llega. La «Sombra» suelta
   del GM y el modelo no público tampoco.

Las pruebas automáticas están en `e2e/minis.spec.ts`, con un canario que vigila que lo oculto de las mini-fichas no llegue a Ana ni a Bruno.
