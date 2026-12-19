# Auditoría del flujo de trabajo y la arquitectura (2026-12-18)

Es análisis y propuesta: no cambia código, CI, migraciones ni otros documentos. Cada dato dice de dónde sale, y al final está lo que no pude verificar.

## Resumen

**Veredicto.** La arquitectura está bien y conviene conservarla. El flujo sí quedó pesado, pero no donde más se nota: el exceso está en los planes muy detallados, en correr dos veces los e2e (pruebas en un navegador real) y en escribir lo mismo en varios documentos. La revisión con un segundo agente y los tests de permisos sí se pagan: encontraron fugas y errores reales.

**Lo más urgente es el respaldo: nunca corrió.** Las 46 corridas de «Respaldo diario» salieron en verde, pero las 46 se saltearon la copia porque faltan los dos secretos en GitHub. Hoy no hay respaldo automático de la nube, no funciona el anti-pausa y no se vacía la papelera.

### Cambios recomendados, por impacto

| # | Cambio | Esfuerzo | Riesgo |
|---|---|---|---|
| 1 | **Activar el respaldo** (cargás dos secretos) y hacer que falle en rojo si no copia | Chico | Bajo |
| 2 | **Cuidar los minutos de CI**: e2e completo una vez por semana o a pedido, no en cada PR y otra vez en `main`. Diciembre lleva unos 1 515 de ~2 000 minutos gratis | Chico | Bajo, si el test canario sigue en cada PR |
| 3 | **Flujo en tres tamaños** (chico / mediano / riesgoso), con plan detallado solo para lo riesgoso | Chico | Bajo |
| 4 | **Arreglar árbol y grafo** con una pieza que ya existe en el repo. En mi prueba, el árbol del GM pasó de 12 s a 0,03 s | Mediano | Medio: toca permisos y trae migración |
| 5 | **Ver los errores de producción**: hoy no hay pantalla de error ni aviso | Chico | Bajo |
| 6 | **DM invitados**: solo quien vos habilites puede crear mundos | Chico | Medio: trae migración |
| 7 | **Importar fichas** con un formato que arma la IA de cada jugador y la app revisa antes de guardar | Mediano | Medio |
| 8 | **Documentación**: corregir lo falso y quedarse con seis documentos vivos | Chico | Bajo |

### Decisiones que te tocan

1. **¿Cargás los dos secretos del respaldo esta semana?** Recomiendo que sí, antes de subir fichas reales. Son los pasos de la [guía FP](../guias/FP-publicacion.md), punto 6.
2. **¿Aceptás que los e2e completos dejen de correr en cada PR?** Recomiendo que sí: canario en cada PR y suite completa semanal o a pedido.
3. **¿Aceptás esperar unos 5 minutos de CI antes de mergear?** Recomiendo que sí: solo los trabajos rápidos, sin esperar los e2e.
4. **¿Fichas con archivo pegado primero y conexión directa (MCP) después?** Recomiendo ese orden: lo primero no cuesta nada y lo segundo lo reutiliza.
5. **¿La F13 (IA) queda después de las fichas y de los DM invitados?** Recomiendo que sí.

**Ya decidido por vos (2026-12-18):** DM invitados ahora; varios DM por mundo y copias propias para desconocidos, a futuro; las fichas vienen sobre todo de Obsidian y Notion; gratis ahora y pagar más adelante.

---

## 1. Flujo de trabajo

### Cuánto cuesta

| Dato | Valor | Fuente |
|---|---|---|
| PR mergeados | 79, del 25/10 al 19/12 (hora UTC) | `gh pr list` |
| Tamaño mediano | PR 1–45: 1 053 líneas; PR 46–79: 5 388 | suma de agregadas y borradas |
| PR de menos de 400 líneas (meta de `CODESTYLE.md` §10) | 12 de 79 | ídem |
| Tiempo mediano abierto | PR 1–45: 5 min; PR 46–79: 111 min | ídem; incluye esperas tuyas, no solo CI |
| Duración mediana del CI en verde | octubre 4 min; noviembre 18; diciembre 40 | `gh run list` |
| Planes y specs | 51 archivos, 136 839 palabras | `docs/superpowers/` |
| Guías | 31 archivos, 65 585 palabras | `docs/guias/` |
| Documentos principales | 10 archivos, 62 574 palabras | `docs/*.md` |
| Agentes | 335 subagentes clasificados: 135 implementadores y 197 revisores | registros locales de Claude Code |
| Texto generado | sesiones principales 8,6 M tokens; subagentes 8,2 M (revisores 2,9 M) | ídem, clasificación aproximada por el encargo |

