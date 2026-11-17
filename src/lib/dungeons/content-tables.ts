import type { Danger, Light, RoomType } from "./types";

// Las tablas de frases y de pines del generador de contenido de salas (mazmorras 1b). Solo datos, sin lógica:
// para sumar variedad alcanza con agregar líneas a las listas (la lógica está en room-content.ts).
// Los textos son descriptivos y no se dirigen a nadie («el grupo», no «vos»). Cada lista tiene al menos 6
// variantes y content-tables.test.ts vigila que no se repitan ni se pasen de los límites.

/** Una frase para armar descripciones. `{tam}` se reemplaza por el adjetivo de tamaño (con el género de la frase). */
export type Phrase = {
  text: string;
  /** Solo en las aperturas: el género del sustantivo, para concordar `{tam}`. */
  gender?: "m" | "f";
  /** Solo se usa en salas de al menos estas casillas de área. */
  minArea?: number;
  /** Solo se usa en salas de a lo sumo estas casillas de área. */
  maxArea?: number;
  /** Solo se usa en salas con alguna de estas luces (sin esto, con cualquiera). */
  light?: readonly Light[];
};

type Limits = Pick<Phrase, "minArea" | "maxArea" | "light">;

// Frases que dependen de la luz: lo que se ve (telarañas, brillos) pide algo de luz; el fuego encendido, también;
// los braseros y antorchas apagados o vacíos no van con la sala bien iluminada.
const SEEN: Limits = { light: ["dim", "lit"] };
const FIRE_LIT: Limits = { light: ["dim", "lit"] };
const FIRE_OUT: Limits = { light: ["dark", "dim"] };

const m = (text: string, limits: Limits = {}): Phrase => ({
  text,
  gender: "m",
  ...limits,
});
const f = (text: string, limits: Limits = {}): Phrase => ({
  text,
  gender: "f",
  ...limits,
});
const p = (text: string, limits: Limits = {}): Phrase => ({
  text,
  ...limits,
});

/** Un pin posible: etiqueta (en singular: la cantidad se muestra aparte), notas y, si no es 1, rango de cantidad. */
export type PinEntry = readonly [label: string, notes: string, qMin?: number, qMax?: number];

// --- Peligro, luz y alturas por tipo de sala -------------------------------------------------------------

type Weights<T> = readonly (readonly [T, number])[];

export const DANGER_WEIGHTS: Record<RoomType, Weights<Danger>> = {
  entrance: [["safe", 1]],
  rest: [["safe", 1]],
  boss: [["deadly", 1]],
  corridor: [
    ["safe", 50],
    ["low", 35],
    ["medium", 15],
  ],
  chamber: [
    ["safe", 5],
    ["low", 25],
    ["medium", 40],
    ["high", 25],
    ["deadly", 5],
  ],
  treasure: [
    ["safe", 20],
    ["low", 40],
    ["medium", 30],
    ["high", 10],
  ],
  other: [
    ["safe", 20],
    ["low", 30],
    ["medium", 30],
    ["high", 20],
  ],
};

export const LIGHT_WEIGHTS: Record<RoomType, Weights<Light>> = {
  entrance: [
    ["lit", 50],
    ["dim", 40],
    ["dark", 10],
  ],
  corridor: [
    ["dark", 50],
    ["dim", 40],
    ["lit", 10],
  ],
  chamber: [
    ["dim", 40],
    ["dark", 35],
    ["lit", 25],
  ],
  treasure: [
    ["dim", 40],
    ["lit", 35],
    ["dark", 25],
  ],
  boss: [
    ["dim", 40],
    ["dark", 30],
    ["lit", 30],
  ],
  rest: [
    ["lit", 50],
    ["dim", 45],
    ["dark", 5],
  ],
  other: [
    ["dim", 34],
    ["dark", 33],
    ["lit", 33],
  ],
};

/** Alturas posibles en metros (múltiplos de medio metro). */
export const HEIGHTS: Record<RoomType, readonly number[]> = {
  entrance: [3, 3.5, 4],
  corridor: [2.5, 3, 3.5],
  chamber: [2.5, 3, 3.5, 4],
  treasure: [2.5, 3, 3.5],
  boss: [5, 5.5, 6, 6.5, 7, 7.5, 8],
  rest: [2.5, 3, 3.5],
  other: [2.5, 3, 3.5, 4],
};

// --- Adjetivos de tamaño (masculino, femenino) --------------------------------------------------------------

export const SIZE_ADJECTIVES = {
  tiny: ["minúsculo", "minúscula"],
  small: ["pequeño", "pequeña"],
  medium: ["", ""],
  large: ["amplio", "amplia"],
  huge: ["enorme", "enorme"],
} as const;

