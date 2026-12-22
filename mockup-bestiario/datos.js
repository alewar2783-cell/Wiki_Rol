/* =====================================================================
   BASE DE FÁBRICA DEL BESTIARIO. Todo inventado; los números son un borrador.
   Este archivo es SOLO datos: para completar o corregir piezas se toca acá
   y nada más. (Lo que se edita en la pantalla se guarda en el navegador.)

   Cambios («qué cambia»): [número, operación, valor]
     '*' multiplicar   '+' sumar (con negativo, resta)   '=' fijar
   Orden fijo de la cuenta: base, multiplicar, sumar, fijar, ajuste a mano.
   ===================================================================== */
(function (raiz) {
'use strict';

/* Los ocho números de Rolleandou, en el orden en que se muestran */
const NUMEROS = [
  { k: 'vida', n: 'Vida',             corto: 'Vida', icono: 'heart' },
  { k: 'mana', n: 'Maná',             corto: 'Maná', icono: 'drop' },
  { k: 'vel',  n: 'Velocidad',        corto: 'Vel.', icono: 'wind' },
  { k: 'prec', n: 'Precisión',        corto: 'Prec.', icono: 'crosshair' },
  { k: 'fue',  n: 'Fuerza',           corto: 'Fue.', icono: 'barbell' },
  { k: 'dano', n: 'Daño',             corto: 'Daño', icono: 'sword' },
  { k: 'dist', n: 'Daño a distancia', corto: 'Dist.', icono: 'arrow-up-right' },
  { k: 'mag',  n: 'Daño mágico',      corto: 'Mág.', icono: 'magic-wand' },
];
const nums = (vida, mana, vel, prec, fue, dano, dist, mag) => ({ vida, mana, vel, prec, fue, dano, dist, mag });

const tipos = [
  { id: 'bestias',    nombre: 'Bestias',    icono: 'paw-print' },
  { id: 'no-muertos', nombre: 'No muertos', icono: 'skull' },
  { id: 'humanoides', nombre: 'Humanoides', icono: 'person' },
  { id: 'gigantes',   nombre: 'Gigantes',   icono: 'mountains' },
  { id: 'monstruos',  nombre: 'Monstruos',  icono: 'flame' },
];

/* g: género del nombre ('m' o 'f'). habs: habilidades propias (1 a 3) */
const especies = [
  //                                                                      vida maná vel prec fue daño dist mág
  { id: 'lobo',      nombre: 'Lobo',      g: 'm', tipo: 'bestias',    n: nums( 22,  0, 16, 12,  4,  6, 0,  0), habs: ['pedir-refuerzos'], pelea: 'Rodea y ataca al que quedó solo.', botin: 'Piel de lobo.' },
  { id: 'oso',       nombre: 'Oso',       g: 'm', tipo: 'bestias',    n: nums( 45,  0, 10, 10,  9, 10, 0,  0), habs: ['atrapar', 'golpe-fuerte'] },
  { id: 'arana',     nombre: 'Araña',     g: 'f', tipo: 'bestias',    n: nums( 18,  0, 14, 13,  3,  5, 0,  0), habs: ['veneno', 'atrapar'] },
  { id: 'serpiente', nombre: 'Serpiente', g: 'f', tipo: 'bestias',    n: nums( 14,  0, 15, 14,  2,  4, 0,  0), habs: ['veneno'] },
  { id: 'esqueleto', nombre: 'Esqueleto', g: 'm', tipo: 'no-muertos', n: nums( 30,  0, 10, 10,  4,  6, 4,  0), habs: ['golpe-fuerte'], pelea: 'Avanza en línea recta; no siente miedo ni dolor.', botin: 'Huesos y alguna moneda vieja.' },
  { id: 'zombi',     nombre: 'Zombi',     g: 'm', tipo: 'no-muertos', n: nums( 36,  0,  5,  7,  6,  7, 0,  0), habs: ['atrapar'] },
  { id: 'fantasma',  nombre: 'Fantasma',  g: 'm', tipo: 'no-muertos', n: nums( 20, 30, 14, 11,  0,  0, 0,  9), habs: ['invisibilidad', 'grito-de-terror'] },
  { id: 'vampiro',   nombre: 'Vampiro',   g: 'm', tipo: 'no-muertos', n: nums( 60, 40, 18, 15,  9, 12, 0,  8), habs: ['robar-vida', 'invisibilidad'] },
  { id: 'bandido',   nombre: 'Bandido',   g: 'm', tipo: 'humanoides', n: nums( 24,  0, 12, 11,  4,  6, 5,  0), habs: ['pedir-refuerzos'] },
  { id: 'guardia',   nombre: 'Guardia',   g: 'm', tipo: 'humanoides', n: nums( 32,  0,  9, 12,  5,  7, 4,  0), habs: ['pedir-refuerzos'] },
  { id: 'mago',      nombre: 'Mago',      g: 'm', tipo: 'humanoides', n: nums( 20, 60,  9, 13,  2,  3, 0, 12), habs: ['proyectil-magico', 'curar'] },
  { id: 'goblin',    nombre: 'Goblin',    g: 'm', tipo: 'humanoides', n: nums( 14,  0, 13, 10,  2,  4, 4,  0), habs: ['pedir-refuerzos'] },
  { id: 'orco',      nombre: 'Orco',      g: 'm', tipo: 'humanoides', n: nums( 40,  0,  9, 10,  8, 10, 3,  0), habs: ['golpe-fuerte', 'carga'] },
  { id: 'ogro',      nombre: 'Ogro',      g: 'm', tipo: 'gigantes',   n: nums( 70,  0,  6,  8, 13, 14, 0,  0), habs: ['golpe-fuerte'] },
  { id: 'troll',     nombre: 'Troll',     g: 'm', tipo: 'gigantes',   n: nums( 80,  0,  7,  9, 12, 13, 0,  0), habs: ['regenerar'] },
  { id: 'dragon',    nombre: 'Dragón',    g: 'm', tipo: 'monstruos',  n: nums(160, 80, 16, 16, 18, 22, 0, 20), habs: ['aliento', 'grito-de-terror'] },
  { id: 'demonio',   nombre: 'Demonio',   g: 'm', tipo: 'monstruos',  n: nums( 90, 60, 14, 15, 13, 16, 0, 14), habs: ['carga', 'grito-de-terror'] },
  { id: 'elemental', nombre: 'Elemental', g: 'm', tipo: 'monstruos',  n: nums( 55, 50, 12, 12,  6,  8, 0, 12), habs: ['aliento'] },
  { id: 'golem',     nombre: 'Gólem',     g: 'm', tipo: 'monstruos',  n: nums(100,  0,  4,  9, 16, 15, 0,  0), habs: ['golpe-fuerte'] },
  { id: 'limo',      nombre: 'Limo',      g: 'm', tipo: 'monstruos',  n: nums( 28,  0,  5,  8,  3,  5, 0,  0), habs: ['atrapar', 'veneno'] },
];

/* uno: true = se elige uno solo; false = los que quieras */
const grupos = [
  { id: 'tamano', nombre: 'Tamaño', uno: true },
  { id: 'rango',  nombre: 'Rango',  uno: true },
  { id: 'origen', nombre: 'Origen', uno: true },
  { id: 'rasgos', nombre: 'Rasgos', uno: false },
];

/* f: cómo se lee en femenino (si cambia). antes: va delante del nombre.
   hab: habilidad que suma. regla: renglón de texto que aparece en el resultado */
const mods = [
  { id: 'chico',     nombre: 'Chico',     f: 'Chica',     grupo: 'tamano', cambios: [['vida', '*', 0.5], ['dano', '+', -2], ['vel', '+', 3]] },
  { id: 'grande',    nombre: 'Grande',    f: 'Grande',    grupo: 'tamano', cambios: [['vida', '*', 1.5], ['dano', '+', 2], ['vel', '+', -1]] },
  { id: 'gigante',   nombre: 'Gigante',   f: 'Gigante',   grupo: 'tamano', cambios: [['vida', '*', 2], ['dano', '+', 4], ['vel', '+', -2]] },
  { id: 'debil',     nombre: 'Débil',     f: 'Débil',     grupo: 'rango',  cambios: [['vida', '*', 0.7], ['dano', '+', -2], ['prec', '+', -2]] },
  { id: 'veterano',  nombre: 'Veterano',  f: 'Veterana',  grupo: 'rango',  cambios: [['vida', '*', 1.2], ['dano', '+', 2], ['prec', '+', 3]] },
  { id: 'elite',     nombre: 'Élite',     f: 'Élite',     grupo: 'rango',  cambios: [['vida', '*', 1.5], ['dano', '+', 4], ['prec', '+', 4]] },
  { id: 'jefe',      nombre: 'Jefe',      f: 'Jefa',      grupo: 'rango',  antes: true, cambios: [['vida', '*', 2.5], ['dano', '+', 6], ['prec', '+', 4]], regla: 'Tiene una acción extra, que se recarga en su turno.' },
  { id: 'de-fuego',  nombre: 'De fuego',  f: 'De fuego',  grupo: 'origen', cambios: [['mag', '+', 6]], regla: 'El fuego no lo daña.' },
  { id: 'de-hielo',  nombre: 'De hielo',  f: 'De hielo',  grupo: 'origen', cambios: [['mag', '+', 4], ['vida', '+', 6]], regla: 'El frío no lo daña.' },
  { id: 'de-rayo',   nombre: 'De rayo',   f: 'De rayo',   grupo: 'origen', cambios: [['mag', '+', 5], ['vel', '+', 3]], regla: 'El rayo no lo daña.' },
  { id: 'de-sombra', nombre: 'De sombra', f: 'De sombra', grupo: 'origen', cambios: [['mag', '+', 4], ['prec', '+', 2]], hab: 'invisibilidad' },
  { id: 'acorazado', nombre: 'Acorazado', f: 'Acorazada', grupo: 'rasgos', cambios: [['vida', '+', 15], ['vel', '+', -2]] },
  { id: 'furioso',   nombre: 'Furioso',   f: 'Furiosa',   grupo: 'rasgos', cambios: [['dano', '*', 1.5], ['prec', '+', -2]] },
  { id: 'venenoso',  nombre: 'Venenoso',  f: 'Venenosa',  grupo: 'rasgos', cambios: [['dano', '+', 1]], hab: 'veneno' },
  { id: 'volador',   nombre: 'Volador',   f: 'Voladora',  grupo: 'rasgos', cambios: [['vel', '+', 6]], regla: 'En el aire solo lo alcanzan los ataques a distancia o mágicos.' },
  { id: 'herido',    nombre: 'Herido',    f: 'Herida',    grupo: 'rasgos', cambios: [['vida', '*', 0.5], ['vel', '+', -2]] },
];

/* Equipo = pieza × material. La pieza suma; el material multiplica lo bueno
   de la pieza (lo malo, como el peso, queda igual) y puede sumar algo propio */
const piezas = [
  { id: 'espada',   nombre: 'Espada',   cambios: [['dano', '+', 4]] },
  { id: 'hacha',    nombre: 'Hacha',    cambios: [['dano', '+', 6], ['prec', '+', -1]] },
  { id: 'arco',     nombre: 'Arco',     cambios: [['dist', '+', 6]] },
  { id: 'baston',   nombre: 'Bastón',   cambios: [['mag', '+', 5], ['mana', '+', 10]] },
  { id: 'escudo',   nombre: 'Escudo',   cambios: [['vida', '+', 6]] },
  { id: 'armadura', nombre: 'Armadura', cambios: [['vida', '+', 12], ['vel', '+', -2]] },
];
/* alias: otras formas de escribirlo en el buscador */
const materiales = [
  { id: 'hueso',  nombre: 'Hueso',  factor: 1,   cambios: [] },
  { id: 'hierro', nombre: 'Hierro', factor: 1.5, cambios: [] },
  { id: 'plata',  nombre: 'Plata',  factor: 1.5, cambios: [['mag', '+', 2]], alias: ['plateado', 'plateada'] },
  { id: 'oro',    nombre: 'Oro',    factor: 2,   cambios: [], alias: ['dorado', 'dorada'] },
];
/* Los combos que se ven primero en el armador */
const frecuentes = [['espada', 'hierro'], ['escudo', 'hierro'], ['arco', 'hueso'], ['armadura', 'hierro'], ['armadura', 'oro']];

/* Las cinco primeras son las que se ven sin abrir «Ver todas» */
const habs = [
  { id: 'golpe-fuerte',     nombre: 'Golpe fuerte',     texto: 'Un ataque que hace el doble de daño. Después pierde la reacción.' },
  { id: 'regenerar',        nombre: 'Regenerar',        texto: 'Al empezar su turno recupera una décima parte de su vida.' },
  { id: 'veneno',           nombre: 'Veneno',           texto: 'Si golpea, el objetivo pierde 3 de vida por turno durante 3 turnos.' },
  { id: 'aliento',          nombre: 'Aliento',          texto: 'Daño mágico a todos los que tenga delante. Vuelve a los 3 turnos.' },
  { id: 'pedir-refuerzos',  nombre: 'Pedir refuerzos',  texto: 'Una vez por pelea llama a otro de los suyos, que llega al turno siguiente.' },
  { id: 'carga',            nombre: 'Carga',            texto: 'Corre en línea recta y derriba al primero que se cruza.' },
  { id: 'atrapar',          nombre: 'Atrapar',          texto: 'Sujeta al objetivo, que no puede moverse hasta soltarse.' },
  { id: 'curar',            nombre: 'Curar',            texto: 'Gasta 10 de maná y devuelve 15 de vida a un aliado.' },
  { id: 'robar-vida',       nombre: 'Robar vida',       texto: 'Recupera la mitad del daño que hizo con el golpe.' },
  { id: 'proyectil-magico', nombre: 'Proyectil mágico', texto: 'Gasta 8 de maná y ataca a distancia con daño mágico.' },
  { id: 'invisibilidad',    nombre: 'Invisibilidad',    texto: 'Desaparece hasta que ataca o recibe daño.' },
  { id: 'grito-de-terror',  nombre: 'Grito de terror',  texto: 'Los que lo oyen pierden 2 de precisión hasta el turno siguiente.' },
];

/* Dibujo de cada pieza (íconos Phosphor). La especie que no esté acá usa el de su tipo;
   si tiene imagen propia (campo img), se ve la imagen */
const iconos = {
  especie: { lobo: 'dog', oso: 'paw-print', arana: 'bug', serpiente: 'wave-sine', esqueleto: 'skull', zombi: 'brain', fantasma: 'ghost', vampiro: 'moon-stars', bandido: 'detective', guardia: 'shield-chevron', mago: 'magic-wand', goblin: 'knife', orco: 'axe', ogro: 'hand-fist', troll: 'footprints', dragon: 'fire', demonio: 'flame', elemental: 'wind', golem: 'wall', limo: 'drop-half-bottom' },
  mod: { chico: 'arrows-in', grande: 'arrow-fat-up', gigante: 'arrows-out', debil: 'trend-down', veterano: 'medal', elite: 'shield-star', jefe: 'crown-simple', 'de-fuego': 'flame', 'de-hielo': 'snowflake', 'de-rayo': 'lightning', 'de-sombra': 'moon', acorazado: 'shield', furioso: 'smiley-angry', venenoso: 'skull', volador: 'bird', herido: 'bandaids' },
  pieza: { espada: 'sword', hacha: 'axe', arco: 'target', baston: 'magic-wand', escudo: 'shield', armadura: 't-shirt' },
  material: { hueso: 'bone', hierro: 'nut' },
  hab: { 'golpe-fuerte': 'hand-fist', regenerar: 'heartbeat', veneno: 'skull', aliento: 'fire', 'pedir-refuerzos': 'megaphone', carga: 'arrow-circle-right', atrapar: 'hand-grabbing', curar: 'first-aid', 'robar-vida': 'heart-half', 'proyectil-magico': 'magic-wand', invisibilidad: 'eye-slash', 'grito-de-terror': 'speaker-high' },
};
/* Color de cada tipo: 1 a 8, definidos en bestiario.css */
const tonos = { bestias: 1, 'no-muertos': 2, humanoides: 3, gigantes: 4, monstruos: 5 };

/* Puntos de partida al crear una especie */
const puntos = [
  { id: 'debil',  nombre: 'Débil',    n: nums(15, 0, 10,  9,  2,  4, 0, 0) },
  { id: 'normal', nombre: 'Normal',   n: nums(35, 0, 10, 11,  5,  8, 0, 0) },
  { id: 'fuerte', nombre: 'Fuerte',   n: nums(80, 0, 10, 13, 12, 14, 0, 0) },
  { id: 'cero',   nombre: 'De cero',  n: nums( 1, 0,  0,  0,  0,  0, 0, 0) },
];

const rec = (esp, m, equipo, h) => ({ esp, mods: m || [], equipo: equipo || [], habs: h || [], ajustes: {}, nombre: '', pelea: '', botin: '' });
/* Ejemplos guardados para que las pantallas no arranquen vacías */
const combos = [
  { id: 'c1', receta: rec('troll', ['de-hielo'], [], []) },
  { id: 'c2', receta: rec('arana', ['gigante', 'venenoso'], [], []) },
  { id: 'c3', receta: rec('bandido', ['veterano'], [['arco', 'hierro']], []) },
];
const conjuntos = [
  { id: 'g1', nombre: 'Guardia de la cripta', items: [{ receta: rec('esqueleto', [], [['espada', 'hueso']]), cant: 3 }, { receta: rec('esqueleto', ['jefe'], [['armadura', 'hierro']]), cant: 1 }], pelea: 'Los tres cubren la puerta y el jefe espera atrás.', botin: 'La llave de la cripta.' },
];

raiz.FABRICA = { NUMEROS, tipos, especies, grupos, mods, piezas, materiales, frecuentes, habs, iconos, tonos, puntos, combos, conjuntos,
  /* con quién se compara la dificultad */
  mesa: { n: 4, vida: 50, dano: 10 } };
if (typeof module !== 'undefined') module.exports = raiz.FABRICA;
})(typeof window !== 'undefined' ? window : globalThis);