En 18 PR medidos (53 a 76, sin los de documentación ni el de Next), por cada línea de `src` hay 0,93 líneas de test: 49 185 de código contra 45 638 de pruebas. Planes y specs son solo 5 648 líneas, pero son muy densas.

**Un caso claro de exceso:** la PWA (PR 76) sumó 115 líneas de código en `src` y unas 150 en `public`. Llevó 2 444 palabras de plan y spec, más 541 de guía. El [plan](../superpowers/plans/2026-12-17-f12d-pwa.md) ya dicta nombres de funciones, textos y casos de prueba: es casi escribir el cambio dos veces.

### Qué atrapó cada paso

| Paso | Problemas reales que encontró | Veredicto |
|---|---|---|
| **Revisor de cada tarea** | Lectura directa de fechas de otras partidas (`cc4f651`); un mensaje de error que filtraba datos entre mundos (F9a, tarea 5); eventos duplicados en misiones (`688e463`) | Conservar en permisos, datos y lógica |
| **Revisión final de la rama** | En F9a, un jugador ya no podía editar el pie de una imagen copiada, y faltaba un tope de tamaño; en mini-fichas, un compañero recibía tarjetas de más (`85dbf67`) | Conservar siempre; es la más rentable |
| **pgTAP** (tests de la base) | Ninguna falla en CI, porque se corren antes en local; varios arreglos nacieron ahí | Conservar |
| **Tipos, lint, unitarios** | Ninguna falla en CI | Conservar: ~4 minutos |
| **e2e** | 14 de los 18 fallos del CI. Al menos uno era un error real: exportar fallaba por permisos (`9e82b80`). Otros son intermitentes | Conservar menos y más estables |
| **Plan detallado** | Detecta choques entre tareas, pero las tablas de control previas que leí terminan casi siempre en «consistente» | Solo para lo riesgoso |
| **Guía por entrega** | Te sirve para aprender; repite specs, ROADMAP y DATA_MODEL | Una página, solo si cambia algo que usás |

**Los otros cuatro fallos del CI:** dos de formato (en uno, además, un puerto ocupado), uno al bajar tipografías y uno de red.

**Qué se escapó igual:** borrar una partida nombrada en una audiencia fallaba desde F1.5 y se arregló el 16/12 (PR 72), aunque una sesión ya lo había visto en F11b. El mismo error sigue pendiente en mapas, según ese PR. Otro caso: el respaldo en verde que no respalda.

### ¿Había sobreingeniería?

**En parte sí.** Los datos apoyan tu impresión en los planes, la documentación repetida y los e2e. **No la apoyan en la revisión ni en los tests de permisos.** Una app cuyo valor es guardar secretos necesita eso, y los errores encontrados lo muestran.

Las primeras 45 entregas iban con una spec general y PR de unas mil líneas. Desde la 46 se pasó a specs y planes propios con PR cinco veces más grandes. Achicar las entregas ayuda más que planificarlas mejor.

### El CI se está quedando sin minutos

