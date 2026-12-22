# Base de fábrica: textos de las 8 plantillas de página

**Estado: borrador. Falta que lo aprueben Tamara y Alejo.** Son los textos que carga «Empezar con la base» en Ajustes, Plantillas. Todo es inventado y genérico.

Cómo leerlo:

- Los **datos** son los renglones del panel del costado y nacen vacíos. Las **secciones** son los títulos de la página, con una línea de ayuda que el GM reemplaza por su texto.
- La página entera nace oculta. Lo marcado **solo GM** sigue oculto aunque el GM revele la página.
- Las líneas de ayuda de las demás secciones sí se ven al revelar la página: conviene reemplazarlas o borrarlas antes.
- Para corregir algo, anotalo acá. El texto que usa la aplicación está en `src/lib/templates/base.ts` y se cambia en los dos lados.

## 1. Personaje

Tipo: **Personaje**. «Alguien de la historia: quién es, cómo se comporta y qué esconde.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Ocupación | Texto | Todos |
| Dónde vive | Texto | Todos |
| Edad | Texto | Todos |
| Situación | Elegir: Con vida, Murió, Desapareció | Todos |
| Actitud con el grupo | Elegir: Amistosa, Neutral, Desconfiada, Hostil | **Solo GM** |
| Qué busca | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Aspecto | Lo primero que se nota: la ropa, un gesto, algo que siempre lleva. | Todos |
| Cómo habla | El tono que usa y una frase que repite. | Todos |
| Con quién se trata | Familia, amistades y rivales que todos conocen. | Todos |
| Secretos | Qué oculta y quién más lo sabe. | **Solo GM** |
| En la partida | Qué ofrece, qué pide a cambio y qué hace si le dicen que no. | **Solo GM** |

Queda oculto: Actitud con el grupo, Qué busca, Secretos, En la partida.

Aprobada por: Tamara [ ] · Alejo [ ]

## 2. Lugar

Tipo: **Lugar**. «Una ciudad, un edificio o una zona para visitar.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Tipo de lugar | Elegir: Ciudad, Pueblo, Edificio, Zona natural, Ruina | Todos |
| Clima | Texto | Todos |
| Quién manda | Texto | Todos |
| Quiénes viven ahí | Texto | Todos |
| Peligro | Elegir: Bajo, Medio, Alto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Primera impresión | Qué se ve, qué se oye y a qué huele al llegar. | Todos |
| Para visitar | Dos o tres sitios que llaman la atención. | Todos |
| Gente conocida | Con quién conviene hablar y dónde encontrarla. | Todos |
| Rumores | Lo que se cuenta en la calle, sea cierto o no. | Todos |
| Secretos | Qué hay detrás de los rumores y qué nadie menciona. | **Solo GM** |
| Qué puede pasar | Una escena lista para cuando llegue el grupo. | **Solo GM** |

Queda oculto: Peligro, Secretos, Qué puede pasar.

Aprobada por: Tamara [ ] · Alejo [ ]

## 3. Objeto

Tipo: **Objeto**. «La historia de un objeto. Sus números van en el Catálogo.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Tipo de objeto | Elegir: Arma, Protección, Herramienta, Joya, Documento, Otro | Todos |
| Quién lo tiene | Texto | Todos |
| Cuánto vale | Texto | Todos |
| Qué hace en realidad | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Aspecto | De qué está hecho, cuánto pesa y qué marcas tiene. | Todos |
| Para qué sirve | Lo que cualquiera notaría al usarlo. | Todos |
| Su historia | Quién lo hizo y por qué manos pasó. | Todos |
| Secretos | Qué cuesta usarlo y quién lo está buscando. | **Solo GM** |

Queda oculto: Qué hace en realidad, Secretos.

Aprobada por: Tamara [ ] · Alejo [ ]

## 4. Conocimiento

Tipo: **Conocimiento**. «Algo que se sabe del mundo, y cuánto hay de cierto.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Tema | Elegir: Historia, Magia, Religión, Costumbres, Ciencia | Todos |
| Dónde se aprende | Texto | Todos |
| Qué tan cierto es | Elegir: Cierto, Cierto a medias, Falso | **Solo GM** |
| Quién sabe la verdad | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Lo que se sabe | La versión que contaría cualquier persona. | Todos |
| De dónde viene | Un libro, una leyenda, un testigo. | Todos |
| La verdad | Qué parte está mal contada y por qué. | **Solo GM** |
| Cómo descubrirla | Tres pistas que el grupo puede encontrar. | **Solo GM** |