export const CORRIDOR_ADJECTIVES = {
  long: ["largo", "larga"],
  short: ["corto", "corta"],
  narrow: ["estrecho", "estrecha"],
  wide: ["ancho", "ancha"],
} as const;

// --- Aperturas de la descripción (qué es el lugar) -------------------------------------------------------------

export const OPENINGS: Record<RoomType, readonly Phrase[]> = {
  entrance: [
    f("Una {tam} entrada de piedra labrada, desgastada por el paso del tiempo."),
    m("Un {tam} vestíbulo de techo abovedado y paredes ennegrecidas."),
    f("Una {tam} antesala de muros toscos, con el suelo cubierto de polvo."),
    m("Un {tam} recibidor excavado en la roca, de aire frío y quieto."),
    f("Una {tam} sala de acceso, con marcas de uso por todo el suelo."),
    m("Un {tam} atrio de columnas gastadas y bóveda agrietada.", { minArea: 4 }),
    f("Una {tam} cámara de entrada, con restos de lo que fue una guardia."),
    m("Un {tam} zaguán de adoquines rotos que da paso al interior."),
  ],
  chamber: [
    f("Una {tam} cámara de muros de piedra húmeda."),
    f("Una {tam} sala de techo abovedado y paredes cubiertas de moho."),
    f("Una {tam} habitación de suelo irregular y paredes agrietadas."),
    m("Un {tam} salón de piedra tosca, con restos de mobiliario.", { minArea: 4 }),
    f("Una {tam} cueva tallada a mano, de aire pesado."),
    f("Una {tam} cámara de ladrillos oscuros, con el suelo cubierto de escombros."),
    m("Un {tam} recinto de paredes lisas y esquinas llenas de telarañas.", SEEN),
    f("Una {tam} sala cuyo techo se sostiene con vigas carcomidas."),
    m("Un {tam} depósito de paredes de roca, con marcas de viejas estanterías."),
  ],
  corridor: [
    m("Un pasillo {tam} de piedra gastada."),
    m("Un pasillo {tam} de techo abovedado y paredes húmedas."),
    f("Una galería {tam} de arcos de piedra, ennegrecida por el humo."),
    m("Un corredor {tam} de suelo desparejo."),
    m("Un pasaje {tam} excavado en la roca viva."),
    f("Una galería {tam} de muros de ladrillo cubiertos de salitre."),
    m("Un corredor {tam} de piedras sueltas y charcos."),
    m("Un pasadizo {tam} de paredes toscas y suelo polvoriento."),
  ],
  treasure: [
    f("Una {tam} cámara del tesoro, de aire solemne y cerrado."),
    f("Una {tam} bóveda de piedra reforzada, hecha para guardar cosas valiosas."),
    m("Un {tam} depósito sellado, con estantes de piedra en las paredes."),
    f("Una {tam} sala de ofrendas, con nichos tallados en los muros."),
    m("Un {tam} almacén de contrabandistas, lleno de cajas viejas."),
    f("Una {tam} cripta familiar, con sarcófagos y ofrendas.", { minArea: 6 }),
    f("Una {tam} cámara acorazada, con una puerta más gruesa de lo normal."),
    m("Un {tam} cuarto de guardia convertido en depósito de botín."),
  ],
  boss: [
    f("Una {tam} sala del trono, de techo muy alto y columnas rotas.", { minArea: 12 }),
    f("Una {tam} cámara ceremonial marcada con símbolos que ya nadie entiende."),
    m("Un {tam} salón de batalla, con el suelo manchado y arañado."),
    f("Una {tam} guarida de paredes ennegrecidas y huesos amontonados."),
    m("Un {tam} santuario profanado, con un altar partido al fondo.", { minArea: 6 }),
    f("Una {tam} arena subterránea de suelo apisonado y marcas de garras.", { minArea: 12 }),
    f("Una {tam} cripta mayor, con tumbas abiertas y huesos esparcidos."),
    f("Una {tam} sala de rituales, con restos de velas y cera sobre el piso."),
  ],
  rest: [
    f("Una {tam} sala tranquila, apartada del resto, con un rincón para descansar."),
    m("Un {tam} refugio seco, de suelo barrido y paredes firmes."),
    f("Una {tam} alcoba austera, con lugar para acampar con cierta comodidad."),
    f("Una {tam} cámara con un hogar de piedra en un extremo."),
    m("Un {tam} rincón resguardado, casi sin corrientes de aire."),
    m("Un {tam} dormitorio de guardia, con camastros de piedra."),
    f("Una {tam} capilla humilde, donde el ruido de afuera casi no llega."),
    f("Una {tam} sala de descanso que alguien acondicionó alguna vez."),
  ],
  other: [
    f("Una {tam} sala de uso incierto, con rastros de varias épocas."),
    m("Un {tam} espacio de forma irregular, difícil de ubicar en el complejo."),
    f("Una {tam} cámara sin una función clara, de roca desnuda."),
    m("Un {tam} cuarto de servicio, con ganchos y soportes en las paredes."),
    f("Una {tam} sala de piedra con una bóveda despareja."),
    m("Un {tam} taller abandonado, con marcas de herramientas en el suelo.", { minArea: 4 }),
    f("Una {tam} despensa vieja, con estantes que cayeron hace mucho."),
    m("Un {tam} calabozo, con argollas oxidadas en la pared."),
  ],
};

