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
También queda **lo que se escriba en el diario sin internet** hasta que se envíe. Eso no vence: al cerrar sesión se avisa y se
puede borrar.
(El audio y los mapas siguen con su caché de siempre, que sí pregunta permiso al servidor y se vacía al cerrar sesión.)

## Qué no hace

- Sin internet no se ven mapas ni se cambia la ficha. Se lee lo que se eligió guardar y se escribe en el diario (texto, títulos
  y listas). Las páginas de la wiki van sin imágenes.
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

**Escribir el diario (T6b), con un capítulo compartido con otro jugador:**

1. Con **Mi diario** prendido, modo avión. En **Diario**, «Escribir una nota». Después abrí el capítulo compartido, tocá
   «Cambiar lo escrito» y cambiá un párrafo, y con «Seguir escribiendo» agregá algo. Arriba dice cuántas cosas faltan enviar.
2. Cerrá la app del todo y volvé a abrirla en modo avión: tiene que estar lo mismo.
3. Desde otra computadora, con la misma cuenta, cambiá ese mismo párrafo.
4. Sacá el modo avión: se envía solo. En el diario, cada cosa está **una sola vez**, y del párrafo quedan los dos textos: el de
   la web y, debajo, el del celular con «Escrito sin conexión». El otro jugador no ve la nota ni lo agregado.
5. En modo avión escribí otra nota. Sin sacar el modo avión no se puede cerrar sesión; con la señal muy floja, al cerrarla tiene
   que avisar que queda algo sin enviar.

**Cambiar la ficha (T6c), con una ficha que tenga vida, monedas y objetos:**

1. Con **Mi ficha** prendida, modo avión. Abrí la ficha y tocá **Cambiar** en el módulo de la vida: en «de a» poné 5 y tocá «−».
   Cambiá también un texto. En **Inventario**, agregá un objeto, equipalo y gastá uno de otro.
2. Cerrá la app del todo y volvé a abrirla en modo avión: la ficha muestra los cambios, y arriba está la lista.
3. Con el GM, desde otra computadora: curale 2 de vida, cambiá el mismo texto y ocultá otro campo que hayas tocado.
4. Sacá el modo avión: **no se aplica nada solo**. Aparece un aviso con «Revisar». En la lista, el texto muestra los dos valores
   para elegir. Al confirmar, la vida queda con los 5 menos y los 2 más, el objeto está una sola vez, y el campo oculto dice «No se
   pudo aplicar», sin explicar por qué.
5. En modo avión, en **Habilidades**, usá una que gaste maná y agregá otra nueva con su costo. Al confirmar, el maná baja una sola
   vez. Si el GM te dejó con menos y quedaría bajo 0, la lista lo dice y hay que tildar «Usarla igual».

**Tirar los dados (T6d), con «Mi ficha» prendida:**

1. En modo avión, abrí la ficha y tocá **Tirar** en un atributo: abajo sale el resultado. Volvé y entrá en **Dados**: elegí unos
   dados, en «Quién la ve» poné «Solo tú y el GM» y tirá. Las dos quedan en «Tiradas sin enviar», y no se pueden borrar.
2. Sacá el modo avión: se envían solas. En el registro de la partida está cada una **una sola vez**, con «Sin conexión», el día y
   la hora en que se tiró. Otro jugador ve la primera, con esa marca; la segunda, no.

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
