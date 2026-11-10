# QUESTIONS — Decisiones abiertas

> Cada pregunta tiene una **propuesta por defecto** (lo que se asume en el resto de la documentación, marcado con ❓).
> Al responder, se mueve la decisión a la sección "Resueltas" y se actualizan los documentos afectados.
> 🔴 = bloquea el inicio (F0–F2) · 🟡 = bloquea una fase posterior · 🟢 = detalle

---

## Abiertas

### X. Expansiones (seguimiento)

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| X-07 | Expansiones que **cambian** información (futuro): ¿qué tipo de cambios imaginas? (reemplazar un texto/panel de una página, cambiar una estadística de una criatura, ocultar algo del juego base…) | Reemplazar o añadir bloques y valores de propiedades de páginas existentes mientras la expansión está activa. | 🟢 |

### Q. Misiones / eventos predeterminados (nuevas, a partir de T-04)

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| Q-01 | ¿Los jugadores ven las misiones como un **diario de misiones** (lista con estado: disponible, en curso, completada, fallida)? | Sí, pero cada misión nace oculta y la revelas tú cuando el grupo se entera de ella. | 🟡 |
| Q-02 | ¿Las misiones pueden **depender** unas de otras ("B solo aparece si A se completó")? ¿Lo controla la app automáticamente o tú a mano? | Se pueden anotar requisitos y enlazar misiones, pero el cambio de estado lo haces tú a mano (sin automatismos en v1). | 🟡 |
| Q-03 | Una misión que nunca ocurre en una partida (el grupo se fue por otro lado), ¿se marca como "no ocurrió" o simplemente queda pendiente? | Queda pendiente; puedes marcarla "descartada". | 🟢 |

### A. Alcance y contexto

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| A-04 | Escala: ¿cuántos jugadores por partida y cuántas páginas calculas por mundo? | 1–8 jugadores, < 5 000 páginas por mundo. | 🟢 |
| A-08 | Idioma de la interfaz: ¿solo español? | Solo español, con textos centralizados por si acaso. | 🟢 |
| A-12 | ¿Añadir **Discord** como segunda forma de entrar (además de Google)? Es gratis y muchos jugadores de rol lo usan. | Más adelante, si algún jugador no quiere usar Google. | 🟢 |

### R. Roles y permisos

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| R-08 | ¿Hace falta un rol **espectador** (solo lectura, sin personaje)? | No. | 🟢 |

### S. Modo Secreto

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| S-04 | Al **revelar** algo, ¿notificar a los jugadores ("Nueva información sobre @Aldric")? | Sí, notificación discreta; el GM puede revelar en silencio. | 🟡 |
| S-06 | Pin de mapa que enlaza a una página oculta: ¿se oculta el pin, o se ve el pin como `???`? | Pin visible como `???`; el GM puede ocultar el pin por separado. | 🟢 |
| S-07 | ¿Historial de revelaciones (qué se reveló, a quién y cuándo)? | Sí, registro simple solo para el GM. | 🟢 |

### E. Editor y contenido

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| E-03 | ¿**Historial de versiones** por página? | No en v1; papelera sí. | 🟡 |
| E-04 | Papelera: ¿cuánto tiempo se guardan los borrados? | 30 días. | 🟢 |
| E-05 | Tipografías del tema: ¿lista curada de Google Fonts, o también **subir fuentes propias**? | Lista curada. Subir fuentes gasta almacenamiento (A-11). | 🟢 |
| E-06 | Íconos de rol: ¿te sirve el set de game-icons.net (miles de íconos, licencia CC BY con atribución)? | Sí. | 🟢 |

### D. Fichas y dados

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| D-02b | ¿Otras notaciones: dados que explotan (`1d6!`), contar éxitos (`5d10>=7`), repetir unos (`1d20r1`)? | Solo si tu sistema las usa; en F12. | 🟢 |
| D-03 | Tiradas ocultas del GM: ¿los jugadores ven "El GM tiró en secreto" o **nada**? | "El GM tiró en secreto" (sin resultado). | 🟢 |
| D-04 | ¿Los jugadores pueden hacer tiradas **privadas** (solo ellos + GM)? | Sí. | 🟢 |
| D-05 | ¿Las fórmulas deben leer **valores de otras páginas** (p. ej. el daño del arma equipada)? | No en v1; sí en F12 (`@[Espada].daño`). | 🟡 |
| D-06 | ¿**Dados 3D** animados o basta un resultado animado simple? | Animación simple. | 🟢 |
| D-08 | ¿Necesitas **tracker de iniciativa/combate**? | Fuera de alcance; reconsiderar tras v1. | 🟢 |