// --- Luz: lo que anota el GM y lo que perciben los personajes --------------------------------------------------

export const LIGHT_DESCRIPTIONS: Record<Light, readonly string[]> = {
  dark: [
    "No hay ninguna fuente de luz: sin antorcha o magia, el grupo avanza a ciegas.",
    "La oscuridad es total y hace falta luz propia para ver algo.",
    "Todo está a oscuras y la luz de afuera no llega hasta este lugar.",
    "Sin luz propia, solo se adivinan los bultos más cercanos.",
    "Está completamente a oscuras, salvo por lo que ilumine el grupo.",
    "Ninguna lámpara arde acá y la oscuridad lo domina todo.",
  ],
  dim: [
    "Una luz tenue y temblorosa deja buena parte del lugar en penumbra.",
    "Hay apenas la luz justa para moverse, pero las esquinas quedan en sombras.",
    "La penumbra permite ver formas, pero no detalles lejanos.",
    "Unas pocas llamas bajas dan una luz débil y amarillenta.",
    "Un resplandor pálido e incierto deja todo entre sombras.",
    "La luz es escasa: se distingue el contorno de las cosas, no los detalles.",
  ],
  lit: [
    "Antorchas firmes en las paredes dan luz de sobra para verlo todo con claridad.",
    "Está bien iluminado: no hay rincones donde esconderse a simple vista.",
    "Un brasero encendido llena el lugar de una luz cálida y pareja.",
    "La luz es abundante y deja ver cada detalle.",
    "Unas lámparas de aceite encendidas iluminan todo el lugar.",
    "Un resplandor mágico y constante ilumina cada rincón.",
  ],
};

export const LIGHT_SENSES: Record<Light, readonly string[]> = {
  dark: [
    "La oscuridad es tan completa que cuesta saber dónde terminan las paredes.",
    "No hay nada de luz: solo se deja ver lo que ilumina el grupo.",
    "En la negrura, cada ruido parece más cercano de lo que es.",
    "La luz de las antorchas apenas le arranca unos pasos de piedra a las sombras.",
    "Más allá del alcance de la luz, todo es negro.",
    "La oscuridad parece espesa, casi palpable.",
  ],
  dim: [
    "Una luz débil deja las esquinas hundidas en sombras.",
    "Las sombras se alargan y se mueven con cada parpadeo de la luz.",
    "En la penumbra, las formas se confunden unas con otras.",
    "Apenas hay luz para distinguir los contornos.",
    "Un resplandor cansado y amarillento lo cubre todo.",
    "La penumbra vuelve dudosas las distancias.",
  ],
  lit: [
    "La luz es clara y deja ver cada detalle de las paredes.",
    "Las llamas de las antorchas dibujan sombras nítidas sobre la piedra.",
    "Todo se ve con nitidez, hasta las grietas más finas del muro.",
    "Una luz estable y cálida baña el lugar.",
    "No hay rincón que escape a la luz.",
    "El resplandor hace brillar la piedra húmeda de las paredes.",
  ],
};

// --- Detalles (olor, sonido, mobiliario) para el GM ------------------------------------------------------------

