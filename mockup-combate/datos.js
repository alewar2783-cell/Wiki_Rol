/* =====================================================================
   DATOS DEL COMBATE. Todo inventado. Los enemigos salen de bestiario-datos.js.
   Cada número es el máximo de su dado: velocidad 18 = 1d18. La vida y el maná son puntos.
   ===================================================================== */
(function (raiz) {
'use strict';
const n = (vida, mana, vel, prec, fue, dano, dist, mag) => ({ vida, mana, vel, prec, fue, dano, dist, mag });
/* at: la habilidad se usa como ataque { tipo, mult }.  costo: maná */
const fichas = [
  { id: 'nira', nombre: 'Nira', g: 'f', tono: 6, n: n(42, 20, 18, 17, 5, 7, 12, 0), habs: [
    { nombre: 'Tiro certero', costo: 5, at: { tipo: 'dist', mult: 1.5 }, texto: 'Ataque a distancia que hace la mitad más de daño.' },
    { nombre: 'Paso ligero', costo: 5, texto: 'Se mueve dos veces en su turno.' }] },
  { id: 'bruno', nombre: 'Bruno', g: 'm', tono: 4, n: n(62, 10, 10, 9, 10, 13, 0, 0), habs: [
    { nombre: 'Golpe de escudo', costo: 0, texto: 'Si pega, el objetivo queda aturdido 1 ronda.' }] },
  { id: 'ilsa', nombre: 'Ilsa', g: 'f', tono: 2, n: n(34, 60, 12, 12, 3, 0, 0, 15), habs: [
    { nombre: 'Lanza de hielo', costo: 10, at: { tipo: 'mag', mult: 1.5 }, texto: 'Ataque mágico que hace la mitad más de daño.' },
    { nombre: 'Escudo de bruma', costo: 8, texto: 'Un aliado recibe menos daño durante 2 rondas.' }] },
  { id: 'teo', nombre: 'Teo', g: 'm', tono: 1, n: n(46, 45, 11, 11, 7, 9, 0, 6), habs: [
    { nombre: 'Curar heridas', costo: 10, texto: 'Un aliado recupera 15 de vida.' }] },
];
/* Mini-fichas de la partida: ya existen y no vienen del Bestiario */
const minis = [
  { id: 'm1', nombre: 'Capitana Orsa', g: 'f', icono: 'flag', tono: 3, n: n(55, 0, 13, 12, 8, 12, 0, 0), habs: [{ nombre: 'Dar órdenes', costo: 0, texto: 'Un aliado ataca otra vez.' }] },
  { id: 'm2', nombre: 'Perro del molino', g: 'm', icono: 'dog', tono: 1, n: n(16, 0, 15, 10, 3, 5, 0, 0), habs: [] },
];
/* rondas: cuántas dura al ponerlo (null = hasta que lo quiten). dano: lo que saca al cerrar cada ronda */
const estados = [
  { nombre: 'Aturdido', rondas: 1 }, { nombre: 'Sangrado', rondas: 3, dano: 3 }, { nombre: 'Veneno', rondas: 3, dano: 3 },
  { nombre: 'Quemadura', rondas: 2, dano: 4 }, { nombre: 'Inmovilizado', rondas: 2 }, { nombre: 'Cegado', rondas: 2 },
  { nombre: 'Intimidado', rondas: 2 }, { nombre: 'Concentrado', rondas: null }, { nombre: 'Quebrado', rondas: null },
];
/* Las habilidades del Bestiario que sirven como ataque o gastan maná */
const habsBestiario = { 'golpe-fuerte': { at: { tipo: null, mult: 2 } }, aliento: { at: { tipo: 'mag', mult: 1 } }, 'proyectil-magico': { costo: 8, at: { tipo: 'mag', mult: 1 } }, curar: { costo: 10 } };
raiz.COMBATE_DATOS = { fichas, minis, estados, habsBestiario, sesion: 'Sesión 7', mundo: 'Valdeniebla' };
if (typeof module !== 'undefined') module.exports = raiz.COMBATE_DATOS;
})(typeof window !== 'undefined' ? window : globalThis);