### M. Multimedia y mapas

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| M-03 | ¿De qué **tamaño** son tus mapas (px / MB)? | < 8 000 px y < 10 MB (WebP), sin teselado en v1. | 🟢 |
| M-04 | ¿Los jugadores pueden **poner pines o dibujar** en los mapas? | Pines personales privados en F12. | 🟢 |

### T. Calendario

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| T-02 | ¿Necesitas precisión de **horas** en eventos? | No; año/mes/día. | 🟢 |
| T-03 | ¿Hacen falta **semanas** con días con nombre ("Lunadía, Fuegodía…")? | Opcionales en el calendario. | 🟢 |

### B. Auditoría y respaldos

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| B-03 | Historial detallado (con el antes/después) durante **180 días**; después solo queda quién/cuándo/qué. ¿Suficiente? | Sí (la base de datos gratuita tiene 500 MB). | 🟢 |

### H. Técnico

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| H-01 | Código en inglés, interfaz/comentarios/docs en español: ¿de acuerdo? | Sí. | 🟢 |
| H-02 | ¿Exportar/respaldar todo el mundo (JSON + archivos)? | Sí, en F12. | 🟢 |
| H-03 | ¿Dominio propio? | Subdominio gratuito de Vercel. | 🟢 |

---

## Resueltas