export const DETAILS: Record<RoomType, readonly Phrase[]> = {
  entrance: [
    p("Junto a la pared hay un soporte para antorchas, vacío y oxidado.", FIRE_OUT),
    p("El suelo muestra huellas viejas y nuevas que se mezclan; vale la pena revisarlas."),
    p("Un banco de piedra pegado a un muro sirve para dejar a alguien de guardia.", { minArea: 4 }),
    p("En una pared quedan restos de un cartel o una inscripción casi borrada."),
    p("Las losas del piso están gastadas en el centro por el paso de mucha gente."),
    p("Un arco de piedra marca el paso hacia el interior."),
    p("Un olor a tierra mojada delata que la humedad del exterior llega hasta acá."),
    p("El techo está ennegrecido por el humo de antorchas que ya nadie enciende.", FIRE_OUT),
    p("Quedan restos de una barricada que alguien intentó levantar.", { minArea: 4 }),
    p("Un viejo pedestal de piedra, sin estatua, marca el centro del lugar.", { minArea: 4 }),
  ],
  chamber: [
    p("Una mesa de piedra volcada y varias astillas son todo lo que queda del mobiliario.", {
      minArea: 4,
    }),
    p("El suelo está cubierto de huesos viejos y trozos de cerámica."),
    p("En el centro hay un brasero apagado, lleno de ceniza fría.", { minArea: 4, ...FIRE_OUT }),
    p("Las paredes están cubiertas de salitre y de arañazos profundos."),
    p("Un olor a moho y a tela podrida se pega a la garganta."),
    p("Un goteo constante cae desde una grieta del techo y forma un charco."),
    p("Quedan restos de un campamento: mantas podridas, una olla rota y huesos de comida."),
    p("Una columna partida yace atravesada en el suelo y obliga a rodearla.", { minArea: 6 }),
    p("El eco de cualquier ruido rebota con fuerza en las paredes desnudas."),
  ],
  corridor: [
    p("En un tramo, el techo se descascara y deja caer polvo y piedritas."),
    p("Las paredes tienen soportes de antorcha vacíos a intervalos regulares.", {
      minArea: 3,
      ...FIRE_OUT,
    }),
    p("El suelo tiene surcos de ruedas, como si por acá pasaran carretas.", { minArea: 3 }),
    p("Una grieta en la pared deja pasar un hilo de aire frío."),
    p("Se acumulan telarañas gruesas en los rincones del techo.", SEEN),
    p("Hay charcos de agua estancada que reflejan lo poco que se ve.", SEEN),
    p("Las piedras del suelo están flojas y suenan huecas al pisarlas."),
    p("Una raya de hollín recorre la pared, como si alguien hubiera arrastrado una antorcha."),
  ],
  treasure: [
    p("Estantes de piedra recorren las paredes y guardan objetos cubiertos de polvo.", {
      minArea: 4,
    }),
    p("El suelo conserva marcas donde antes había cofres que alguien se llevó."),
    p("Un pedestal central, bajo y vacío, tiene un halo de polvo alrededor.", { minArea: 4 }),
    p("Las paredes tienen nichos tallados, algunos tapados con losas."),
    p("Un olor a aceite y a metal oxidado llena el lugar."),
    p("El polvo es tan espeso que cada huella queda grabada con claridad."),
    p("Una inscripción sobre la entrada advierte a los codiciosos con palabras casi borradas."),
    p("El techo está reforzado con vigas de hierro negro."),
  ],
  boss: [
    p("Un estrado elevado sostiene una silla enorme, de piedra o de madera ennegrecida.", {
      minArea: 9,
    }),
    p("El suelo muestra huellas de combates, con manchas oscuras y armas partidas."),
    p("En las paredes cuelgan tapices rotos que alguna vez mostraron escenas de gloria.", {
      minArea: 6,
    }),
    p("Un círculo de símbolos antiguos está grabado en el centro del piso.", { minArea: 9 }),
    p("Montones de huesos limpios forman una cama o un nido en un rincón."),
    p("Las columnas que sostienen el techo están marcadas por garras o por golpes gigantescos.", {
      minArea: 9,
    }),
    p(
      "Unas antorchas negras en soportes de hierro parecen arder con una llama más fría.",
      FIRE_LIT,
    ),
    p("El aire vibra levemente, como si algo grande respirara cerca."),
    p("Las paredes tienen surcos profundos, como si algo las hubiera arañado durante años."),
    p("Una grieta recorre el piso de pared a pared y deja pasar un aire helado."),
  ],
  rest: [
    p("Hay camastros improvisados con mantas viejas pero secas.", { minArea: 4 }),
    p("Un hogar de piedra con restos de leña permite encender una fogata sin demasiado humo.", {
      minArea: 4,
    }),
    p("Un barril con agua limpia y algo de leña seca esperan en un rincón."),
    p("Las paredes tienen clavijas para colgar capas y mochilas."),
    p("En un nicho hay velas a medio consumir y un cuenco con sal."),
    p("El suelo está barrido y el aire casi no se mueve: es un buen lugar para dormir."),
    p("Alguien dejó escrito con tiza en la pared: «Descansá, viajero, pero no te duermas»."),
    p("Un banco largo de piedra, pulido por muchos que se sentaron antes, recorre una pared."),
  ],
  other: [
    p("Hay ganchos y soportes de hierro en las paredes, sin nada colgado."),
    p("Una mesa de trabajo rota ocupa un rincón, con restos de herramientas.", { minArea: 4 }),
    p("El suelo tiene un desagüe central cubierto de óxido.", { minArea: 4 }),
    p("Una cuerda podrida cuelga de una argolla en el techo."),
    p("Unas losas del piso están grabadas con símbolos que no significan nada para el grupo."),
    p("Quedan estantes vacíos y cajas rotas contra la pared.", { minArea: 4 }),
    p("El techo gotea sobre un balde oxidado, vacío desde hace años."),
    p("Se huele a aceite quemado y a tela vieja."),
  ],
};

