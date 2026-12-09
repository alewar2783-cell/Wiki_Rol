# Simulador de combate, parte 2: habilidades en combate

Fecha: 2026-12-05. Estado: para aprobación.

Completa la parte 2 de [la spec del simulador](2026-11-19-simulador-combate-design.md). Las reglas de esa spec siguen
valiendo; acá está lo que se decidió después y lo que hacía falta precisar.

## Para qué

Ver en la práctica cómo rinden las habilidades de Rolleandou dentro de una pelea simulada. Hoy los combatientes solo hacen
ataques básicos. Todavía no hay ninguna habilidad cargada en la Wiki (respaldo del 2026-11-22).

## Cuatro habilidades que tienen que funcionar

| Habilidad | Qué hace | Entrega |
|---|---|---|
| **Batido de velocidad** | A uno mismo o a un aliado: V +25 % a la tirada, 2 turnos, 15 de maná. | 1 |
| **Disparo certero** | Ataque a distancia: daño +50 %, crítico +15 %, requiere concentración. Si el golpe entra, 50 % de debuff en una parte del cuerpo (pierna −4 V, brazo −4 DMG, torso 3 de sangrado por turno) y, si hubo debuff, 10 % de quebrado en la misma parte (pierna −25 % V, brazo −25 % DMG, torso +6 de sangrado). | 1 |
| **Lazo curativo** | Sostenida: un aliado recupera 15 % de su HP máximo por turno; 15 de maná por turno. | 2 |
| **Maná del invocado** | Pasiva: cada punto de maná vale 5 (un costo de 15 gasta 3 puntos). | 2 |

## Decidido con la persona usuaria (2026-12-05)

- **La parte del cuerpo de Disparo certero la elige quien dispara.** La inteligencia apunta a la que más le conviene contra ese
  objetivo y lo explica en el registro.
- **Mantener el Lazo curativo no gasta la acción:** se paga al empezar el turno y además se actúa normal. Se corta sin maná o si
  quien lo mantiene cae.
- **Un botón crea las habilidades de ejemplo** en el catálogo.
- **Las reglas completadas en la parte 1 quedan como están** (confirma Z-32).
- **Se entrega en dos partes, por habilidades** (ver «Formas de entregarlo»).

## Objetivos

- Sección **«En combate»** en el panel de habilidad (ficha, mini-ficha y catálogo), con formulario, sin mini-lenguaje.
- El motor aplica las habilidades y la inteligencia decide cuándo usarlas, con puntajes visibles en el registro.
- Probar las cuatro habilidades sin tener que cargarlas a mano.

## No objetivos

- **Habilidades que apuntan a varios a la vez.** La spec original las menciona, pero ninguna de las cuatro las usa.
- Costos con objetos, y efectos «al usar» de la ficha (los renglones actuales): el simulador usa solo la sección «En combate».
- Muchas peleas, comparar, calculadora, órdenes fijas y guardar (partes 3 y 4).
- Usar la sección «En combate» fuera del simulador: usar una habilidad en la ficha sigue igual que hoy.

## Anti-objetivos

- Que simular cambie una ficha, sus recursos, sus usos o el registro de tiradas.
- Que la inteligencia use o ignore una habilidad sin que el registro diga por qué.
- Que una habilidad mal cargada rompa la pelea: se valida al guardar, y al correr se avisa y se ignora.
- Que las peleas sin habilidades se comporten distinto que hoy.

## Formas de entregarlo (consideradas)

- **A. Dos entregas por habilidades (elegida).** Cada una se prueba entera; si el formulario resulta incómodo se corrige antes de
  la segunda.
- B. Todo junto: una sola prueba, pero tarda más y hay más para rehacer.
- Descartada: todos los formularios primero y la pelea después, porque no se podría comprobar lo cargado.

La forma de cargar los datos (formulario con fórmulas y tablas de azar) ya estaba elegida en la spec original.

## Entrega 1: Batido de velocidad y Disparo certero

### Datos

- Columna `combat jsonb` (nula = no hace nada en combate) en `sheet_abilities` y `world_abilities`, validada con zod en la app y
  con control de forma en SQL.
- La copian **todos** los caminos que copian habilidades: tomar del catálogo (ficha y mini-ficha), guardar en el catálogo,
  armar la ficha de una participación, copiar una ficha e invocar un modelo.
- Mismos permisos que el resto de la habilidad. Un compañero de partida no la recibe.
- El **costo** es el que la habilidad ya tiene: el recurso que el mapa de combate señala como maná se descuenta; otros recursos y
  objetos se ignoran con un aviso. Si la habilidad tiene usos limitados, el simulador respeta los que le quedan.

### Formulario «En combate»

Solo en mundos con sistema Rolleandou. Plegado y apagado de entrada. Boceto:

```
▾ En combate            [x] Esta habilidad se usa en combate
  Tipo            (Ataque ▾)          Apunta a   (Un enemigo ▾)
  Ataque          (A distancia ▾)     Daño ×  [1,5]     Crítico extra [15] %
  [x] Requiere concentración          Probabilidad [55] %
  Modificadores   [V ▾] [+25] [% ▾] va a [la tirada ▾]  dura [2] turnos        [+]
  Efectos al acertar
    [50] % → una parte  (la elige quien ataca ▾)
        Pierna   V −4
        Brazo    DMG −4
        Torso    sangrado 3 por turno
        y además [10] % → quebrado (en cada parte, sus propios renglones)
```