Queda oculto: Qué tan cierto es, Quién sabe la verdad, La verdad, Cómo descubrirla.

Aprobada por: Tamara [ ] · Alejo [ ]

## 5. Mecánica

Tipo: **Mecánica**. «Una regla de la mesa, explicada corto y con un ejemplo.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Cuándo se usa | Texto | Todos |
| Qué se tira | Texto | Todos |
| Quién la usa | Elegir: Jugadores, GM, Todos | Todos |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| En pocas palabras | La regla en una o dos frases. | Todos |
| Paso a paso | Qué se hace primero, qué sigue y cómo termina. | Todos |
| Ejemplo | Una jugada inventada, de principio a fin. | Todos |
| Notas del GM | Dificultades de referencia y qué hacer cuando la regla no alcanza. | **Solo GM** |

Queda oculto: Notas del GM.

Aprobada por: Tamara [ ] · Alejo [ ]

## 6. Criatura

Tipo: **Criatura**. «Cómo es y cómo vive una criatura. Sus números van en el Bestiario.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Tipo de criatura | Elegir: Animal, Planta, Espíritu, Constructo, Otra | Todos |
| Tamaño | Elegir: Pequeño, Mediano, Grande, Enorme | Todos |
| Dónde vive | Texto | Todos |
| Peligro | Elegir: Bajo, Medio, Alto | **Solo GM** |
| Punto débil | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Aspecto | Qué se ve de lejos y qué se nota recién de cerca. | Todos |
| Costumbres | Qué come, cuándo sale y si anda sola. | Todos |
| Señales | Huellas, ruidos y restos que avisan que está cerca. | Todos |
| Qué quiere | Por qué ataca y qué la haría irse. | **Solo GM** |
| En combate | Cómo empieza, a quién elige y cuándo huye. | **Solo GM** |

Queda oculto: Peligro, Punto débil, Qué quiere, En combate.

Aprobada por: Tamara [ ] · Alejo [ ]

## 7. Evento

Tipo: **Evento**. «Algo que pasó, está pasando o está por pasar.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Cuándo | Texto | Todos |
| Dónde | Texto | Todos |
| Estado | Elegir: Por venir, En curso, Terminó | Todos |
| Quién lo provocó | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Qué pasó | Los hechos, como los contaría alguien que estuvo ahí. | Todos |
| Quiénes estuvieron | Las personas y grupos que tomaron parte. | Todos |
| Qué cambió | Qué es distinto desde entonces. | Todos |
| Lo que nadie vio | Lo que pasó en realidad y quién lo tapa. | **Solo GM** |
| Si nadie hace nada | Qué ocurre después si el grupo no se mete. | **Solo GM** |

Queda oculto: Quién lo provocó, Lo que nadie vio, Si nadie hace nada.

Aprobada por: Tamara [ ] · Alejo [ ]

## 8. Facción

Tipo: **Facción**. «Un gremio, una orden o una banda, con lo que muestra y lo que trama.»

| Dato | Se completa con | Quién lo ve |
|---|---|---|
| Lema | Texto | Todos |
| Sede | Texto | Todos |
| Quién la dirige | Texto | Todos |
| Tamaño | Elegir: Un puñado, Decenas, Cientos, Miles | Todos |
| Qué piensa del grupo | Elegir: Aliada, Neutral, Rival | **Solo GM** |
| Qué quiere en realidad | Texto | **Solo GM** |

| Sección | Línea de ayuda | Quién la ve |
|---|---|---|
| Qué se dice de ella | Su fama y cómo se reconoce a su gente. | Todos |
| Cómo se organiza | Rangos, reglas y qué hace falta para entrar. | Todos |
| Aliados y rivales | Con quién se lleva bien y con quién no. | Todos |
| Planes | Qué prepara y cuál es el próximo paso. | **Solo GM** |
| Puntos débiles | Qué la divide por dentro y qué teme perder. | **Solo GM** |

Queda oculto: Qué piensa del grupo, Qué quiere en realidad, Planes, Puntos débiles.

Aprobada por: Tamara [ ] · Alejo [ ]