// --- Texto para leer en voz alta: lo que perciben los personajes (sin revelar trampas ni secretos) -----------

export const READ_SEEN: Record<RoomType, readonly Phrase[]> = {
  entrance: [
    p("El aire es frío y huele a tierra mojada."),
    p("Se oye el eco de los pasos rebotando contra la piedra."),
    p("El suelo está cubierto de polvo, salvo por unas huellas que van hacia adentro."),
    p("Una corriente suave de aire trae un olor a cerrado desde más adentro."),
    p("Las paredes están cubiertas de arañazos y marcas, algunas muy viejas."),
    p("Un silencio pesado se asienta apenas se cruza el umbral."),
    p("Hay restos de antorchas apagadas tiradas junto a la pared.", FIRE_OUT),
    p("Del interior llega un goteo lejano y regular."),
  ],
  chamber: [
    p("El aire está cargado de humedad y se oye un goteo constante."),
    p("Hay escombros y piedras caídas esparcidos por el suelo."),
    p("Un olor rancio, entre moho y hierro, flota en el aire."),
    p("El eco devuelve cada ruido un poco más tarde de lo esperado."),
    p("Las paredes están manchadas de salitre y de algo más oscuro."),
    p("Una corriente de aire frío roza la nuca sin que se sepa de dónde viene."),
    p("Algo cruje bajo los pies: huesos pequeños y astillas."),
    p("El silencio es tan denso que se oye la propia respiración."),
  ],
  corridor: [
    p("Los pasos resuenan largos contra las paredes de piedra."),
    p("El aire es frío y se nota una leve corriente que viene de adelante."),
    p("Gotea agua de algún punto del techo, con un ritmo parejo."),
    p("Hay telarañas gruesas colgando de las paredes.", SEEN),
    p("El suelo está resbaladizo en algunos tramos."),
    p("Se huele a humedad y a piedra mojada."),
    p("Se oye un rumor lejano, imposible de ubicar."),
    p("Unas ratas huyen chillando apenas se acerca el grupo."),
  ],
  treasure: [
    p("El aire huele a metal viejo y a polvo antiguo."),
    p("Todo está en un silencio casi respetuoso."),
    p("Algunos objetos brillan apenas bajo el polvo acumulado.", SEEN),
    p("Hay arcones y estantes que parecen intactos desde hace siglos."),
    p("Un olor dulzón a aceite y cera flota en el lugar."),
    p("El suelo es de piedra pulida, mucho más cuidada que el resto del complejo."),
    p("Cada paso levanta un polvo fino que tarda en asentarse."),
    p("Se siente que este lugar fue pensado para guardar algo importante."),
  ],
  boss: [
    p("Un silencio pesado y expectante lo llena todo."),
    p("El aire es denso y cuesta respirar con normalidad."),
    p("Un olor a ceniza y a hierro viejo satura el ambiente."),
    p("Se escucha un rumor grave, casi un latido, que viene de las paredes."),
    p("El suelo está marcado por huellas de combates antiguos."),
    p("Una sensación de ser observados recorre al grupo desde que cruza la puerta."),
    p("El eco de los pasos suena enorme en este lugar."),
    p("Montones de huesos y de armas rotas se apilan contra los muros."),
  ],
  rest: [
    p("Reina una calma extraña, casi doméstica, después de todo lo anterior."),
    p("El aire es seco y huele a cenizas frías y a madera."),
    p("Los ruidos de afuera llegan apagados, como desde muy lejos."),
    p("Se siente un alivio inesperado: nada parece acechar acá."),
    p("Hay un rincón con el suelo barrido, como si alguien lo cuidara."),
    p("Un leve aroma a hierbas secas flota en el ambiente."),
    p("El silencio es cómodo, solo roto por algún crujido de la piedra."),
    p("El lugar invita a sentarse y a respirar un rato."),
  ],
  other: [
    p("El aire tiene un olor difícil de definir, entre polvo y óxido."),
    p("Se oyen crujidos leves en las paredes, como si la piedra se acomodara."),
    p("Hay marcas en el suelo que sugieren que algo se arrastró por acá hace tiempo."),
    p("El lugar guarda un silencio extraño, ni cómodo ni hostil."),
    p("Unas goteras forman pequeños charcos sobre el suelo."),
    p("Una pared está cubierta de pintadas viejas, casi borradas."),
    p("Un olor a aceite quemado flota apenas perceptible."),
    p("Hay herrumbre en las argollas y los soportes de las paredes."),
  ],
};

// --- Pines ---------------------------------------------------------------------------------------------------

