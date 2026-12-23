# F12d · App instalable (PWA)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

La wiki se puede **instalar en el celular** como una app más: ícono en la pantalla de inicio y se abre a pantalla completa,
sin la barra del navegador. Pensado para Chrome en Android (tus jugadores). Rendimiento y accesibilidad van en entregas aparte.

## Qué hace

- Chrome ofrece **«Instalar app»** (o lo encontrás en el menú ⋮ → «Agregar a la pantalla de inicio» / «Instalar app»).
- El ícono se llama **Wiki Rol** (las letras «WR» doradas en un círculo, sobre el fondo oscuro del tema por defecto).
- Al tocar el ícono abre en `/`: si ya entraste, te lleva a **tu panel**; si no, al login.
- **Sin internet** (o con la señal muy mala) aparece una pantalla de «Sin conexión» con un botón **Reintentar**, en vez del
  error del navegador.

## Qué se guarda en el celular

**La pantalla de «Sin conexión»** (`public/sin-conexion.html` y su script), que es igual para todos y no tiene ningún dato.
Las páginas del mundo **no** se guardan, salvo que un jugador active «Guardar páginas para leer sin internet» en el menú de su
cuenta (T4, [PLAN-SIN-INTERNET](../PLAN-SIN-INTERNET.md)). Esas copias se borran al cerrar sesión.
(El audio y los mapas siguen con su caché de siempre, que sí pregunta permiso al servidor y se vacía al cerrar sesión.)

## Qué no hace

- Sin internet no se puede editar, buscar ni ver mapas o imágenes. Solo leer las páginas guardadas, si se activó la opción.
- No hay soporte de iPhone (Safari no es objetivo, NFR-08).
- No hay un botón propio de «Instalar» dentro de la wiki: lo ofrece Chrome.

## Cómo probarlo en tu Android

Es lo único que no se puede automatizar, así que falta hacerlo una vez a mano:

1. Abrí la web publicada en **Chrome** del celular y entrá con tu cuenta.
2. Navegá un par de páginas. Chrome puede tardar **una o dos visitas** en ofrecer «Instalar app»; si no aparece, andá al menú
   ⋮ → «Instalar app» / «Agregar a la pantalla de inicio».
3. Abrí la wiki **desde el ícono**: tiene que ir a pantalla completa y a tu panel.
4. Activá el **modo avión**, cerrá la app y abrila de nuevo: tiene que salir «Sin conexión» con el botón **Reintentar**.
5. Desactivá el modo avión y tocá **Reintentar**: vuelve la wiki.

## Cambiar el ícono o los colores

- Ícono: editá `src/lib/pwa/icon.tsx` (se dibuja con código; no hay imágenes que reemplazar).
- Nombre, colores y pantalla de inicio: `src/app/manifest.ts`. El color oscuro es el fondo del tema por defecto.
- Texto de la pantalla offline: `public/sin-conexion.html` (es un archivo suelto, con sus estilos adentro, a propósito: sin
  internet no se podrían bajar archivos de estilos aparte).

Después de cambiar algo, el celular puede tardar en tomar el ícono nuevo; reinstalar la app lo fuerza.

## Para quien toque el código

- El service worker es `public/sw.js`; la lógica de la pantalla offline está en `public/sw-offline.js` (con tests en
  `src/lib/pwa/sw-offline.test.ts`). **Regla:** lo único que se guarda ahí es `/sin-conexion.html` y `/sin-conexion.js`; si
  cambia alguno, hay que subir la versión de `SHELL_CACHE`. Las páginas guardadas (T4) van por `src/lib/offline`
  (PERMISSIONS F-38).
- El service worker se registra en todas las pantallas desde `src/components/pwa/service-worker-register.tsx`.
