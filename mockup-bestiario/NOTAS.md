# Mockup del Bestiario por piezas

**Abrir:** doble clic en `index.html`. Necesita internet solo para las letras y los íconos. También anda con el servidor `referencias` (puerto 5199): `http://127.0.0.1:5199/mockup-bestiario/index.html`. Lo creado se guarda por dirección: lo que hagas abriendo el archivo no aparece en el servidor, y al revés.

La franja negra de arriba no es parte de la app: cambia entre PC y Celular, cuenta clics y vuelve al ejemplo inicial.

## Archivos
| Archivo | Qué tiene |
|---|---|
| `datos.js` | **Solo datos:** las piezas de fábrica, los puntos de partida y los ejemplos guardados. Es el que completa el modelo barato |
| `motor.js` | Cuentas, nombre, dificultad, lectura del texto y «quién la usa». No toca la pantalla; corre también en Node |
| `galeria.js` | La portada: tarjetas, filtros, orden y tarjetas de combinaciones |
| `app.js`, `editor.js`, `inicio.js` | Armador, guardadas y piezas; formularios; arranque |
| `bestiario.css`, `sistema.css` | Estilos propios; copia sin cambios del sistema de diseño |

Rutas: `#/` (galería, la portada), `#/armar`, `#/guardadas`, `#/piezas/especie` (también `mod`, `pieza`, `material`, `hab`, `tipo`).

## La galería (pedida por el dueño el 2026-12-21)
- **Portada:** se entra siempre por la galería. Clic en una tarjeta abre el armador; «Galería» (o Atrás del navegador) vuelve con los mismos filtros, texto y posición.
- **Filtros:** tipo, favoritas, dificultad (con cuántas hay de cada una) y mías o de fábrica. Orden por nombre, dificultad o últimas usadas. Al recargar la página arrancan limpios.
- **Buscador:** filtra las tarjetas mientras se escribe. Enter abre la primera; si se escribió la criatura entera, la arma.
- **A medio armar:** si quedó algo sin terminar, la galería lo muestra arriba con «Seguir» y «Empezar de nuevo».
- **Imagen:** las de fábrica llevan un ícono (Phosphor) sobre el color de su tipo. En el formulario se puede poner una imagen propia: se achica a 480 px y queda solo en ese navegador. El color se elige al crear o editar un tipo.
- **«Mías»** son las creadas o duplicadas. Una de fábrica editada sigue siendo de fábrica.
- **Mis combinaciones** se ve en tarjetas, con un botón para pasar a lista. En Piezas, todo va en tarjetas chicas menos las especies, que siguen en tabla para comparar números.
- **Los datos:** `iconos` y `tonos` están en `datos.js`.

## Qué funciona y qué es simulado
- **De verdad:** armar, buscar escribiendo, desglose, crear, editar, duplicar, ocultar, borrar (con aviso y Deshacer), ajuste solo por esta vez, convertir en especie, combinaciones, grupos y guardado en el navegador.
- **Simulado:** «Poner en la partida» deja una lista de copias en Mis combinaciones, sin sesión real. «Probar en el Simulador» muestra con qué entraría, pero no corre la pelea.
- **No está:** página de lore, abrir el armador desde el Simulador o una Mazmorra, y las otras secciones de la barra.
- **Dificultad:** es una cuenta rápida contra 4 personajes de 50 de vida y 10 de daño (se cambian tocando «contra 4 personajes»). No reemplaza al Simulador y no tiene en cuenta habilidades ni velocidad.

## Decisiones tomadas
1. **Cuenta:** base, multiplicar, sumar, fijar y, al final, el ajuste a mano. Se redondea una sola vez. La vida no baja de 1 y el resto no baja de 0.
2. **Material:** multiplica lo bueno de la pieza (hueso ×1, hierro ×1,5, plata ×1,5 y +2 de daño mágico, oro ×2). Lo malo, como el peso, queda igual.
3. **Equipo:** de cada pieza se lleva una sola; armadura de oro reemplaza a la de hierro.
4. **Cambiar de criatura** conserva los modificadores y el equipo, para probar lo mismo en otra. Confirmado por el dueño el 2026-12-21. «Limpiar modificadores» deja la criatura sola (saca también equipo, habilidades agregadas y ajustes a mano); «Empezar de nuevo», en los tres puntitos, limpia todo.
5. **Dos formas de tocar un número:** «Solo esta vez» o «Siempre, en Esqueleto».
6. **Guardadas:** son recetas, así que cambian si se corrige una pieza. Las que están en la partida no cambian.
7. **Borrar una especie** no borra las combinaciones: quedan marcadas «Falta la especie».
8. **Nombre:** el femenino y el género se adivinan por la última letra y se corrigen en el formulario. «Jefe» va adelante.
9. **Números en 0** quedan ocultos en el resultado, a un clic.

## Dudas para el dueño
1. ¿Están bien los números de fábrica, sobre todo «Jefe» (vida ×2,5) y el oro (×2)?
2. ¿El oro es el mejor material, o debería ser vistoso pero blando?
3. ¿Los cinco equipos a la vista son los que más usarías? Hoy no se eligen desde la pantalla.
4. Dificultad: solas contra 4 personajes, 18 de las 20 dan «Fácil», así que ese filtro separa poco. ¿Comparar contra un solo personaje, o poner un nivel fijo a cada criatura?
5. Para la sesión que programe: en Rolleandou el daño puede ser un dado. Acá es un número suelto; falta definir si «×1,5» agranda el dado o multiplica lo que salga.