/** Enemigos comunes, por el peligro de la sala. */
export const ENEMIES: Record<"low" | "medium" | "high" | "deadly", readonly PinEntry[]> = {
  low: [
    ["Rata gigante", "Chillan y muerden en enjambre; huyen si cae la mitad."],
    ["Esqueleto viejo", "Frágil y torpe: se despedaza con golpes contundentes."],
    ["Goblin merodeador", "Atacan por sorpresa y escapan si van perdiendo."],
    ["Kobold", "Pelean en grupo y conocen bien los rincones del lugar."],
    ["Murciélago voraz", "Salen en bandada si hay ruido o una luz brusca."],
    ["Araña de cueva", "Sus telarañas dificultan el paso y los movimientos."],
    ["Cultista novato", "Poco entrenado: se rinde si el combate se pone feo."],
    ["Zombi lento", "Resiste mucho daño, pero casi no se mueve."],
  ],
  medium: [
    ["Bandido veterano", "Disciplinado: busca flanquear y apunta a quien parece más débil."],
    ["Gnoll cazador", "Rápido y cruel; sigue el rastro por el olor."],
    ["Esqueleto arquero", "Dispara de lejos y se retira en cuanto lo alcanzan."],
    ["Orco saqueador", "Fuerte y brutal; ataca sin pensar demasiado."],
    ["Cultista fanático", "Lucha hasta el final y reza mientras pelea."],
    ["Hombre lagarto", "Sigiloso: se mueve bien por charcos y agua."],
    ["Lobo huargo", "Ataca en manada y trata de derribar a su presa."],
    ["Necrófago", "Su toque paraliza y su olor avisa desde lejos."],
  ],
  high: [
    ["Ogro", "Golpea con enorme fuerza, pero es torpe y lento."],
    ["Troll de cueva", "Se regenera salvo que lo quemen o lo disuelvan con ácido."],
    ["Caballero no muerto", "Armadura pesada y espada oxidada; no siente miedo."],
    ["Hechicero oscuro", "Lanza hechizos desde atrás de sus guardias."],
    ["Gárgola", "Se hace pasar por estatua hasta que el grupo da la espalda."],
    ["Minotauro", "Embiste con furia y conoce el lugar mejor que nadie."],
    ["Espectro", "Atraviesa las paredes y drena fuerzas con el toque."],
    ["Gólem de piedra", "Casi inmune a los golpes comunes; lento, pero implacable."],
  ],
  deadly: [
    ["Caballero de la muerte", "Comanda a los muertos cercanos y no sabe retroceder."],
    ["Liche menor", "Lanza conjuros poderosos y se teletransporta si está en apuros."],
    ["Quimera", "Ataca con tres cabezas, una de ellas con aliento de fuego."],
    ["Elemental de fuego", "Prende fuego a todo lo que toca; el agua lo debilita."],
    ["Gólem de hierro", "Su cuerpo resiste casi todo: solo cede a golpes pesados o a la magia."],
    ["Vampiro astuto", "Seduce, huye en forma de niebla y se cura con la sangre."],
    ["Hidra", "Cada cabeza cortada vuelve a crecer si no se quema la herida."],
    ["Demonio menor", "Miente con facilidad y cumple pactos solo a su favor."],
  ],
};

export const BOSSES: readonly PinEntry[] = [
  [
    "Señor de la cripta",
    "Un no muerto antiguo que comanda a sus esbirros desde el centro de la sala.",
  ],
  [
    "Hechicera corrupta",
    "Combate a distancia y huye por un pasadizo propio si pierde la mitad de su fuerza.",
  ],
  ["Rey caído", "Un rey de otro tiempo, vestido con una armadura que ya no es de este mundo."],
  ["Dragón joven", "Domina la sala desde arriba y usa su aliento cuando el grupo se junta."],
  ["Archimago renegado", "Tiene defensas mágicas preparadas y teletransporta a sus enemigos."],
  ["Gran ogro", "Ruge, arroja escombros y rompe todo lo que tiene cerca."],
  ["Sacerdote del culto", "Invoca a sus protectores y se cura con la fe de sus seguidores."],
  ["Bestia de las profundidades", "Una criatura que no debería caber en un lugar así."],
];

export const MINIONS: readonly PinEntry[] = [
  ["Guardia esquelético", "Defiende al jefe con escudo y lanza."],
  ["Acólito fanático", "Se interpone para proteger a su señor."],
  ["Lobo de guerra", "Entrenado para flanquear y derribar."],
  ["Sombra servil", "Se cuela entre las sombras y roba el aliento."],
  ["Soldado maldito", "Armadura vieja y mirada vacía; no teme a la muerte."],
  ["Cría de dragón", "Más pequeña que el jefe, pero igual de agresiva."],
  ["Gárgola menor", "Se activa cuando alguien se acerca al jefe."],
  ["Cultista armado", "Obediente y armado hasta los dientes."],
];