En esta entrega: tipos **ataque** y **mejora**; apunta a **uno mismo, un aliado o un enemigo**. Los números aceptan fórmulas de
la ficha. Una tabla de azar puede ser «al azar» o «la elige quien ataca».

### Reglas que aplica el motor

- Usar una habilidad es la acción del turno. Contraataques, improvisados e interrupciones siguen siendo ataques básicos.
- Los efectos al acertar los recibe quien se lleva el golpe (también quien se interpuso), en todos los resultados donde la spec
  original dice «y los efectos». Si el ataque se esquiva o se evita, no hay efectos.
- **Duración:** un efecto de 2 turnos acompaña los **dos próximos turnos propios** de quien lo recibe y se va al empezar el
  tercero. *(Llamada mía.)*
- Cada modificador, fijo o en %, dice si va a la tirada, al máximo del dado o a los dos; solo los que tocan el máximo cambian
  la Reacción. Los debuffs de Disparo certero van **a los dos** (la spec original dice que un debuff de V cambia la Reacción) y
  la mejora de Batido, **a la tirada**. Un dado nunca queda por debajo de 0. Redondeo al más cercano, una sola vez.
- El mismo efecto se renueva, no se apila. El debuff y el quebrado de una parte son efectos distintos y se suman.
- Los debuffs sin duración quedan hasta el final; el resumen dice con cuáles terminó cada uno.
- **Sangrado:** se aplica al empezar el turno de quien lo tiene; si lo deja sin HP, no actúa.
- **Concentración:** es gratis y la inteligencia la intenta al empezar su turno. Tira la probabilidad; si sale, el enemigo que su
  bando elija tiene un ataque básico gratis. Después actúa, y puede usar la habilidad en ese mismo turno. Mientras dura: +20 %
  de daño recibido y, en cada ataque recibido, 80 % de perderla si le pega y 40 % si no. Se termina al usar la habilidad que la
  pedía.

### Inteligencia y registro

- Las habilidades compiten con los ataques básicos en la misma lista de puntajes. Cuenta daño, crítico, probabilidad de dejar
  fuera de combate, valor de los debuffs y de las mejoras mientras duren, y el maná que gasta.
- Concentrarse se puntúa contra el riesgo de la interrupción.
- Para elegir la parte del cuerpo compara cuánto le conviene cada una contra ese objetivo. Cuando no puede calcular exacto,
  estima y marca «≈».
- Los pesos son criterio de quien lo construya, probados con casos: contra un enemigo que gana por velocidad apunta a la pierna;
  contra uno que pega fuerte, al brazo.
- El registro cuenta concentración, interrupción, uso, costo y maná que queda, cada tirada de la tabla de azar, efectos que
  empiezan, hacen daño y terminan.

### Armar la pelea

- Una ficha, mini-ficha o modelo trae sus habilidades con datos de combate.
- En «Editar a …» se prenden y apagan, y se pueden **sumar habilidades del catálogo** (también a un enemigo rápido). Todo sobre
  la copia.

### Botón de ejemplos

En el catálogo de habilidades, para el GM en un mundo Rolleandou: **«Agregar habilidades de ejemplo»**. Crea Batido de
velocidad y Disparo certero (privadas). No duplica una que ya exista con el mismo nombre. Disparo certero se crea **sin costo**,
porque la spec no dice ninguno; se puede editar.

## Entrega 2: Lazo curativo y Maná del invocado

- Tipos **curación** y **pasiva**; curación fija o en % del HP máximo, al instante o por turno.
- **Sostenidas** con costo por turno. Establecerla es la acción de ese turno y cura y cobra en el momento; después se cobra y
  cura al empezar cada turno de quien la mantiene, que además actúa normal. La inteligencia puede soltarla. *(El momento del
  primer cobro es llamada mía.)*
- **Valor por punto** de un recurso: el costo se divide por ese valor y se redondea hacia arriba. *(Redondeo: llamada mía.)*
- **Quitar debuffs.**
- El botón de ejemplos suma las dos habilidades.

La entrega 2 tiene su propio plan, después de que la persona usuaria pruebe la 1.

## Restricciones

- Gratis: sin servicios pagos. El motor sigue siendo puro y corre en el navegador; la misma semilla da la misma pelea.
- La base está en producción con datos reales: respaldo antes de `db push`; no se tocan los mapas ni su niebla.
- El móvil muestra el formulario usable; la pantalla sigue `docs/DESIGN.md`.

## Pruebas

- Motor: Batido (tirada sí, Reacción no; duración), Disparo certero con tiradas fijas (cada parte, quebrado, sin efectos al
  esquivar, con efectos al bloquear), concentración (interrupción, 80/40, +20 %), sangrado que derriba, renovación.
- Una pelea sin habilidades con una semilla fija da los mismos eventos que antes.
- Inteligencia: elige la parte; no usa lo que no puede pagar.
- pgTAP: permisos, forma de `combat` y que cada copia la conserve.
- e2e: el GM agrega los ejemplos, los suma a un combatiente, corre una pelea y los ve en el registro; la ficha no cambia.

## Queda a criterio de quien lo construya

La forma exacta del JSON y de los eventos, los pesos de la inteligencia y la disposición visual del formulario.
