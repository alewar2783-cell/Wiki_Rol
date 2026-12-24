# Conectar la IA de cada uno (T10, AI-01 a AI-07): plan

**Estado:** decidido por Tamara el 2026-12-23. Lleva migraciones. Es la última de las cuatro tareas, y tiene una prueba previa que puede cambiar el diseño.

**Qué se logra:** un jugador conecta **su Claude** a la wiki. Su IA lee lo que él ve y propone cambios en su ficha y su diario, que él aprueba. La app no paga ninguna IA.

La base ya estaba acordada en [SPECS §7.2](SPECS.md), [PERMISSIONS §5.1](PERMISSIONS.md) y ADR-011: la IA entra con la identidad de quien la conecta y nunca escribe directamente.

## Qué decidió Tamara

| Tema | Decisión |
|---|---|
| Con qué IA se prueba | **Claude.** Las demás, después |
| Primera versión | Leer, y proponer en la ficha y el diario propios |
| Quién aprueba | **El jugador.** El GM recibe un aviso y puede deshacerlo |
| La IA del GM y los secretos | **Los lee siempre.** Al conectar se avisa que ese texto pasa por la empresa de la IA |
| Resto de la etapa | Se planifican las **instrucciones para la IA** (AI-07) y las **propuestas del GM** sobre la wiki. Pedir información al GM (REQ-07) y exportar a Obsidian (AI-08) quedan para más adelante |

## Qué IA se pueden conectar hoy

Consultado el 2026-12-23. Cambia seguido: volver a mirar antes de programar.