/**
 * Esbirros que le van a cada jefe, por la etiqueta del jefe (arriba). Un jefe que no está acá usa la lista general
 * (`MINIONS`).
 */
export const BOSS_MINIONS: Readonly<Record<string, readonly PinEntry[]>> = {
  "Señor de la cripta": [
    ["Guardia esquelético", "Defiende al jefe con escudo y lanza."],
    ["Zombi sirviente", "Obedece sin pensar y avanza hasta caer."],
    ["Esqueleto arquero", "Dispara desde atrás del jefe."],
  ],
  "Hechicera corrupta": [
    ["Acólito fanático", "Se interpone para proteger a su señora."],
    ["Sombra servil", "Se cuela entre las sombras y roba el aliento."],
  ],
  "Rey caído": [
    ["Soldado maldito", "Armadura vieja y mirada vacía; no teme a la muerte."],
    ["Guardia esquelético", "Cumple la última orden de su rey."],
  ],
  "Dragón joven": [
    ["Cría de dragón", "Más pequeña que el jefe, pero igual de agresiva."],
    ["Kobold", "Adora al dragón y pelea con una fe ciega."],
  ],
  "Archimago renegado": [
    ["Gárgola menor", "Se activa cuando alguien se acerca al jefe."],
    ["Sombra servil", "Se cuela entre las sombras y roba el aliento."],
    ["Aprendiz hechizado", "Lanza conjuros chicos mientras su maestro prepara los grandes."],
  ],
  "Gran ogro": [
    ["Ogro", "Más chico que el jefe, pero golpea con enorme fuerza."],
    ["Goblin merodeador", "Se esconde detrás del jefe y ataca por sorpresa."],
  ],
  "Sacerdote del culto": [
    ["Acólito fanático", "Se interpone para proteger a su señor."],
    ["Cultista armado", "Obediente y armado hasta los dientes."],
  ],
};

export const LOOT_TREASURE: readonly PinEntry[] = [
  ["Cofre con monedas", "Monedas de varias épocas, algunas ya fuera de circulación."],
  ["Joyero tallado", "Anillos y collares; alguna pieza tiene valor sentimental."],
  ["Saco de gemas", "Piedras sin pulir, pero de buena calidad."],
  ["Arma antigua", "Bien conservada; quizá con un toque de magia leve."],
  ["Armadura ceremonial", "Más para lucir que para pelear, pero muy valiosa."],
  [
    "Pergaminos sellados",
    "Textos antiguos que pueden valer más que el oro para el erudito indicado.",
  ],
  ["Poción sin etiqueta", "El color no ayuda a adivinar su efecto.", 1, 3],
  ["Lingote de plata", "Pesado, pero fácil de transportar de a uno.", 2, 6],
  ["Estatuilla de oro", "Un ídolo de un culto olvidado."],
  ["Reliquia sagrada", "Una pieza de culto con peso para quien sepa reconocerla."],
];

export const LOOT_GENERIC: readonly PinEntry[] = [
  ["Bolsa de monedas", "Unas pocas monedas olvidadas."],
  ["Mochila abandonada", "Perteneció a un aventurero: tiene provisiones y papeles."],
  ["Cofre pequeño", "Cerrado con un candado simple."],
  ["Daga con joyas", "Un arma de lujo que alguien perdió."],
  ["Ración seca", "Todavía comestible, con algo de suerte.", 1, 3],
  ["Poción curativa", "Cierra heridas leves.", 1, 2],
  ["Pergamino", "Un hechizo sencillo, escrito con tinta que casi se borró."],
  ["Collar de cuentas", "Sin gran valor, pero alguien lo extrañará."],
];

export const LOOT_BOSS: readonly PinEntry[] = [
  ["Botín del jefe", "Un montón de monedas y objetos acumulados durante años."],
  ["Corona oxidada", "Tuvo valor político hace siglos."],
  ["Arma legendaria", "Cada golpe suena distinto; quizás tenga un nombre propio."],
  ["Cofre del jefe", "Cerrado con un mecanismo propio; la llave suele tenerla el jefe."],
  ["Gema mayor", "Una piedra de tamaño inusual: la luz parece quedar atrapada adentro."],
  ["Armadura de gala", "Pesada y bien cuidada, casi de otra época."],
];

