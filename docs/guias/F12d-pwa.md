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

**La app sin conexión**, que es igual para todos y no tiene ningún dato. Lo del mundo **no** se guarda, salvo lo que cada
jugador elija en el menú de su cuenta → **«Guardar para usar sin internet»**: su ficha, su diario y secciones de la wiki.
Viene todo apagado, el GM no guarda nada, y se borra al apagarlo o al cerrar sesión.
(El audio y los mapas siguen con su caché de siempre, que sí pregunta permiso al servidor y se vacía al cerrar sesión.)

## Qué no hace

- Sin internet no se puede editar ni ver mapas. Solo leer lo que se eligió guardar; las páginas de la wiki van sin imágenes.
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

**Lo guardado (T6a), con una cuenta de jugador:**

1. Menú de la cuenta → **«Guardar para usar sin internet»**. Prendé **Mi ficha**, **Mi diario** y una sección. Esperá a que
   terminen y mirá el espacio usado.
2. Modo avión, cerrá la app y abrila desde el ícono: tienen que estar **Ficha**, **Diario** y **Wiki**. Abrí la ficha (con su
   retrato y los mismos números que con internet), un capítulo y una página de la sección. Otra sección no tiene que aparecer.
3. Volvé a tener internet y apagá **Mi ficha**. En modo avión ya no tiene que estar.
4. Cerrá sesión y repetí el modo avión: no tiene que quedar nada.

## Cambiar el ícono o los colores

- Ícono: editá `src/lib/pwa/icon.tsx` (se dibuja con código; no hay imágenes que reemplazar).
- Nombre, colores y pantalla de inicio: `src/app/manifest.ts`. El color oscuro es el fondo del tema por defecto.
- Textos de la app sin conexión: `src/i18n/sin-conexion.ts`; sus estilos, `src/sin-conexion/styles.css`.

Después de cambiar algo, el celular puede tardar en tomar el ícono nuevo; reinstalar la app lo fuerza.

## Para quien toque el código

- El service worker es `public/sw.js`; lo de la app sin conexión está en `public/sw-offline.js`. **Regla:** lo único que
  guarda ahí es esa app, un solo HTML con todo adentro que compila `scripts/sin-conexion/compilar.mjs`. No hay versión que
  subir a mano: la dirección lleva la huella del contenido (`e2e/offline-version.spec.ts`). Lo que cada uno guarda va por
  `src/lib/offline` (PERMISSIONS F-38).
- El service worker se registra en todas las pantallas desde `src/components/pwa/service-worker-register.tsx`.