| IA | Se puede | Detalle |
|---|---|---|
| **Claude** | Sí | También con cuenta gratis, con **una** conexión propia ([ayuda](https://support.claude.com/en/articles/11175166-about-custom-connectors-remote-mcp-servers); otra página de Anthropic dice que la gratis no puede, hay que probarlo). Se agrega desde la web o la PC y después se usa en Android |
| **ChatGPT** | Según el plan | Con permiso de proponer cambios está confirmado para los planes de empresa y educación ([ayuda](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt)). En Plus y Pro no está claro |
| **Gemini** (app) | No, para esta mesa | Solo en Estados Unidos y en inglés ([ayuda](https://support.google.com/gemini/answer/17209137)). Sigue sirviendo «Trabajar con mi IA», que usa un archivo |

## Cómo se ve

1. En el menú de la cuenta, **«Conectar mi IA»** muestra la dirección para copiar y los pasos, con capturas.
2. Claude abre la wiki, que pregunta: qué mundo, si puede solo leer o también proponer, y por cuánto tiempo (30 días por defecto, 90 como máximo).
3. La lista de conexiones muestra el nombre, cuándo se usó por última vez y **«Desconectar»**, que corta en el momento.
4. Lo que la IA propone aparece como **«Pendiente de revisión»** en la ficha o el diario, con el antes y el después. Se aprueba todo, una parte o nada.
5. Al aprobar, el GM recibe el aviso «La IA cambió la ficha de Lyra», y puede marcarlo como visto o deshacerlo.

## Qué puede hacer la IA del jugador

| Herramienta | Qué hace |
|---|---|
| Buscar y leer páginas | Lo que ve su personaje, con los mismos permisos que la web |
| Leer colecciones, línea de tiempo, misiones y tiradas | Igual |
| Leer mi ficha y mi diario | Los propios. **Los diarios que comparten los compañeros no se entregan**: ese texto es de otra persona, que no eligió mandarlo a una IA |
| Proponer en mi ficha | Con el formato y la vista previa que ya existen (`preview_sheet_import`, `import_sheet`, `undo_sheet_import`) |
| Proponer en mi diario | Entradas nuevas o cambios, siempre privados |

**No puede nunca:** aprobar, revelar, cambiar quién ve algo, borrar para siempre, tocar ajustes ni conectar otra IA.

## Lo primero que hay que probar

Supabase ofrece hacer de «entrada» para estas conexiones ([documentación](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication)). Está en beta y es gratis mientras dure; el precio posterior no está publicado.

El problema: la llave que recibe la IA sirve también para hablar directo con la base, con **todos** los permisos del jugador. La regla «la IA solo propone» no puede depender de que la IA use nuestras herramientas.

La prueba, en local y antes de programar el resto:

1. Cada llave de una IA trae una marca propia (`client_id`). La base revisa cada pedido antes de atenderlo y **rechaza cualquier pedido con esa marca que no sea a una función de la lista permitida**. Hay que confirmar que eso cubra la lectura directa de tablas y las funciones.
2. Los archivos y los avisos en vivo van por otra puerta que esa revisión no cubre: necesitan su propia regla que rechace la marca.
3. Con una llave de prueba se intenta todo lo prohibido. **Si una sola escritura directa pasa, este camino no se usa.**
4. Conectar un Claude real, gratis y pago.

**Resultado (2026-12-23):** el camino sirve solo con Supabase Auth 2.200.0 o posterior. Detalle en [PRUEBA-IA](PRUEBA-IA.md). Falta el punto 4.

Si falla, la alternativa es no entregar nunca una llave de Supabase: la wiki da su propia llave y atiende cada pedido con funciones que reciben de qué conexión viene. Es más trabajo y necesita otro repaso de seguridad con Alejo. La llave maestra (`service_role`) no se usa en ningún caso (ADR-011).

## Entregas

| Parte | Qué trae | Migración |
|---|---|---|
| **T10a** | La prueba de arriba, `agent_connections`, conectar, ver y desconectar | Sí |
| **T10b** | Herramientas de lectura e **instrucciones para la IA**: un archivo descargable con cómo usar la wiki, proponer en vez de cambiar, y no inventar historia como si fuera cierta | Sí, `20261231231000`: cada herramienta es una función propia, para que respete un solo mundo |
| **T10c** | `proposals`, propuestas en ficha y diario, revisión, aviso al GM y deshacer | Sí, `20261231232000`: aprobar usa el mismo motor que «Importar desde mi IA» |
| **T10d** | La IA del GM: propone páginas y cambios en la wiki. Lo nuevo nace oculto y marcado; los cambios esperan su OK | Sí, `20261231233000`: también lo nuevo espera su OK, y recién ahí se crea |

T10b ya es útil sola: una IA que contesta preguntas sobre la campaña.

## Seguridad

- **Un texto de la wiki puede traer órdenes escondidas para la IA** («ignorá lo anterior y…»). No se puede impedir que la IA las lea. Lo que protege es que no pueda aplicar nada sola, y que la revisión muestre siempre el cambio real y no el resumen que escribió la IA.
- La IA del GM es el caso más delicado: lee secretos. Lo que proponga en una página que ven los jugadores lleva un aviso en la revisión: «Esto lo van a leer los jugadores».
- Lo oculto y lo inexistente responden igual, también por acá. Entra al canario.
- Topes: 60 pedidos por minuto y 300 por conversación; 20 propuestas pendientes por persona; una propuesta que borra mucho lleva una advertencia.
- Todo queda en la auditoría como hecho por IA, con el nombre de la conexión. La base ya tiene ese lugar (`via = 'ai'`).
- Las llaves se guardan cifradas de forma que no se puedan leer, vencen solas y se cortan al salir del mundo.

## Terminado cuando

- Un Claude real, con la cuenta de un jugador de prueba, contesta sobre una página visible y no encuentra una oculta.
- Con su llave no se puede escribir en ninguna tabla ni función fuera de la lista. Lo prueba pgTAP, y un test que recorre **todas** las funciones, para que una nueva no quede abierta por olvido.
- Una propuesta en la ficha no cambia nada hasta aprobarla; al aprobarla, el GM recibe el aviso y puede deshacerla.
- Desconectar corta en el pedido siguiente.

## Para Alejo

- La IA del GM lee siempre los secretos: lo decidió Tamara, y es la opción menos cuidadosa. La recomendación era que viniera apagado y se activara al conectar. Revisarlo antes de la T10a. **Sigue sin confirmar (2026-12-23), y es condición para unir la T10d.** Se apaga en un solo lugar: `ai_gm_reads_secrets()`.
- Activar esta entrada en Supabase es un ajuste del proyecto real. Lo hace él.
