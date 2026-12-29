# «Mi IA»: chat en la wiki con la clave de cada uno — diseño y plan

> Estado: **aprobado por Alejo** (2026-12-28), con el acceso en el panel de la derecha. Reemplaza a I-05 y AI-09 («sin chat integrado»): el motivo era que la web pagaba cada mensaje, y con la clave de cada jugador no paga nada.

## Para qué

Que un jugador le pregunte a **su** IA por su ficha o el mundo, le pida cambios y sugerencias, sin instalar nada. Y que la conexión con Claude y Claude Code, que ya existe (T10), se encuentre y se entienda.

**No es:** una IA que paga la app, un chat guardado en la base, ni una IA que cambie algo sola.

## Caminos pensados

| Camino | A favor | En contra |
|---|---|---|
| **Chat adentro de la wiki** (elegido) | Nada que instalar, anda en el celular | Más código |
| Página o programa aparte | No toca la wiki | Otro lugar y otro inicio de sesión |
| Solo mejorar la guía de Claude | Rápido | No sirve con una clave de Gemini |

## Cómo se ve

- **Panel derecho:** una tercera pestaña, «Mi IA», junto a «Dados» y «Accesos». Achicado, un ícono. En el celular, la misma hoja que sube. En la ficha, un botón que lo abre.
- **Primera vez:** elegir la IA (Gemini marcada), sacar la clave con un enlace, pegarla, elegir si puede proponer, «Permitir».
- **Después:** chat con ejemplos para tocar. Una propuesta deja un enlace a «Propuestas de mi IA».
- **Página «Mi IA»** (`/conectar-ia`): el chat, Claude, Claude Code, privacidad y conexiones. Lo mismo, en PDF.

## Cómo funciona

1. El navegador habla **directo** con la empresa de la IA. La clave no pasa por nuestro servidor.
2. Para leer la wiki usa `/api/mcp`, igual que Claude, con una **llave de IA** (marca `client_id`), nunca con la sesión de la persona. Rigen el portero, los topes, un solo mundo y «solo propone». **No hay migración ni permisos nuevos.**
3. Esa llave la consigue una Server Action al tocar «Permitir»: hace el mismo recorrido OAuth que Claude, sin salir de la pantalla.
4. Clave, llave y charla quedan en `localStorage`, por usuario (y mundo). Se borran con un botón y al cerrar sesión.

## Riesgos

| Riesgo | Freno |
|---|---|
| Una página de la wiki trae órdenes escondidas para sacar datos | La respuesta se dibuja sin imágenes ni enlaces externos; la IA no tiene más herramientas que las de la wiki y solo propone |
| Clave robada | No sale del navegador, no va en direcciones ni registros. Se avisa no usarla en una PC ajena |
| Gemini gratis usa lo escrito para mejorar productos | Aviso antes de «Permitir»; a quien dirige se le dice que incluye secretos |
| Bucle que gasta la cuota | Hasta 8 vueltas por pregunta y resultados recortados |
| «Ver como…» | El chat no se ofrece: leería como GM |

## Orden

1. Comprobar el recorrido OAuth desde el servidor, en local con Auth 2.200.0.
2. `src/lib/assistant/`: IA (Gemini, compatibles con OpenAI, Anthropic), wiki, vueltas, guardado y texto. Con tests.
3. Server Action para conectar y cortar.
4. Panel y pestaña; página «Mi IA»; botón en la ficha.
5. Prueba real en local con una IA simulada, e2e y `pnpm verificar`.
6. Guía en PDF con el mundo de ejemplo.

**Volver atrás:** revertir el PR. No queda nada en la base salvo conexiones, que vencen solas en 30 días o se cortan desde «Mi IA».