| ID | Decisión | Fecha | Documentos actualizados |
|---|---|---|---|
| R-05 | **El jugador cambia valores y agrega campos propios** en su ficha, y los puede renombrar o borrar. Los campos del molde, lo oculto y lo público solo los cambia el GM. | 2026-11-01 | SPECS, PERMISSIONS, DATA_MODEL |
| E-02 | **Las páginas creadas con una plantilla no cambian** (como Notion). En los **moldes de ficha, el master elige**: revisa una vista previa y aplica el cambio a las fichas, sin pisar valores. | 2026-11-01 | SPECS, DATA_MODEL |
| A-01 | **Uso personal.** Un solo GM (el dueño) por mundo; puede tener muchos mundos. Sin producto público. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL, STRUCTURE |
| A-02 | Desarrollo **entre el usuario y Claude**. El usuario **no tiene experiencia** y quiere aprender → [LEARNING.md](LEARNING.md) y estimaciones holgadas. | 2026-10-19 | ROADMAP, LEARNING |
| A-03 | Sistema **completamente homebrew** → todo agnóstico. | 2026-10-19 | SPECS |
| A-05 / A-11 | Coste cero **solo con Supabase** (sin Cloudflare): Supabase gratuito para BD, login, tiempo real **y archivos**, + Vercel Hobby. Compresión al subir, caché en el navegador, panel de uso. El acceso a archivos va aislado en un módulo para poder cambiar de proveedor más adelante. Ping anti-pausa. | 2026-10-19 | STRUCTURE (ADR-007), DATA_MODEL, PERMISSIONS, ROADMAP, LEARNING |
| A-06 | La bóveda de Obsidian es de otro juego y **no** es referencia esencial. Importador de Obsidian en F12. | 2026-10-19 | SPECS, ROADMAP |
| A-07 | **Presencial y online**, con **móvil** en sesión → ficha, dados, roll log y diario pensados primero para móvil. | 2026-10-19 | SPECS, DESIGN |
| A-09 | Tiene **cuenta de GitHub** → repo privado allí. | 2026-10-19 | ROADMAP |
| A-10 | **16 GB de RAM** → Supabase en local con Docker Desktop. | 2026-10-19 | STRUCTURE, LEARNING |
| R-01 | **Sin co-GMs.** | 2026-10-19 | PERMISSIONS, DATA_MODEL |
| R-02 | El jugador elige con qué **personaje en qué partida** está jugando. Ve todo lo que conoce alguno de sus personajes/partidas; lo que el activo no conoce se marca con **"¡El personaje no sabe esto!"**. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL, DESIGN |
| R-04 | Los jugadores **solo** editan su diario y su ficha. | 2026-10-19 | SPECS, PERMISSIONS |
| R-06 | Todo contenido nuevo del GM **nace oculto**. | 2026-10-19 | SPECS, PERMISSIONS |
| R-07 | Producción: login **con Google**. Desarrollo local: **email y contraseña** con cuentas de prueba. Google se activa en la fase FP (Google Cloud pide un depósito de 50 USD reembolsable; se hará más adelante). | 2026-10-25 | SPECS, ROADMAP, F0-fundaciones |
| R-10 | El diario es de cada **personaje en cada partida** (lo que vive en una partida es distinto de lo de otra). | 2026-10-19 | SPECS, DATA_MODEL |
| S-01 | **Sin herencia entre páginas**; los bloques sí heredan de su contenedor. | 2026-10-19 | SPECS, PERMISSIONS |
| S-02 | Mención a página oculta → **`???`** sin enlace. Carpetas/páginas ocultas en la ruta (breadcrumbs) → **`???`**. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS, DESIGN |
| S-03 | Fórmula con valores ocultos → **candado 🔒**. | 2026-10-19 | SPECS, PERMISSIONS |
| S-05 | Niebla de guerra **solo visual**. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL |
| E-01 | **Sin edición colaborativa en tiempo real** (máx. 2 editores). | 2026-10-19 | STRUCTURE |
| D-01 | **Cualquier dN** (2 a 1000); la lista del usuario son botones rápidos. | 2026-10-19 | SPECS |
| D-02 | **Ventaja/desventaja con cualquier cantidad de dados**: `NdXkhK` / `NdXklK` (p. ej. `3d20kh1`, `4d6kh3`). | 2026-10-19 | SPECS |
| D-07 | **Sesiones de juego**, ahora dentro de cada **partida**. | 2026-10-19 | SPECS, DATA_MODEL, ROADMAP |
| M-01 / M-02 | **Una sola pista**; música "para todos" queda como implementación futura (F12). | 2026-10-19 | SPECS |
| T-01 | Calendario: cantidad de meses, días por mes y **lunas**. Sin bisiestos. | 2026-10-19 | SPECS, DATA_MODEL |
| H-04 | Jerarquía **Mundo → Campañas → Partidas → Personajes**. Un mismo personaje puede estar en varias partidas; cada una tiene su propia **ficha de partida** (que puede crearse copiando otra), diario, sesiones, tiradas, niebla y conocimientos. | 2026-10-19 | todos |
| W-01 | Cada mundo es la **raíz** de su historia; la app permite **varios mundos** independientes. Confirmado. | 2026-10-19 | SPECS, DATA_MODEL |
| W-02 | El **lore del mundo es común**. Cada **campaña marca su inicio** en la línea de tiempo: lo anterior es historia común; **todo lo que el GM añade después del inicio pertenece a una partida**. Lo que cambia (p. ej. la muerte del rey) se registra como evento de esa partida, y la página del rey muestra "En tu partida…" con esos eventos. | 2026-10-19 | SPECS, DATA_MODEL, DESIGN |
| W-03 | Común a todas las partidas de una campaña: la historia del **mundo** y de la **campaña**. Del personaje: nombre, retrato y trasfondo. Propio de cada partida: ficha, diario, conocimientos y las **expansiones (DLC)** activadas al inicio o durante la partida. | 2026-10-19 | SPECS, DATA_MODEL, PERMISSIONS, ROADMAP |
| W-04 | Un personaje **puede** jugar en campañas distintas del mismo mundo. No hay problema de ficha duplicada: la identidad es una sola y cada partida tiene su ficha (copiable). | 2026-10-19 | SPECS |
| W-05 | Audiencias para revelar: Todos, Campaña, Partida, Personaje, Personaje en partida. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS |
| W-06 | **No se ocultan** otras campañas ni partidas ni quién juega en ellas. | 2026-10-19 | SPECS, PERMISSIONS |
| W-07 | ~~Entrada de diario **pública = visible para todos** los jugadores del mundo.~~ **Cambiada (2026-10-31, feedback de un jugador):** el diario es **siempre privado** (jugador + GM); su autor puede **compartir secciones** con compañeros elegidos de su partida, y dentro de ellas dejar bloques privados. Ver FP.5. | 2026-10-19 | SPECS, PERMISSIONS |
| W-08 | El jugador **puede editar** la página de identidad, solo de **sus** personajes. | 2026-10-19 | SPECS, PERMISSIONS |
| W-09 | **Cada campaña tiene su propio tema** (parte del tema del mundo y lo modifica). | 2026-10-19 | SPECS, DATA_MODEL, DESIGN, ROADMAP |
| X-01 | Una expansión puede contener **cualquier cosa** (lore, colecciones, plantillas, propiedades de ficha, mapas, eventos). | 2026-10-19 | SPECS |
| X-02 | Al activarla, cada elemento sigue naciendo oculto; botón opcional "Revelar todo lo público de la expansión". | 2026-10-19 | SPECS, PERMISSIONS |
| X-03 | Se puede **desactivar** a mitad de partida; los valores de las fichas se conservan ocultos por si se reactiva. | 2026-10-19 | SPECS |
| X-04 | La expansión es **del mundo**, pero se **habilita por campaña, una por una** (nunca para todas a la vez). | 2026-10-19 | SPECS, DATA_MODEL, PERMISSIONS |
| X-05 | Por ahora las expansiones **solo añaden**. Que puedan **cambiar** información existente queda como mejora futura (EXP-09). | 2026-10-19 | SPECS, ROADMAP |
| T-04 | Eventos planeados se crean en **varias partidas** (una copia por partida). Además: **eventos predeterminados / misiones** que aparecen en las partidas y ocurren antes o después según lo que pase en cada una. | 2026-10-19 | SPECS, DATA_MODEL, ROADMAP |
| T-05 | "Convertir en historia del mundo" manual, decidido por el GM. | 2026-10-19 | SPECS |
| W-10 | Roll log y niebla de mapas: **solo de las partidas propias**. | 2026-10-19 | SPECS, PERMISSIONS |
| X-06 | Activación en **dos pasos**: habilitar la expansión en una campaña (una por una) y luego **activarla partida por partida**, al inicio o durante el juego. **Nunca** se activa en varias partidas o campañas de golpe. | 2026-10-19 | SPECS |
| H-05 | Todos los jugadores usan **Android** → móvil objetivo: Chrome en Android. | 2026-10-20 | SPECS |
| I-01 | La IA sirve para **todo**: crear contenido, revisar coherencia del lore, resumir sesiones, rellenar colecciones, proponer misiones, responder sobre el lore. | 2026-10-20 | SPECS |
| I-02 | La usan **el GM y los jugadores** (cada uno ve solo lo suyo). | 2026-10-20 | SPECS, PERMISSIONS |
| I-03 | La IA escribe solo **con permiso previo** del jugador/GM, como **propuesta** con el cartel "🤖 Pendiente de revisión"; nace oculta. | 2026-10-20 | SPECS, PERMISSIONS, DATA_MODEL |
| I-04 | **Universal** vía MCP estándar; objetivo: Claude, ChatGPT, Codex y Antigravity. | 2026-10-20 | SPECS, STRUCTURE |
| I-06 | Exportación Markdown **manual** (.zip). | 2026-10-20 | SPECS |
| I-07 | La exportación **excluye los secretos**. | 2026-10-20 | SPECS |
| I-08 | Primero **MCP**, después Markdown. | 2026-10-20 | SPECS, ROADMAP |
| B-01 | Respaldo completo **cada día**, **al terminar cada sesión** y con botón **"Respaldar ahora"**. Además, botón **"Guardar"** que crea **puntos de guardado** (versiones): no hace falta un respaldo completo por cada guardado porque el historial ya guarda cada versión. | 2026-10-22 | SPECS, STRUCTURE |
| B-04 | **Todos** pueden deshacer sus **últimos 5 guardados propios**; el **GM** puede restaurar **cualquier** cambio a cualquier versión anterior. No es pesado si se compactan los autoguardados (AUDIT-08). | 2026-10-23 | SPECS, PERMISSIONS, ROADMAP |
| K-01 | Pedir información desde una página, **seleccionando una parte**, o con **clic derecho / mantener pulsado** sobre un enlace `???`. El GM ve el **enlace real** en vez de `???`. | 2026-10-22 | SPECS, DATA_MODEL |
| P-01 | Cambios de IA en la ficha de un jugador: **los aprueba el jugador** y el GM recibe una **notificación** para verificarlos. | 2026-10-22 | SPECS, PERMISSIONS, DATA_MODEL |
| I-05 | Sin chat integrado: **cada uno usa su propia IA** vía MCP. | 2026-10-22 | SPECS |
| B-02 | Respaldos cifrados con **candado y llave** (`age`): GitHub solo tiene la llave pública; la privada, el GM (gestor de contraseñas + papel). | 2026-10-23 | SPECS, STRUCTURE |
| B-05 | También se hace respaldo cuando **se cierra sola una sesión automática**. | 2026-10-23 | SPECS, STRUCTURE |
| N-01 | Basta la **campana** dentro de la web; las notificaciones push en el móvil quedan abiertas para el futuro. | 2026-10-23 | SPECS |
| K-02 | Al aprobar una solicitud: solo al personaje que la pidió (por defecto), a toda su partida, o **a ciertos personajes de la partida**. | 2026-10-23 | SPECS |
| K-03 | Máximo **5** solicitudes pendientes por jugador. | 2026-10-23 | SPECS |
| K-04 | Los jugadores **no** ven las solicitudes de sus compañeros. | 2026-10-23 | SPECS |
| M-05 | **«Ver como…» en mapas (F8b):** el GM que mira «como» un jugador sigue viendo todos los mapas, capas, pines y destinos; las consultas de mapas todavía no reciben la partida simulada. Hace falta una función en la base con `p_as_participation` (como Infobox o páginas). | 2026-11-10 | guía F8b |
| M-06 | **Pin del GM hacia una página en la papelera (F8b):** el GM ve el título (no sale «???») porque `deleted_at` no es legible para `authenticated`, igual que las menciones (`resolve_mentions`). A los jugadores la página borrada les sale «???». | 2026-11-10 | guía F8b |

