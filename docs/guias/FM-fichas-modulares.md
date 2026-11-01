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
| 2. Inventario | Objetos, catálogo del mundo, panel lateral, economía y espacios de equipo | Pendiente |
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