- Los trabajos del CI suman **1 515 minutos en diciembre** y 1 183 en noviembre, redondeando cada trabajo al minuto. Los e2e son 1 222 de los de diciembre.
- GitHub Free da US$12 de cómputo por mes, unos **2 000 minutos** en Linux. Sin medio de pago, al agotarse **se bloquea** ([GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Eso también frenaría el respaldo.
- Cada PR de código cuesta unos 80 minutos: 40 en el PR y otros 40 en `main`. Quedan unos seis este mes, si no hay otros repos privados gastando.
- **Repartir los e2e en varias máquinas no ahorra.** El ROADMAP (E18) lo propone para esperar menos, pero se paga la suma y cada máquina repite ~3 minutos de preparación.

### Intermitentes

`inventory.spec.ts:193` falló dos veces en `main` (PR 70 y 76), incluso con su reintento. `sheets.spec.ts:410` y `themes.spec.ts:97` pasaron recién al segundo intento. El ROADMAP culpa a mini-fichas; en los registros que revisé no aparece.

### ¿Es razonable mergear sin esperar el CI?

**Sí para los e2e, no para los trabajos rápidos.** Tres motivos:

1. Vercel publica lo que llega a `main`. Mergear es publicar, no solo guardar.
2. La red posterior no está funcionando: `main` quedó en rojo con el PR 76 y se mergearon tres más (77, 78 y 79). Las corridas de `main` del 77 y el 78 se cancelaron al entrar el siguiente.
3. El costo es chico: App y base tardan unos 4 y 3 minutos, y corren a la vez.

Esos tres PR no tocaban la app publicada, así que no hubo daño. Como regla general, es frágil.

### Flujo propuesto

| | **Chico** | **Mediano** | **Riesgoso** |
|---|---|---|---|
| **Qué es** | Texto, estilo, un arreglo puntual, documentación | Pantalla o función nueva sin tocar permisos | Permisos, migraciones, borrado, importación, login |
| **Diseño** | Una frase en el chat | Hasta 5 preguntas y media página en el PR | Spec corta, aprobada por vos |
| **Plan** | No | Lista de 3 a 6 pasos, sin archivo | Archivo de hasta una página: riesgos, orden y cómo volver atrás |
| **Quién** | Una sesión | Una sesión | Implementador y revisor distinto |
| **Revisión** | Leer el diff | Una al final | Una de la base y una final |
| **Pruebas** | Formato, lint, tipos, unitarios | Lo mismo, build y el e2e tocado | Lo mismo, pgTAP, canario y prueba entre mundos |
| **Merge** | CI rápido en verde | CI rápido en verde | CI rápido y canario en verde; tu OK si hay `db push` |
| **Documentos** | Nada, salvo que algo quede falso | Una línea en ROADMAP y el documento afectado | Lo mismo, y PERMISSIONS o DATA_MODEL |

Reglas que lo sostienen:

- **Un PR, una idea.** Meta de 1 500 líneas sin contar tipos generados. Si una migración se puede separar, va primero.
- **Migración antes que código.** La migración debe funcionar con la versión vieja de la app: se sube a la nube, se comprueba y recién ahí se mergea.
- **`main` en rojo frena todo** hasta arreglarlo o marcar el test como intermitente con su tarea.
- **Un test nuevo cubre un riesgo.** Hoy hay 137 e2e; mantener pocos recorridos y pasar el resto a pruebas más baratas.
- **`pnpm verificar`** vale la pena en versión mínima: hoy `pnpm check` no incluye formato ni build. La base aparte ya existe en `scripts/rendimiento/entorno.mjs` y me arrancó en 44 segundos.
- **Orquestador:** útil para varias entregas independientes. Con una sola, alcanza una sesión directa.

---

## 2. Arquitectura

### Lo que se sostiene

- **Los permisos viven en la base.** Las 70 tablas tienen RLS (reglas por fila) activa; hay 101 políticas. Las 382 funciones con permisos elevados fijan su `search_path`, como pide `CODESTYLE.md`.
- **No hay clave secreta de servidor en la app.** `src/server/admin/` no existe, y la decisión está explicada en `STRUCTURE.md:377`.
- **Los motores son puros.** `src/engines` no importa React, Next ni Supabase, y exige 95 % de cobertura (`vitest.config.ts`).
- **Los tests de permisos son amplios:** 106 archivos pgTAP; 34 mencionan casos con alguien ajeno al mundo.

### Complejidad que no se paga

- **457 funciones distintas en 119 migraciones (31 472 líneas).** Saber cómo es hoy una función obliga a buscar su última versión: `can_read_asset` se definió 8 veces y `get_world_tree`, 5. No recomiendo reescribirlas. Alcanza con generar un volcado del esquema para leer.
- **Áreas grandes de uso exclusivo tuyo:** mazmorras tiene unas 10 000 líneas entre componentes y lógica; el combate, unas 5 000. Ya están hechas y aisladas: dejarlas quietas cuesta poco. No les sumaría nada hasta usarlas en la mesa.
- **Reglas escritas que nadie aplica:** ver el punto 6.

### Dónde falta estructura

- **Errores silenciosos.** En `src/server` hay 87 lecturas con la forma `const { data } = await`, sin mirar el error. `getWorldTree` es una (`src/server/queries/pages.ts:33`): si la base corta por tiempo, la página recibe un árbol vacío sin aviso.
- **No hay `error.tsx`** ni `global-error.tsx` en toda la app.
- **Las capas no se vigilan.** ESLint no tiene la regla de capas que describe `STRUCTURE.md:180`. Hay dos cruces: `src/lib/dungeons/player-view.ts:1` importa un componente y `src/lib/quests/proposal.ts:2`, un tipo del servidor.
- **El árbol se pide dos veces por página,** en `layout.tsx:70` y `p/[pageId]/page.tsx:206`, sin `cache()`.

### Rendimiento: causa comprobada

Repetí el mundo de 10 000 páginas en un Supabase descartable, ya borrado. Para el GM:

| Pieza | Tiempo |
|---|---|
| `get_world_tree` completa | 12 041 ms |
| · `can_see()` en cada fila | 3 474 ms |
| · `acts_as_gm()`, dos veces por fila | 6 938 ms |
| · `known_by_active()` en cada fila | 1 745 ms |
| La misma regla con `viewer_scope` + `scope_sees` | **2 ms** |

**El ROADMAP va por buen camino, pero está incompleto.** `can_see()` no es lo más caro para el GM: lo es `acts_as_gm()`. Si se arregla solo lo primero, el árbol seguiría tardando más de 8 segundos.

**La solución ya está en el repo.** `20261027160000_search.sql:83` calcula una vez qué puede ver la persona y compara filas sin volver a llamar. Por eso la búsqueda es rápida. Nunca se aplicó al árbol ni al grafo.

Hice un prototipo de las dos funciones en la base descartable:

| | Antes | Prototipo |
|---|---|---|
| Árbol, GM | 12 041 ms | 28–33 ms |
| Árbol, jugador | 5 479 ms | 26–32 ms |
| Grafo entero, GM | 16 167 ms | 191 ms |
| Grafo entero, jugador | 10 085 ms | 150 ms |
| Grafo centrado a 2 saltos, GM | 3 862 ms | 214 ms |
| Grafo centrado a 2 saltos, jugador | 3 102 ms | 151 ms |

El árbol devolvió las mismas filas para el GM, el jugador y «Ver como…», con páginas públicas, parciales, privadas y de otra partida. El grafo dio un resultado idéntico para el GM y el jugador. El orden de filas del árbol no lo comparé. Es un experimento: falta la migración revisada con sus tests.

**Hay otro límite que el arreglo no resuelve.** La API corta en 1 000 filas (`supabase/config.toml:18`): para el jugador, el árbol devolvió 1 000 de 8 764. Con más de mil páginas visibles faltarían ramas sin aviso. Hay que devolver el árbol como un solo JSON o pedirlo por partes.

**¿Es urgente?** Menos de lo que dice el ROADMAP. El 17/12 la nube tenía [13 páginas](../guias/F12c-restaurar.md). Conviene hacerlo porque es acotado y la causa está clara, pero después del respaldo.

---

## 3. Varios DM

### Cada DM con su mundo

Lo probé con un segundo DM y un jugador nuevos, usando la API:

| Prueba | Resultado |
|---|---|
| Registrarse, crear mundo, campaña, partida e invitación | ✔ Funciona |
| Que un jugador se una y reciba su ficha | ✔ Funciona |
| Leer el mundo del primer DM (67 tablas, con el DM y con el jugador) | ✔ Cero filas. Solo 11 tablas tenían datos para filtrar |
| Pedir árbol, grafo, búsqueda, página, bloques y exportación ajenos | ✔ Vacío o denegado |
| Renombrar una página, borrar el mundo, agregarse como miembro o crear páginas | ✔ Sin efecto o denegado |
| Subir un archivo a la carpeta del otro mundo | ✔ Denegado |
| Crear 25 mundos seguidos | ✘ Lo permite, sin tope |
| Borrar la cuenta de un DM con mundos | ✘ Falla (`worlds.owner_id … on delete restrict`) |
| Borrar un mundo definitivamente | ✘ Sus archivos quedan en Storage |

**El aislamiento ya está bien.** Las otras 56 tablas estaban vacías en mi prueba, así que ahí me apoyo en las políticas y los pgTAP.

**Lo que falta para DM invitados:**

1. **Habilitación.** La política `worlds_insert_own` (`20261025170119_worlds_campaigns_characters.sql:221`) solo pide figurar como dueño del mundo. Ninguna migración posterior la limita. La interfaz tampoco: el panel muestra «Crear mundo» a todos, y `mundos/nuevo` y `createWorld` solo piden sesión. Cualquiera con Google puede crear mundos. Falta una lista de habilitados que revise la base, no solo esconder el botón. Los jugadores siguen entrando con invitación.
2. **Topes.** No hay límite por mundo. Todos comparten 1 GB de archivos y 500 MB de base. Empezar con un número visible de uso y un tope de mundos por DM.
3. **Archivos huérfanos.** Al borrar un mundo hay que borrar también su carpeta.
4. **Respaldo mezclado.** Es uno solo para todos. Sirve ante una catástrofe, pero no para devolverle su mundo a un DM. El ZIP separa los mundos, pero todavía no se puede volver a cargar.
5. **Privacidad.** Como dueño del proyecto podés leer todo desde el panel de Supabase. Conviene decírselo a los DM.
6. **Borrado de cuenta.** Definir qué pasa con los mundos. Con pocos invitados alcanza un procedimiento manual.

### Varios DM en un mismo mundo (a futuro)

Hoy es imposible a propósito: el índice `world_members_one_gm` lo impide, y lo comprobé. La base ayuda, porque casi todos los permisos preguntan «¿es GM de este mundo?» y no «¿es el dueño?».

Faltaría definir quién puede borrar el mundo o quitar a otro DM, cómo invitar y qué pasa si dos editan a la vez. También hay que revisar los avisos. Es un cambio riesgoso, para más adelante.

**Qué no cerrar hoy:**

- En permisos nuevos, seguir preguntando por el rol (`my_gm_world_ids`, `acts_as_gm`). Usar `owner_id` solo para acciones del dueño, como borrar el mundo.
- No escribir código que suponga «el GM» como una única persona: avisos, autoría y preferencias van por usuario.
- La lista de DM invitados debe decir «puede crear mundos», no «es DM». Son permisos distintos.
- En la ficha importada y en las propuestas de una IA, guardar quién aprobó cada cambio.

No hace falta crear tablas ni roles desde ahora.

### DM desconocidos con su propia copia (a futuro)

Es la mejor salida para no administrar datos ajenos. Cada copia usa su propio Supabase y su propio Vercel, así que sus límites y respaldos también son propios.

**Revisión antes de abrir el repo:**

| Punto | Qué encontré hoy | Qué falta |
|---|---|---|
| **Secretos en el historial** | Busqué en los 546 commits claves de Supabase, Google, GitHub y `age`, tokens y conexiones con contraseña: cero coincidencias | Repetirlo con una herramienta dedicada. Mi búsqueda solo reconoce formatos conocidos |
| **Datos privados** | No aparecieron imágenes, audios ni volcados en el historial. Pero el plan de la Base (`2026-11-01-fichas-modulares-base.md:533`) tiene algunos números de la ficha de Lunaria, contra la regla del proyecto | Decidir si importa. Borrarlo del archivo no lo saca del historial |
| **Datos personales** | Todos los commits llevan tu Gmail; los documentos muestran rutas de tu PC | Usar el correo privado de GitHub desde ahora |
| **Respaldos** | Se guardarían como archivos de Actions | Moverlos antes a un repo privado aparte: en uno público los podría bajar otra gente, aunque estén cifrados |
| **Registros de Actions** | Pasan a ser públicos | Revisarlos o borrarlos |
| **Licencia** | No hay `LICENSE` | Elegir una, y revisar las de íconos y tipografías |
| **Instalación propia** | La guía FP mezcla tu caso con los pasos generales | Guía desde cero, probada en cuentas nuevas, con actualización y respaldo |
| **Permisos** | El aislamiento pasó mis pruebas. `anon` puede ejecutar 16 funciones internas; no encontré una fuga, pero sobran | Quitar esos permisos y hacer una revisión de seguridad completa |

**Recomendación:** publicar en un **repo nuevo con un solo commit inicial**. Evita arrastrar tu correo, los números de Lunaria y los registros. El actual queda privado, con su historial y sus respaldos. El costo es mantener los dos al día.

Un repo público tendría CI gratis y protección de ramas, dos límites que hoy molestan.

`SPECS.md` §8 y A-01 siguen excluyendo este rumbo. Propongo este texto: «DM invitados, cada uno con su mundo; sin registro abierto de DM ni planes de pago».

---

## 4. Fichas de los jugadores

### Qué ya existe

Todo lo necesario para jugar: moldes por mundo, campos, fórmulas, recursos, inventario, efectos, habilidades, mini-fichas y edición por el jugador. La ficha se crea al unirse ([guía](../guias/FM-fichas-modulares.md)). Las 119 migraciones están en la nube, según verificó el orquestador.

### Qué falta o bloquea

- **El respaldo.** No cargaría fichas reales antes de ver una copia hecha y abierta.
- **No hay importador.** La única importación actual es el CSV de colecciones.
- **No se puede preparar un personaje y asignarlo después.** Al unirse solo se puede elegir un personaje que ya sea tuyo, y no encontré en la app cómo cambiar el jugador de un personaje.
- **Lista del GM:** muestra valores sin efectos. Molesta, pero no bloquea.

### Tres caminos, en este orden

Marcaste cargar las reales y que los jugadores las creen. Lo segundo ya funciona; lo primero se puede hacer así:

| | **A. A mano** | **B. La IA llena un formato y el jugador lo pega** | **C. La IA se conecta (MCP)** |
|---|---|---|---|
| **Qué hay que construir** | Nada | Formato, validación, vista previa y guardado | Todo lo de B, más servidor, conexión, permisos y revisión |
| **Con qué IA sirve** | Ninguna | Cualquiera que lea un texto | Claude, incluido el plan gratis con **una** conexión propia. En ChatGPT, solo Business, Enterprise y Edu, en la web |
| **Obsidian o Notion** | Copiar campo por campo | Pegar la nota o subirla a la IA | La IA necesita además acceso a esas notas |
| **Costo para vos** | Cero | Cero | Cero en servicios: Supabase incluye el acceso para MCP en el plan gratis. Suma uso de Vercel |
| **Riesgo** | Errores de tipeo | Bajo: la IA nunca toca la base y el jugador revisa | Más alto: una IA actúa con la cuenta del jugador |
| **Esfuerzo** | Solo tiempo | Mediano | Grande |

Fuentes: [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt-beta) y [Supabase](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication).

**Recomendación: A con una ficha, después B, y C más adelante.** B ya cumple lo que pediste con cualquier IA, en dos pasos de copiar y pegar. C ahorra esos pasos, pero hoy deja afuera a quien use ChatGPT personal.

**Orden concreto:**

1. Activar el respaldo.
2. Ajustar el molde con una ficha real.
3. **Cada jugador se une primero.** Así la ficha nace con su dueño.
4. Cargar esa ficha a mano y usarla en una sesión. Lo que cueste define el formato.
5. Construir B.

### Seguridad de B y C

- El texto de una IA es dato dudoso: se valida todo, con topes de tamaño.
- Se escribe solo en la ficha propia y con las funciones que ya existen. Nunca se puede marcar algo como oculto o público.
- Vista previa obligatoria: qué entra, qué no se reconoció y qué se pisa. Se guarda todo junto o nada.
- **Cuidado especial en C.** El permiso de Supabase para una IA aplica las mismas reglas que el usuario. Solo con eso, la IA podría escribir directo en todo lo que el jugador puede cambiar. La regla «la IA solo propone» (AI-03) necesita que la base distinga esas conexiones y les bloquee la escritura directa. Esto lo deduzco de la documentación; no lo probé.

### Qué adelantar de F13

- **Para B, casi nada:** las instrucciones para la IA (parte de AI-07) y la idea de revisar antes de guardar (parte de AI-03 y AI-04), solo para la ficha.
- **Para C:** la conexión y su revocación (AI-02), leer solo el molde y la ficha propia (parte de AI-01), propuestas (AI-03 y AI-04), topes (AI-05) y auditoría (AI-06).
- **Se queda en F13:** leer toda la wiki, propuestas del GM, solicitudes de conocimiento y exportar a Obsidian (AI-08).

El formato y la vista previa de B se reutilizan en C.

### Preguntas para el diseño

Para responder de a una cuando se abra esa entrega. Mi sugerencia va entre paréntesis.

1. ¿Qué IA usa cada jugador, y con qué plan? (Define cuándo vale la pena C.)
2. ¿Me compartís una ficha de Obsidian y una de Notion, fuera del repo? (Sí: sin ejemplos reales el formato sale mal.)
3. ¿Qué se importa primero? (Identidad, stats, recursos y trasfondo; después objetos y habilidades.)
4. ¿Qué pasa con un dato que no está en el molde? (El jugador elige: campo propio, Notas o descartar.)
5. Si el campo ya tiene un valor, ¿se pisa? (Solo si el jugador lo marca.)
6. ¿El GM tiene que aprobar? (No: recibe un aviso, como en AI-04.)
7. ¿Se puede importar de nuevo para actualizar? (En la primera versión, no.)
8. ¿Y las imágenes? (Se suben a mano.)
9. ¿Se puede deshacer la importación entera? (Sí, es condición para usarla con fichas reales.)

---

## 5. Producción real

### Límites actuales

| | Gratis | Qué pasa |
|---|---|---|
| **Vercel: uso** | Solo personal o no comercial ([términos, §4](https://vercel.com/legal/terms)) | Cobrar a los DM obligaría a cambiar de plan. Las donaciones no están aclaradas |
| **Vercel: consumo** | 100 GB, 1 M de invocaciones y 4 h de CPU por mes ([plan](https://vercel.com/docs/plans/hobby)) | Puede pausar el sitio. Suele haber que esperar 30 días ([uso justo](https://vercel.com/docs/limits/fair-use-guidelines)) |
| **Vercel: registros** | 1 hora | Un error de anoche ya no se ve |
| **Supabase: base** | 500 MB ([precios](https://supabase.com/pricing)) | Pasarse puede traer una restricción; el modo de solo lectura depende del disco ([detalle](https://supabase.com/docs/guides/platform/database-size)) |
| **Supabase: archivos** | 1 GB, 50 MB por archivo | Compartido entre todos los mundos |
| **Supabase: tráfico** | 5 GB por mes, más 5 GB desde caché | Mapas y audio son lo que más gasta |
| **Supabase: pausa** | Con poca actividad durante 7 días | Se puede recuperar hasta 1 año después ([pausa](https://supabase.com/docs/guides/platform/free-project-pausing)) |
| **Supabase: respaldos** | No incluidos | La copia propia es la única, y nunca incluye los archivos ([respaldos](https://supabase.com/docs/guides/platform/backups)) |

### Qué separa lo actual de algo serio

| Tema | Hoy | Falta | ¿Gratis? |
|---|---|---|---|
| **Respaldo** | 46 de 46 corridas sin copiar; la lista de secretos está vacía | Dos secretos, fallar en rojo y abrir una copia con tu llave real | Sí |
| **Archivos** | Fuera del respaldo diario | Bajar el ZIP una vez por mes | Sí |
| **Restaurar** | Probado el 17/12 con llave de prueba; no se abrió la web contra esa base | Un ensayo completo en un proyecto nuevo | Sí: permite 2 proyectos activos |
| **Entornos** | Local y producción | Confirmar a qué base apuntan las vistas previas de Vercel. Si es la real, cambiarlo | Sí |
| **Migraciones** | A mano, con respaldo previo y `--dry-run` | Orden «migración, comprobar, merge» | Sí |
| **Errores** | Sin pantalla, aviso ni historial | `error.tsx`, registro de errores y Sentry opcional (1 usuario, 5 000 errores por mes, [precios](https://sentry.io/pricing/)) | Sí; si pide tarjeta, no usarlo |
| **Login** | Google | Confirmar que la app no siga «En prueba» ([Google](https://support.google.com/cloud/answer/15549945)) | Sí |
| **Protección de `main`** | No disponible en repo privado gratis (GitHub responde 403) | Disciplina, o repo público | Sí, si es público |
| **Rendimiento** | Bien con pocas páginas | El arreglo del punto 2 | Sí |

### Qué pagar primero, y cuándo

Por ahora, nada. Los precios son de las páginas oficiales al 18/12/2026, sin impuestos. Los umbrales son criterio mío, para tener margen.

| Orden | Qué | Costo | Qué resuelve | Cuándo conviene |
|---|---|---|---|---|
| 1 | **Supabase Pro** ([precios](https://supabase.com/pricing)) | Desde US$25 por mes, con un proyecto chico incluido | Sin pausa, 7 días de respaldos de la base, 100 GB de archivos y 250 GB de tráfico | Otros DM dependen de la wiki cada semana, los archivos pasan 700 MB o la base pasa 350 MB |
| 2 | **Segundo proyecto en Supabase**, para probar ([cómputo](https://supabase.com/docs/guides/platform/manage-your-usage/compute)) | Unos US$10 por mes más | Probar migraciones sin tocar la real | Ya tenés Pro y hay DM que no toleran cortes. Antes alcanza la base local |
| 3 | **Vercel Pro** ([precios](https://vercel.com/pricing)) | US$20 por mes por desarrollador | Más consumo y uso comercial | Se llega al límite, o se cobra por la wiki |

**Empezaría por Supabase** porque ahí están los datos. El tope de gasto viene activado en Pro: conviene dejarlo así. Ni con Pro el respaldo incluye los archivos, así que la copia propia sigue haciendo falta.

Pagar requiere una tarjeta: es una decisión tuya, y ninguna sesión debe registrarla.

---

## 6. Documentación para otro dev

### Qué está mal hoy

| Dónde | Problema |
|---|---|
| `README.md` | Dice «F0 completa», «Siguiente: F1» y que publicar queda para después |
| `docs/STRUCTURE.md` | Nombra shadcn/Radix, dnd-kit, TanStack Query/Table/Virtual: ninguno está en `package.json` |
| `docs/STRUCTURE.md`, ADR-010 | Archivo, horario y secreto del respaldo no coinciden con `respaldo.yml` |
| `docs/CODESTYLE.md` | Pide Husky, Testing Library, `jsx-a11y` estricto, reglas de capas y `tests/e2e/`; no existen así. También dice que `main` está protegida |
| `docs/CODESTYLE.md` §10 y `ORQUESTADOR.md` | Ramas `feat/…` contra `claude/…` |
| `docs/ORQUESTADOR.md` | «Mergear cuando el CI termine y el usuario lo diga» contra «mergear sin esperar el CI» |
| `docs/ROADMAP.md` D11 | Pide activar auto-merge, que el repo actual no permite |
| `docs/ROADMAP.md` D12 | Duda de migraciones que ya están en la nube |
| `docs/guias/FP-publicacion.md` | Los siete pasos figuran pendientes, aunque la web está publicada |
| `docs/QUESTIONS.md` | Q-01 a Q-03 siguen abiertas con misiones ya hechas |
| `docs/SPECS.md` | Última edición el 02/11; A-01 excluye el objetivo nuevo |

Además, el orden de lectura sugerido (LEARNING, SPECS, PERMISSIONS y ROADMAP) suma 28 294 palabras: demasiado para alguien que recién llega.

### Estructura mínima

| Documento | Para qué | Cuándo se toca |
|---|---|---|
| `README.md` | Qué es, estado y cómo arrancar en 15 minutos | Si cambia el arranque |
| `docs/STRUCTURE.md` | Mapa del código y decisiones, solo lo que existe | Cambio de arquitectura |
| `docs/PERMISSIONS.md` | Reglas de secretos | Cambio de permisos |
| `docs/DATA_MODEL.md` | Conceptos de datos; el detalle, en un esquema generado | Migración |
| `docs/CODESTYLE.md` | Reglas que se cumplen, pruebas y el flujo del punto 1 | Cambio de flujo |
| `docs/ROADMAP.md` | Pendientes primero; lo hecho en una línea con su PR | Cada entrega |

- **`SPECS` y `QUESTIONS`:** quedan como referencia; se tocan cuando cambia una decisión.
- **Guías:** conservar las de uso real, como publicar, restaurar y fichas. Las demás pasan a histórico.
- **`superpowers/`:** histórico, sin mantener. No borrarlo: explica por qué se decidió cada cosa.
- **`ORQUESTADOR.md`:** dejar solo rol y cola. Las reglas viven en `CODESTYLE.md`, una sola vez.

---

## Lo que no pude verificar

- Cómo está configurado Vercel: variables, vistas previas y consumo.
- Cuánto usan hoy la base y los archivos de la nube.
- Si alguna vez hiciste un respaldo manual. Vi el procedimiento, no revisé tu carpeta.
- Si Google sigue «En prueba» y si el registro por email está apagado.
- Si Supabase o Sentry piden tarjeta: sus páginas no lo aclaran.
- El gasto exacto de Actions. Es mi suma por trabajo; la factura puede incluir otros repos.
- La causa exacta de cada e2e fallido. Solo confirmé el arreglo de exportar.
- Diez personas a la vez, y los tiempos reales en Vercel.

---

## Cola propuesta

Reemplaza la de `docs/ORQUESTADOR.md`. La columna «Tamaño» usa el flujo del punto 1.

| # | Entrega | Tamaño |
|---|---|---|
| 0 | **Respaldo que respalda:** secretos (vos), fallar en rojo si faltan y abrir una copia con tu llave real | Chico |
| 1 | **CI y flujo:** e2e completo semanal o a pedido, canario por PR, `pnpm verificar` mínimo y arreglo de los tres intermitentes | Mediano |
| 2 | **Documentos al día:** corregir la tabla del punto 6 y dejar el flujo en un solo lugar | Chico |
| 3 | **Primera ficha real:** molde ajustado, jugador unido y una sesión de prueba | Chico, con vos |
| 4 | **Errores visibles:** pantalla de error, registro y dejar de ignorar fallos en las lecturas principales | Mediano |
| 5 | **Árbol y grafo rápidos:** con `viewer_scope`, sin el corte de 1 000 filas y una sola lectura por página | Riesgoso |
| 6 | **Importar ficha** (camino B) con el formato que llena cualquier IA, vista previa y deshacer. Empieza por las nueve preguntas del punto 4 | Riesgoso |
| 7 | **DM invitados:** lista de habilitados, tope de mundos, uso visible y borrado de archivos huérfanos | Riesgoso |
| 8 | **Restaurar un mundo desde su ZIP,** antes de sumar varios DM | Riesgoso |
| 9 | **Accesibilidad** de ficha, dados, diario y lectura en el celular | Mediano |
| 10 | **Error pendiente en mapas** al borrar una partida nombrada en una audiencia. Necesita tu permiso, porque `maps` es intocable | Riesgoso |
| 11 | **F13, primera parte** (camino C): conectar una IA por MCP para leer el molde y proponer cambios en la ficha propia | Riesgoso |
| — | **Según lo que pida la mesa:** plantillas, Obsidian, dados extra, audio para todos y simulador 2b/3/4 | — |
| — | **Más adelante:** varios DM por mundo | Riesgoso |
| — | **Más adelante:** repo público nuevo, con la revisión de seguridad del punto 3 | Riesgoso |
