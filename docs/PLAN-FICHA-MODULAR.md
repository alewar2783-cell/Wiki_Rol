# PLAN — La ficha por bloques

> Pedido del dueño, 2026-12-25: que en la ficha todo se pueda arrastrar, acomodar y personalizar, como los bloques de Notion.
> Va en tres etapas. La 1 está programada. La 2 y la 3 son un plan: no se programan sin el OK del dueño.

## Qué no cambia en ninguna etapa

- **Los datos siguen siendo datos.** Vida, maná, objetos equipados, costos y efectos los usan las tiradas, el combate y la base. Un bloque los muestra; nunca los reemplaza por texto.
- **Acomodar no toca la ficha.** Todo va en `sheet_prefs.layout`, aparte de la plantilla. Aplicar una plantilla no lo pisa y un compañero ve la ficha como siempre.
- **El orden guardado no delata lo oculto.** El jugador recibe ese acomodo entero. Lo que el GM le oculta no se anota ahí, ni por su nombre ni por su id.
- **Siempre hay vuelta atrás:** «Ocultos» y «Volver al orden original».
- **Todo se puede sin arrastrar:** con el teclado y con botones, en la computadora y en 375 px.

## Etapa 1. Ordenar a mano (programada, sin migración)

Con «Editar» prendido aparece un asa en cada cosa que se puede mover.

| Parte | Qué se ordena | Dónde se guarda |
|---|---|---|
| Resumen | Las tarjetas y las tres partes («Secciones», «Para pelear rápido», las notas rápidas). También se sacan de la vista | `summaryOrder`, `summaryHidden` |
| Habilidades | Los grupos de un mismo nivel y las habilidades de cada grupo | `categoryOrder`, `abilityOrder` |
| Objetos | La lista entera. Tocar una columna ordena por ella un rato; «Mi orden» vuelve | `itemOrder` |
| Módulos y campos | Lo que antes se movía solo con ↑ y ↓, que siguen estando | `moduleOrder`, `fieldOrder` |
| Pestañas propias | Los bloques, con el «Editar» de la pestaña | En la pestaña |

Las piezas: `sortable.tsx` (lista, fila y asa), `sort-target.ts` (dónde cae) y `usePointerDrag`, que es el arrastre del editor de páginas.

Lo que no hace: arrastrar una habilidad a otra categoría o un campo a otro módulo. Eso cambia el dato, no la vista, y se sigue haciendo desde sus opciones.

## Etapa 2. Tamaños, columnas e imágenes (planificada)

**Qué se ve**
- Cada tarjeta del Resumen y cada módulo tiene un tamaño: chica, mediana o a lo ancho.
- Dos partes chicas o medianas quedan una al lado de la otra. En el celular, siempre una debajo de la otra.
- La imagen de cada tarjeta del Resumen se elige entre las imágenes de la ficha. Hoy sale de la primera imagen de su página, y para cambiarla hay que tocar la página.

**Cómo**
- Una grilla de 6 columnas: chica ocupa 2, mediana 3 y a lo ancho 6. No hay posiciones libres: el orden de la etapa 1 decide y la grilla acomoda. Así no quedan huecos ni superposiciones.
- Dos claves nuevas en el acomodo, sin migración: `cardSizes` y `cardImages` (el id de la imagen).
- **Privacidad:** `cardImages` la elige solo el dueño, igual que «Aspecto». El GM ve imágenes ocultas y guardarlas las delataría. Una imagen que quien mira no puede ver se trata como si no hubiera ninguna.

**Terminado cuando:** un e2e cambia un tamaño y una imagen, recarga y siguen; en 375 px no hay desborde; y una prueba muestra que una imagen oculta no llega al jugador.

**Tamaño:** un PR mediano.

## Etapa 3. Pestañas hechas de bloques (planificada, primero un dibujo)

**Qué se ve**
- Resumen, Información, Estadísticas, Habilidades e Inventario pasan a ser pestañas de bloques, como las propias. Se agregan, se sacan, se mueven entre pestañas y se ponen en columnas.
- Un mismo dato puede verse en dos lugares (la Vida en el Resumen y en Estadísticas). Es el mismo dato: cambiarlo en uno lo cambia en el otro.
- «Volver a la ficha original» por pestaña y para toda la ficha.

**Pasos, en este orden**
1. **Dibujo** en computadora y en celular, con el OK del dueño. Sin eso no se programa.
2. **Los bloques que faltan** en las pestañas propias: recursos, equipo, tarjetas del Resumen, galería y columnas. Sirven por sí solos aunque no se siga.
3. **Las pestañas de fábrica como lista de bloques**, dibujadas igual que hoy. Quien no toque nada no nota ningún cambio.
4. **Editarlas.** Recién acá el jugador cambia una pestaña de fábrica.

**Riesgos y cómo se cuidan**

| Riesgo | Cuidado |
|---|---|
| Alguien saca la Vida y no la encuentra en combate | «Ahora en juego» se queda fija, y «Ocultos» muestra todo lo que no está en ninguna pestaña |
| Se nota algo oculto por el hueco que deja | Un bloque que apunta a algo que quien mira no puede ver no se dibuja, sin aviso ni espacio, y no cuenta en ningún número |
| Sin internet | La copia del celular guarda la ficha dibujada: hay que probar que las pestañas de bloques se bajan y que sus cambios esperan en la cola |
| Celular | Las columnas se apilan. Se prueba en 375 px en cada paso |
| Una plantilla nueva agrega un módulo | Aparece al final de su pestaña de siempre, nunca perdido |
| El tamaño de lo guardado | Hoy el tope es de 100 000 bytes por ficha. Si no alcanza, hace falta una migración |

**Cuándo:** después de la primera sesión real, con lo que los jugadores digan de la etapa 1. Son varios PR.

## Para decidir antes de la etapa 3

- ¿El GM arma una ficha de fábrica por mundo y cada jugador parte de esa, o cada uno arranca de la de hoy?
- Hoy el GM también puede acomodar la ficha de un jugador. ¿Sigue así con las pestañas, o las arma solo su dueño?
