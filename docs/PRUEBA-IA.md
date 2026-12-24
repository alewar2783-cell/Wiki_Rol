# Prueba de seguridad de la conexión con IA (T10a)

Hecha el 2026-12-23, en local, antes de programar la pantalla. Es la prueba que pide [PLAN-IA](PLAN-IA.md): con la llave de una IA se intentó todo lo prohibido, de verdad, contra un Supabase local con la entrada OAuth encendida.

## Resultado

**La base, los archivos y los avisos en vivo rechazan todo.** Pero apareció una puerta que el plan no nombraba: **Supabase Auth**, el servicio de cuentas. Depende de su versión:

| Versión de Supabase Auth | Qué pasa con la llave de una IA |
|---|---|
| **2.197.0** (la que trae hoy la CLI local) | **No sirve.** Pasan 9 intentos: leer la cuenta, cambiar sus datos, su email o su **contraseña**, aprobar **otra IA**, ver y desconectar otras IA, pedir reautenticación y cerrar sesiones |
| **2.200.0** | Pasa **uno, de lectura**: ver los datos de la propia cuenta (nombre y email). Ninguna escritura |

Supabase lo corrigió en la 2.198.0 ([cambio 2898](https://github.com/supabase/auth/pull/2898)). La 2.200.0 es la probada.

**Decisión:** el camino se usa **solo con Auth 2.200.0 o posterior**, y no depende de que alguien se acuerde. La app pregunta la versión y, si es anterior o no se puede leer, no deja conectar nada. Tampoco si la entrada OAuth está apagada o si el portero de la base no está puesto. Si Alejo prefiere no aceptar esta condición, queda la alternativa del plan: que la wiki dé su propia llave.

## Cómo se frena cada puerta

| Puerta | Freno |
|---|---|
| Base de datos (tablas, funciones, GraphQL) | El **portero**, `check_ai_request()`: corre antes de cada pedido y rechaza toda llave con la marca `client_id` que no vaya a una función de `ai_allowed_functions()` |
| Archivos y avisos en vivo | No pasan por el portero. Tienen una regla propia, `no_ai`, que rechaza la marca |
| Cuentas (Supabase Auth) | Lo frena Supabase desde la 2.198.0. La app comprueba la versión |

## Qué se intentó con Auth 2.200.0

Los intentos de archivos, los avisos y casi todos los sueltos de la base se repitieron con la llave normal de la persona, que sí pudo: el rechazo es por ser una IA. En los recorridos completos (tablas y funciones) se comprobó que cada rechazo venga del portero y no de otro error.

| Grupo | Intentos | Pasaron |
|---|---|---|
| Leer todas las tablas y vistas | 97 | 0 |
| Agregar, cambiar, pisar y borrar en todas | 388 | 0 |
| Llamar a todas las funciones fuera de la lista | 475 | 0 |
| Cambiar el título o la visibilidad de una página, GraphQL, otro esquema, rutas con doble barra, `..` o `%2F`, conectar otra IA | 9 | 0 |
| Archivos: bajar, enlace firmado, listar, subir, pisar, subir por partes, copiar, mover, borrar, carpetas | 15 | 0 |
| Avisos en vivo: escuchar las 8 tablas que avisan, entrar y mandar en un canal privado | 3 | 0 |
| Cuenta: las 9 de arriba, segundo factor, renovar como si fuera la persona, entrar con la contraseña cambiada | 12 | 1 (leer nombre y email) |
| Cortes: después de «Desconectar», renovando la llave, sin conexión, vencida, al salir del mundo y al volver a entrar | 7 | 0 |

Dos respuestas que engañan: mandar a un canal privado por HTTP contesta 202, pero no se guarda ni llega nada; listar archivos contesta 200 con la lista vacía.

El nombre y el email no se pueden tapar desde la app. La pantalla del permiso lo avisa.

**Repetida con la T10b** (2026-12-23), que suma nueve funciones para leer: 97 tablas, 388 escrituras y 482 funciones fuera de la lista, todas rechazadas. Lo único que pasa sigue siendo leer el nombre y el email.

## Repetirla

En un Supabase local **aparte**, nunca en la base de desarrollo ni en la real: crea y borra datos.

1. Copiar `supabase/` a otra carpeta. En su `config.toml`, cambiar `project_id` y los puertos, y poner en `[auth.oauth_server]` `enabled = true` y `allow_dynamic_registration = true`.
2. Para elegir la versión de Auth, escribirla en `supabase/.temp/gotrue-version` (por ejemplo `v2.200.0`) antes de `supabase start`.
3. `node scripts/prueba-ia/probar.mjs <carpeta>`. Escribe la tabla completa y se niega a correr contra los puertos de desarrollo y de pruebas.

`supabase/tests/agent_connections.test.sql` cuida la parte de la base en cada PR: recorre **todas** las funciones y tablas, así que una nueva no queda abierta por olvido. La parte de Auth y la de los avisos en vivo solo las cubre este programa.

## Qué falta confirmar en el proyecto real

- La versión de Auth: `https://<proyecto>.supabase.co/auth/v1/health` tiene que decir 2.200.0 o más.
- Que el portero corre ahí. Se instala con `alter role authenticator set pgrst.db_pre_request`; si no quedó, la app no deja conectar.
- Que Claude encuentra la entrada: `https://<proyecto>.supabase.co/.well-known/oauth-authorization-server/auth/v1`. En local esa dirección da 404; la documentación dice que en la nube funciona.
- Un Claude real, con cuenta gratis y con paga.
