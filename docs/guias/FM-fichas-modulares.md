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
| 3. Efectos | Modificadores numéricos del equipo con desglose; el resto queda como texto visible | Pendiente |
| 4. Habilidades y magia | Categorías, hechizos, costos y botón **Usar** | Pendiente |
| 5. Mini-fichas | Invocaciones y objetos con stats propias, como fichas compactas | Pendiente |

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
  rarezas, una opción por línea. **Agregar tabla de objetos** suma la tabla a un molde que no la tenga.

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