export const TRAPS: readonly PinEntry[] = [
  [
    "Placa de presión",
    "Dispara dardos desde la pared. Detectarla exige revisar el suelo con atención.",
  ],
  ["Foso oculto", "Una losa falsa cubre un hueco de varios metros."],
  ["Hilo trampa", "Un hilo casi invisible activa una campana o un contrapeso."],
  ["Gas venenoso", "Sale de rejillas ocultas en el techo al pisar cierto tramo."],
  ["Cuchilla pendular", "Se libera desde el techo y barre todo el paso."],
  ["Techo que baja", "Se activa al pisar la losa central y deja poco tiempo para salir."],
  ["Runa de fuego", "Un glifo grabado estalla en llamas al cruzarlo."],
  ["Red con pesos", "Cae desde el techo y atrapa a quien está debajo."],
  ["Pinchos ocultos", "Salen del suelo al pisar una losa floja."],
  ["Lazo de cuerda", "Atrapa un tobillo y deja colgando cabeza abajo."],
];

export const PUZZLES: readonly PinEntry[] = [
  ["Estatuas giratorias", "Hay que orientarlas hacia un mismo punto para abrir el mecanismo."],
  ["Palancas en secuencia", "Una inscripción da una pista sobre el orden correcto."],
  [
    "Acertijo del guardián",
    "Una voz o una inscripción plantea una adivinanza; fallar tiene costos leves.",
  ],
  ["Losas con símbolos", "Solo ciertas losas son seguras al pisarlas."],
  ["Espejos y luz", "Hay que redirigir un rayo de luz hacia un punto concreto."],
  ["Mural incompleto", "Faltan piezas repartidas por el piso o en otras salas."],
  ["Cerradura de runas", "Cada runa se activa con una acción distinta."],
  ["Balanza de ofrendas", "Se abre cuando el peso colocado iguala al de un objeto de la sala."],
];

export const NPCS: readonly PinEntry[] = [
  ["Prisionero asustado", "Sabe cosas útiles sobre el lugar, pero desconfía."],
  ["Aventurero herido", "Viene de otra expedición y ofrece compartir información."],
  ["Ermitaño", "Vive acá hace años: conoce los pasadizos, aunque habla de forma extraña."],
  [
    "Mercader perdido",
    "Se metió por error y quiere salir cuanto antes; vende algo si lo escoltan.",
  ],
  ["Fantasma amable", "Cuenta historias del lugar y pide un favor menor."],
  ["Guardia desertor", "Se escondió acá hace tiempo y teme volver."],
  ["Sacerdote errante", "Bendice o cura a cambio de una promesa."],
  ["Niño del pueblo", "Se coló a explorar y nadie sabe cómo llegó tan lejos."],
];

export const OBJECTS_CHAMBER: readonly PinEntry[] = [
  ["Estatua rota", "Parece representar a alguien importante y tiene una mano extendida."],
  ["Barril viejo", "Casi vacío, con olor a vino agrio."],
  ["Estantería caída", "Entre los libros podridos puede quedar algo útil."],
  ["Palanca oxidada", "Está en una pared y nadie sabe qué abre."],
  ["Fuente seca", "Una pila de piedra con restos de agua estancada."],
  ["Altar menor", "Cubierto de cera derretida y de manchas oscuras."],
  ["Sarcófago de piedra", "La tapa está floja; adentro hay polvo y huesos."],
  ["Armero vacío", "Tiene soportes para armas, pero falta casi todo."],
  ["Telar podrido", "Abandonado hace décadas: los hilos se deshacen al tocarlos."],
  ["Pila de cajas", "Cajas rotas y algunas selladas con cera."],
];

export const OBJECTS_REST: readonly PinEntry[] = [
  ["Fogata armada", "Leña seca lista para encender."],
  ["Camastros", "Mantas viejas pero secas: alcanzan para el grupo."],
  ["Barril de agua", "Agua limpia, con gusto a piedra."],
  ["Botiquín", "Vendas y ungüentos casi vencidos que todavía sirven."],
  ["Altar de descanso", "Un rincón con velas: las ofrendas pequeñas dan buena suerte."],
  ["Mesa con comida", "Pan duro, queso viejo y una jarra de cerveza turbia."],
  ["Mapa del complejo", "Dibujado con carbón; parece fiable en lo que muestra."],
  ["Cuenco con sal", "Lo dejaron como ofrenda viajeros anteriores."],
];

export const NOTES: readonly PinEntry[] = [
  [
    "Inscripción en la pared",
    "Una inscripción desgastada que advierte sobre lo que hay más adelante.",
  ],
  ["Marcas de tiza", "Un grupo anterior dejó señales: una flecha, una cruz y un número."],
  ["Mapa garabateado", "Dibujo a medias de las primeras salas; faltan zonas."],
  ["Huellas recientes", "Alguien entró hace poco: calzado pesado y un rastro de arrastre."],
  ["Campamento abandonado", "Restos de una fogata y una mochila rota."],
  ["Cartel de advertencia", "Un trozo de madera con letras rojas, ya desvaídas."],
  ["Cuerda atada", "Una cuerda se pierde hacia adentro, atada a un anillo de hierro."],
  ["Estandarte caído", "Los colores de una casa noble, rasgados y sucios."],
];