---

## Explicaciones de decisiones

> **I-05 (resuelta) explicado.** Hay dos formas de "tener IA" en la wiki:
> - **A. Cada uno trae su IA (MCP).** Tú usas tu Claude o ChatGPT; un jugador, el suyo. Su IA se conecta a la wiki como si fuera él. **La wiki no paga nada**: cada uno usa la suscripción que ya tiene (o la versión gratuita, si la permite).
> - **B. Chat dentro de la web.** Una cajita de chat en la propia wiki. Para eso, la wiki tiene que pagarle a la empresa de IA **por cada mensaje** de cualquier usuario (pago por uso de su API). Cuantos más jugadores pregunten, más pagas tú.
> Propuesta: solo A.

> **B-02 (resuelta) explicado: candado y llave.** En vez de una contraseña que el robot de GitHub tenga que conocer, se usan dos piezas (herramienta `age`):
> - **Llave pública = candado abierto.** Se la damos al robot: con ella puede **cerrar** (cifrar) cada respaldo, pero **no puede abrirlo**.
> - **Llave privada = la única llave.** La guardas tú. Solo con ella se abren los respaldos.
> Así, aunque alguien entrara a tu GitHub, vería respaldos cerrados con candado y sin la llave. La llave privada es un archivo de texto corto: la guardas en un gestor de contraseñas (Bitwarden o KeePassXC) y una copia en papel. **Si la pierdes, los respaldos no se pueden abrir**, por eso las dos copias.
| A-13 | **Costo cero estricto**: ningún servicio con tarjeta registrada. Solo planes gratuitos (Google OAuth, Supabase Free, Vercel Hobby, GitHub Free); si uno pide tarjeta, se busca otra vía. | 2026-10-23 | F0-fundaciones |
| R-03 | Al usar el enlace de invitación, **el jugador elige** uno de sus personajes de ese mundo o **crea uno nuevo**; el GM puede cambiarlo después. (Aplicado en F1.4 por ser más simple que esperar a que el GM lo asigne; se puede cambiar si prefieres lo contrario.) | 2026-10-25 | F1-mundos |
| I-09 | Los enlaces de invitación **no caducan**; el GM puede **anularlos** cuando quiera. | 2026-10-25 | F1-mundos, DATA_MODEL |
