/* =====================================================================
   LA PELEA: orden, turnos, vida, efectos y ataque guiado. No toca la pantalla.
   P = pelea. c = combatiente. Al final está paraJugador(): lo ÚNICO que recibe
   la pantalla del jugador. Lo que no sale de ahí, el jugador no lo puede ver.
   ===================================================================== */
(function (raiz) {
'use strict';
const R = raiz.REGLAS || require('./reglas.js');
const C = { azar: Math.random };
const dado = n => n > 0 ? 1 + Math.floor(C.azar() * n) : 0;
const de = (P, id) => P.gente.find(c => c.id === id);
const enPie = c => c && c.estado === 'en';
let cuenta = 0;
const nuevoId = () => 'c' + Date.now().toString(36) + (cuenta++).toString(36);

/* ---------- Nombres. El número se da recién cuando los jugadores lo ven con su nombre real:
   así «Esqueleto 1, Esqueleto 3» nunca delata que hay uno escondido ---------- */
const publico = c => !c.oculto && !c.alias;
function numerar(P, c) {
  if (c.num != null || !publico(c)) return;
  const otros = P.gente.filter(x => x !== c && x.nombre === c.nombre && x.num != null);
  c.num = otros.length ? Math.max(...otros.map(x => x.num || 1)) + 1 : 0;
}
function nombre(P, c) {
  if (c.num != null) return c.nombre + (c.num ? ' ' + c.num : '');
  const mismos = P.gente.filter(x => x.nombre === c.nombre && x.num == null), i = mismos.indexOf(c);
  return c.nombre + (mismos.length > 1 ? ' ' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26] : '');
}
const nombrePub = (P, c) => c.alias || nombre(P, c);
const lista = l => l.length > 1 ? l.slice(0, -1).join(', ') + (/^h?i/i.test(l[l.length - 1]) ? ' e ' : ' y ') + l[l.length - 1] : l[0] || '';

const palabra = c => { const f = c.g === 'f' ? 'a' : 'o', x = c.vida / c.n.vida;
  return c.estado === 'huyo' ? 'Huyó' : c.estado === 'rendido' ? 'Se rindió' : c.estado === 'fuera' || c.vida <= 0 ? 'Fuera de combate' : x >= 1 ? 'Iles' + f : x > .5 ? 'Herid' + f : x > .25 ? 'Malherid' + f : 'Al borde'; };

/* ---------- Avisos para los jugadores. Nunca se escriben para alguien oculto.
   mas: { menos: a quién no, sobre: de qué enemigo habla, tipo: qué dato cuenta, desde: ronda en que se puede ver } ---------- */
function avisar(P, t, para = 'todos', mas = {}) { P.avisos.push({ t, para, ...mas }); if (P.avisos.length > 60) P.avisos.shift(); }
/* Lo que el GM reveló de alguien que no es personaje: { vida: '' | 'palabras' | 'numeros', estados: sí o no } */
const revelado = c => c.muestra || {};
const rondaVista = P => (P.vistos[P.vistos.length - 1] || { ronda: P.ronda }).ronda;
const usada = (P, c) => c.usada && c.usada.ronda === (c.pj ? rondaVista(P) : P.ronda) ? c.usada.nombre : null;
const usar = (P, c, h) => { c.usada = { nombre: h, ronda: c.pj ? rondaVista(P) : P.ronda }; };

/* ---------- Armar y empezar ---------- */
function combatiente(x) {
  return { id: nuevoId(), pj: x.pj || null, nombre: x.nombre, alias: '', num: null, g: x.g || 'm', bando: x.bando || (x.pj ? 'grupo' : 'enemigo'), icono: x.icono || 'user', tono: x.tono || 8,
    n: { ...x.n }, vida: x.vida == null ? x.n.vida : x.vida, mana: x.mana == null ? x.n.mana : x.mana, habs: x.habs || [], ini: 0, oculto: !!x.oculto, lejos: false, estado: 'en', efectos: (x.efectos || []).map(e => ({ ...e })) };
}
function empezar(gente, prepara) {
  const P = { gente, orden: [], turno: null, ronda: 1, actuaron: [], vistos: [], avisos: [], ataque: null, cierre: null, inicio: Date.now() };
  gente.forEach(c => { c.ini = dado(c.n.vel); });
  // empate: se vuelve a tirar entre los empatados
  const ordenar = l => { const g = {}; l.forEach(x => (g[x.t] = g[x.t] || []).push(x)); return Object.keys(g).map(Number).sort((a, b) => b - a).flatMap(k => g[k].length < 2 || g[k].every(x => !x.c.n.vel) ? g[k] : ordenar(g[k].map(x => ({ c: x.c, t: dado(x.c.n.vel) })))); };
  P.orden = ordenar(gente.map(c => ({ c, t: c.ini }))).map(x => x.c.id);
  const veces = {}; gente.filter(publico).forEach(c => { veces[c.nombre] = (veces[c.nombre] || 0) + 1; });
  P.orden.map(id => de(P, id)).filter(publico).forEach(c => { if (veces[c.nombre] > 1) { const k = '#' + c.nombre; veces[k] = (veces[k] || 0) + 1; c.num = veces[k]; } else c.num = 0; });
  P.turno = P.orden.find(id => enPie(de(P, id))) || null;
  ver(P); return P;
}
/* recuerda el último turno que los jugadores pudieron ver */
function ver(P) {
  const c = de(P, P.turno); if (!c || c.oculto) return;
  const u = P.vistos[P.vistos.length - 1];
  if (!u || u.id !== c.id || u.ronda !== P.ronda) { P.vistos.push({ id: c.id, ronda: P.ronda }); if (P.vistos.length > 60) P.vistos.shift(); }
}

/* ---------- Turnos y rondas ---------- */
function proximo(P, desde, hechos, sirve = enPie) {
  const i = P.orden.indexOf(desde), falta = id => !hechos.includes(id) && sirve(de(P, id));
  const id = P.orden.slice(i + 1).find(falta) || P.orden.find(falta);
  return id ? { id, ronda: 0 } : { id: P.orden.find(x => sirve(de(P, x))) || null, ronda: 1 };
}
function siguiente(P) {
  // lo que un jugador mandó y nadie resolvió vuelve a la espera: si ahora actúa un oculto, su celular no tiene que cambiar
  if (P.ataque && P.ataque.propio) P.propuesta = P.ataque.propio;
  P.ataque = null; P.cierre = null;
  if (P.turno) P.actuaron.push(P.turno);
  let id = proximo(P, P.turno, P.actuaron); if (!id.id) return;
  if (id.ronda) { cerrarRonda(P); id = { id: P.orden.find(x => enPie(de(P, x))) }; if (!id.id) return; } // el sangrado pudo dejar fuera al que seguía
  P.turno = id.id; ver(P);
  const u = P.vistos[P.vistos.length - 1]; if (P.propuesta && (!u || (de(P, u.id) || {}).pj !== P.propuesta.pj)) P.propuesta = null;
}
const quedan = (e, ronda) => e.hasta == null ? null : e.hasta - ronda;
const activos = (c, ronda) => c.efectos.filter(e => e.hasta == null || e.hasta > ronda);
function cerrarRonda(P) {
  const sangran = P.gente.filter(enPie).flatMap(c => activos(c, P.ronda).filter(e => e.dano).map(e => ({ id: c.id, n: e.dano, por: e.nombre })));
  P.ronda++; P.actuaron = [];
  const fin = P.gente.filter(enPie).flatMap(c => c.efectos.filter(e => e.hasta === P.ronda).map(e => ({ id: c.id, por: e.nombre })));
  P.gente.forEach(c => { c.efectos = c.efectos.filter(e => e.hasta == null || e.hasta > P.ronda - 3); }); // los vencidos se guardan un poco: ver paraJugador
  P.gente.forEach(c => { c.cobros = (c.cobros || []).filter(x => x.ronda > P.ronda - 3); });
  // sangrado, veneno y quemadura se descuentan solos
  const danos = sangran.map(d => { const c = de(P, d.id), v0 = c.vida, en = enPie(c); vida(P, [d.id], -d.n, { desde: P.ronda, por: d.por }); const x = { ronda: P.ronda, n: v0 - c.vida, cayo: en && !enPie(c) }; c.cobros.push(x); return { ...d, n: x.n, cayo: x.cayo }; }).filter(d => d.n);
  P.cierre = { fin, danos };
}
/* deshace solo lo que sacó el cierre, sin volver atrás el turno */
function devolverCierre(P) {
  P.cierre.danos.forEach(d => { const c = de(P, d.id); if (!c) return; c.vida = Math.min(c.n.vida, c.vida + d.n); if (d.cayo && c.estado === 'fuera') c.estado = 'en'; c.cobros = c.cobros.filter(x => x.ronda !== P.ronda); });
  P.avisos = P.avisos.filter(a => a.desde !== P.ronda); P.cierre.danos = [];
}

/* ---------- Vida y efectos ---------- */
function vida(P, ids, delta, { desde = 0, por = '' } = {}) {
  ids.map(id => de(P, id)).filter(Boolean).forEach(c => {
    const antes = palabra(c), v0 = c.vida; c.vida = Math.max(0, Math.min(c.n.vida, c.vida + delta));
    if (c.vida <= 0 && c.estado === 'en') c.estado = 'fuera';
    if (c.oculto || c.vida === v0) return;
    const d = c.vida - v0;
    const ahora = palabra(c), N = nombrePub(P, c);
    if (c.pj) {
      avisar(P, c.vida <= 0 ? 'Quedaste fuera de combate.' : d < 0 ? `Perdiste ${-d} de vida${por ? ' por ' + por.toLowerCase() : ''}.` : `Recuperaste ${d} de vida.`, c.pj, { desde });
      if (ahora !== antes) avisar(P, `${N}: ${ahora.toLowerCase()}.`, 'todos', { menos: c.pj, desde });
    } else if (revelado(c).vida === 'numeros') avisar(P, `${N}: ${c.vida} de ${c.n.vida} de vida.`, 'todos', { sobre: c.id, tipo: 'numeros', desde });
    else if (revelado(c).vida && ahora !== antes) avisar(P, `${N}: ${ahora.toLowerCase()}.`, 'todos', { sobre: c.id, tipo: 'vida', desde });
    // de un enemigo sin revelar no se escribe nada: ni que perdió, ni que cayó
  });
}
/* causa: el personaje que lo puso. Cada jugador ve en los enemigos solo lo que causó el suyo, mientras dure lo que puso él */
function efecto(P, ids, e, rondas, causa = null) {
  ids.map(id => de(P, id)).filter(Boolean).forEach(c => {
    const viejo = c.efectos.find(x => x.nombre === e.nombre && (x.hasta == null || x.hasta > P.ronda)), hasta = rondas == null ? null : P.ronda + rondas;
    c.efectos = c.efectos.filter(x => x.nombre !== e.nombre); // el mismo efecto se renueva, no se apila
    c.efectos.push({ nombre: e.nombre, dano: e.dano || 0, dur: rondas, hasta, causas: { ...(viejo && viejo.causas), ...(causa ? { [causa]: hasta } : {}) } });
    if (c.oculto) return;
    const n = e.nombre.toLowerCase(), N = nombrePub(P, c);
    if (c.pj) { avisar(P, `Tenés ${n}.`, c.pj); avisar(P, `${N}: ${n}.`, 'todos', { menos: c.pj }); return; }
    if (causa) avisar(P, `${N}: le pusiste ${n}.`, causa, { sobre: c.id, tipo: 'propio' });
    if (revelado(c).estados) avisar(P, `${N}: ${n}.`, 'todos', { menos: causa, sobre: c.id, tipo: 'estados' });
  });
}
function sale(P, c, estado) { c.estado = estado; if (!c.oculto && (c.pj || revelado(c).vida)) avisar(P, `${nombrePub(P, c)}: ${palabra(c).toLowerCase()}.`, 'todos', c.pj ? {} : { sobre: c.id, tipo: 'vida' }); }
function ocultar(P, c, si) { c.oculto = si; if (!si) { numerar(P, c); avisar(P, `Aparece ${nombrePub(P, c)}.`, 'todos', { sobre: c.id }); ver(P); } else P.vistos = P.vistos.filter(v => v.id !== c.id); }
function alias(P, c, t) { c.alias = t.trim(); numerar(P, c); }
function refuerzo(P, c) {
  P.gente.push(c); c.ini = dado(c.n.vel); numerar(P, c);
  let i = P.orden.findIndex(id => de(P, id).ini < c.ini); if (i < 0) i = P.orden.length;
  const pos = P.orden.indexOf(P.turno); P.orden.splice(i, 0, c.id);
  const paso = i <= pos; if (paso) P.actuaron.push(c.id);
  if (!c.oculto) avisar(P, `Llega ${nombrePub(P, c)}.`, 'todos', { sobre: c.id });
  return paso ? P.ronda + 1 : P.ronda;
}
function mover(P, id, i) { P.orden = P.orden.filter(x => x !== id); P.orden.splice(i, 0, id); }
function sacar(P, id) { if (P.turno === id) siguiente(P); P.gente = P.gente.filter(c => c.id !== id); P.orden = P.orden.filter(x => x !== id); P.vistos = P.vistos.filter(v => v.id !== id); if (P.turno === id) P.turno = P.orden[0] || null; }

/* ---------- Ataque guiado ---------- */
const ataques = c => ['arma', 'dist', 'mag', 'mano'].filter(t => c.n[R.TIPOS[t].dan] > 0 && (t !== 'mano' || !c.n.dano));
const mejor = c => ataques(c).sort((a, b) => c.n[R.TIPOS[b].dan] - c.n[R.TIPOS[a].dan])[0] || null;
const TODAS = Object.keys(R.DEFENSAS);
const concentrado = (P, c) => activos(c, P.ronda).some(e => e.nombre === 'Concentrado');
const poder = A => A.dan * A.mult * (A.crit ? 2 : 1);
function nuevoAtaque(P, de_, tipo, extra = {}) { P.ataque = { de: de_, a: null, tipo, hab: null, costo: 0, mult: 1, crit: false, vel: 0, dan: 0, permitidas: TODAS, origen: 'turno', def: null, vd: null, dd: null, emp: null, inter: null, res: null, pila: [], ...extra }; return P.ataque; }
function tirar(P) { const A = P.ataque, c = de(P, A.de), T = R.TIPOS[A.tipo]; A.vel = dado(c.n[T.vel]); A.dan = dado(c.n[T.dan]); A.crit = C.azar() < .01; A.def = null; A.emp = null; evaluar(P); }
function apuntar(P, id) { P.ataque.a = id; P.ataque.inter = null; if (P.ataque.propio) evaluar(P); else tirar(P); }
/* ---------- El jugador ataca desde su celular. Lo que manda es una propuesta: no cambia nada hasta que el GM acepta.
   La pantalla del celular responde igual si es su turno de verdad o si está actuando un oculto. ---------- */
const ataquesDe = c => [...ataques(c).map(t => ({ que: R.TIPOS[t].nombre, tipo: t, hab: null, costo: 0, mult: 1 })), ...c.habs.filter(h => h.at).map(h => ({ que: h.nombre, tipo: h.at.tipo || mejor(c), hab: h.nombre, costo: h.costo || 0, mult: h.at.mult || 1 }))];
function proponer(P, pj, x) {
  const c = P.gente.find(g => g.pj === pj), u = P.vistos[P.vistos.length - 1]; if (!c || !u || u.id !== c.id || P.propuesta || (P.ataque && P.ataque.propio)) return;
  P.propuesta = { pj, ...x }; if (P.turno === c.id && !P.ataque) tomar(P);
}
function tomar(P) {
  const x = P.propuesta, c = P.gente.find(g => g.pj === x.pj), a = de(P, x.a); P.propuesta = null;
  nuevoAtaque(P, c.id, x.tipo, { a: enPie(a) ? x.a : null, hab: x.hab, costo: usada(P, c) === x.hab ? 0 : x.costo, mult: x.mult, vel: x.vel, dan: x.dan, crit: x.crit, propio: x }); evaluar(P);
}
function descartar(P) { const x = P.propuesta || (P.ataque && P.ataque.propio); if (P.propuesta) P.propuesta = null; else P.ataque = null; if (x) avisar(P, 'El GM dejó pasar tu ataque.', x.pj); }
function opciones(P) {
  const A = P.ataque, d = de(P, A.a); if (!A.permitidas.length) return [];
  if (A.inter && A.inter.llega) return A.permitidas.filter(x => x !== 'esquivar');
  if (R.superaReaccion(A.vel, d.n.vel)) return d.lejos ? A.permitidas.filter(x => x === 'bloquear') : [];
  return A.permitidas;
}
const statDef = d => d.n.dano > 0 ? 'dano' : 'fue';
function defender(P, cual) {
  const A = P.ataque, d = de(P, A.a), t = mejor(d); A.def = cual; A.emp = null; A.x = null;
  A.vd = cual === 'bloquear' ? null : dado(d.n[cual === 'contra' && t ? R.TIPOS[t].vel : 'vel']);
  A.dd = cual === 'bloquear' || cual === 'desviar' ? dado(d.n[statDef(d)]) : null;
  evaluar(P);
}
function empate(P, cual) { const A = P.ataque, d = de(P, A.a); A.emp = cual; A.dd = cual === 'debil' ? dado(d.n[statDef(d)]) : null; evaluar(P); }
function interponer(P, id) {
  const A = P.ataque, c = de(P, id), v = dado(c.n.vel), llega = v > A.vel;
  A.inter = { id, v, llega, por: A.a }; if (llega) A.a = id; A.def = null; evaluar(P);
}
/* Arma la cuenta con lo tirado hasta acá. No cambia la vida de nadie. */
function evaluar(P) {
  const A = P.ataque; A.res = null; if (!A.a) return;
  const D = poder(A), op = opciones(P), at = de(P, A.de), d = de(P, A.a), N = c => nombre(P, c);
  if (A.def && A.def !== 'nada' && !op.includes(A.def)) A.def = null;
  if (!op.length) A.def = 'nada'; else if (A.def === 'nada') A.def = null;
  if (!A.def) return;
  const golpe = (c, x) => { const k = concentrado(P, c); return { a: c.id, n: R.redondear(x * (k ? 1.2 : 1)), exacto: x, conc: k }; };
  const res = (motivo, golpes = [], sigue = null, dice = '') => { A.res = { motivo: motivo + (golpes.some(g => g.conc) ? ' Está concentrado: 20 % más.' : ''), golpes, sigue, dice }; };
  const contra = (origen, permitidas) => mejor(d) ? { de: d.id, a: at.id, tipo: mejor(d), origen, permitidas: permitidas || TODAS } : null;
  if (A.def === 'nada') return res(A.permitidas.length ? `Demasiado rápido: ${A.vel} supera la Reacción de ${N(d)} (${R.reaccion(d.n.vel)}). No hay defensa.` : `${N(d)} no llega a defenderse. Entra todo.`, [golpe(d, D)]);
  if (A.def === 'bloquear') { const r = R.bloquear(A.dd, D); return res(r.motivo, r.dano ? [golpe(d, r.dano)] : []); }
  if (A.def === 'esquivar') {
    const r = R.esquivar(A.vd, A.vel, D);
    if (r.caso !== 'empate') return res(r.motivo, r.dano ? [golpe(d, r.dano)] : []);
    if (!A.emp) return;
    if (A.emp === 'debil') { const b = R.bloquear(A.dd / 2, D); return res(`Empate en velocidad y bloqueo débil, con la mitad de ${A.dd}. ${b.motivo}`, b.dano ? [golpe(d, b.dano)] : []); }
    const s = contra('improvisado'); if (s) s.supera = A.vd;
    return res(r.motivo + ' Entra todo.', [golpe(d, D)], s, `${N(d)} responde con un ataque rápido`);
  }
  if (A.def === 'desviar') {
    const r = R.desviar(A.vd, A.dd, A.vel, D);
    if (r.caso === 'desprotegido') return res(r.motivo, [golpe(d, D)], { de: at.id, a: d.id, tipo: A.tipo, origen: 'extra', permitidas: ['bloquear', 'contra'] }, `${N(at)} ataca otra vez`);
    if (r.caso === 'evita') return res(r.motivo, [], contra('gratis'), `${N(d)} pega gratis`);
    if (r.caso === 'parte') return res(r.motivo, r.dano ? [golpe(r.a === 'def' ? d : at, r.dano)] : []);
    if (!A.x) A.x = { a: dado(at.n[R.TIPOS[A.tipo].dan]), d: dado(d.n[statDef(d)]) };
    return res(r.motivo, [golpe(d, A.x.a), golpe(at, A.x.d)], { vuelta: true }, 'Otra vuelta de golpes');
  }
  const s = contra('contra'); if (!s) return res(`${N(d)} no tiene con qué devolver el golpe. Entra todo.`, [golpe(d, D)]);
  s.vel = A.vd;
  if (R.contraPrimero(A.vd, A.vel)) return res(`${N(d)} es mucho más rápid${d.g === 'f' ? 'a' : 'o'} (${A.vd} contra ${A.vel}): pega primero.`, [], { ...s, luego: { de: at.id, a: d.id, dano: D, motivo: `Ahora llega el golpe de ${N(at)}, que sigue en pie.` } }, `${N(d)} contraataca`);
  res(`${N(d)} recibe el golpe y después devuelve uno.`, [golpe(d, D)], s, `${N(d)} contraataca`);
}
/* El GM aceptó: recién acá cambia la vida */
function aplicar(P, seguir = true) {
  const A = P.ataque, at = de(P, A.de), s = A.res.sigue, pila = A.pila.slice();
  if (A.costo) { at.mana = Math.max(0, at.mana - A.costo); usar(P, at, A.hab); }
  if (A.propio) at.ataco = rondaVista(P);
  // al que ataca se le dice si el golpe entró; ni cuánto, ni qué defensa hubo, ni si se cruzó alguien que no ve
  const obj = de(P, A.inter && A.inter.llega ? A.inter.por : A.a);
  if (at.pj && obj && !obj.oculto && !(s && s.luego)) avisar(P, A.res.golpes.some(g => g.a === obj.id && g.n > 0) ? `Tu golpe le entró a ${nombrePub(P, obj)}.` : `Tu golpe no le entró a ${nombrePub(P, obj)}.`, at.pj, { sobre: obj.id });
  A.res.golpes.forEach(g => g.n > 0 && vida(P, [g.a], -g.n));
  P.ataque = null;
  if (s && s.vuelta) { if (seguir && enPie(at) && enPie(de(P, A.a))) { P.ataque = { ...A, costo: 0, propio: null, pila, x: null, res: null }; evaluar(P); P.ataque.res.motivo = 'Otra vuelta: se pegan los dos.'; return; } }
  else if (s && seguir && enPie(de(P, s.de)) && enPie(de(P, s.a))) {
    if (s.luego) pila.push(s.luego);
    nuevoAtaque(P, s.de, s.tipo, { a: s.a, origen: s.origen, permitidas: s.permitidas, pila }); const B = P.ataque; tirar(P);
    if (s.vel != null) B.vel = s.vel;
    if (s.supera != null && B.vel <= s.supera) B.permitidas = [];
    return evaluar(P);
  }
  else if (s && s.luego && !seguir) pila.push(s.luego);
  while (pila.length) { const g = pila.pop(); if (!enPie(de(P, g.de)) || !enPie(de(P, g.a))) continue;
    nuevoAtaque(P, g.de, A.tipo, { a: g.a, origen: 'demorado', def: 'nada', pila }); const k = concentrado(P, de(P, g.a));
    P.ataque.res = { motivo: g.motivo, golpes: [{ a: g.a, n: R.redondear(g.dano * (k ? 1.2 : 1)) }], sigue: null, dice: '' }; return; }
}

/* =====================================================================
   LO QUE VE UN JUGADOR. Sale armado de cero: nombres públicos, palabras en vez
   de números y nada de los ocultos. En la app real esto lo devuelve la base.
   ===================================================================== */
function paraJugador(S, pj) {
  const f = S.fichas.find(x => x.id === pj), P = S.pelea;
  const yoBase = { nombre: f.nombre, g: f.g, vida: f.vida, vidaMax: f.n.vida, mana: f.mana, manaMax: f.n.mana, n: f.n, habs: f.habs, efectos: (f.efectos || []).map(e => ({ nombre: e.nombre, quedan: null })), palabra: palabra({ ...f, estado: 'en' }) };
  if (S.resumen) return { estado: 'fin', yo: yoBase, fin: { rondas: S.resumen.pub.rondas, enemigos: S.resumen.pub.enemigos.map(e => ({ nombre: e.nombre, palabra: e.revelada ? e.palabra : null })) } };
  const mio = P && P.gente.find(c => c.pj === pj), ult = P && P.vistos[P.vistos.length - 1];
  // si el primero en actuar está oculto, para ellos la pelea todavía no empezó
  if (!P || !ult) return { estado: 'nada', yo: yoBase };
  const ronda = ult.ronda, visible = c => c && !c.oculto;
  const efs = (c, r) => activos(c, r).map(e => ({ nombre: e.nombre, quedan: e.hasta == null ? null : Math.min(e.dur, e.hasta - r), dano: e.dano }));
  // lo que sacó un cierre de ronda que ellos todavía no vieron se muestra recién con el próximo turno visible
  const cara = c => { const l = (c.cobros || []).filter(x => x.ronda > ronda); return l.length ? { ...c, vida: Math.min(c.n.vida, c.vida + l.reduce((s, x) => s + x.n, 0)), estado: l.some(x => x.cayo) && c.estado === 'fuera' ? 'en' : c.estado } : c; };
  const pie = c => enPie(cara(c));
  const base = c => ({ nombre: nombrePub(P, c), icono: c.alias ? 'user' : c.icono, tono: c.alias ? 8 : c.tono });
  const fila = c0 => {
    const c = cara(c0), f = { ...base(c), turno: c.id === ult.id, yo: c.pj === pj, pj: !!c.pj, palabra: null, vida: null, efectos: [], fuera: false };
    if (c.pj) return { ...f, palabra: palabra(c), efectos: efs(c, ronda).map(e => e.nombre), fuera: !enPie(c) };
    const r = revelado(c), mias = c.efectos.filter(e => { const h = (e.causas || {})[pj]; return h !== undefined && (h == null || h > ronda); });
    f.efectos = (r.estados ? efs(c, ronda) : mias).map(e => e.nombre);
    if (r.vida) { f.palabra = palabra(c); f.fuera = !enPie(c); if (r.vida === 'numeros') f.vida = { v: c.vida, max: c.n.vida }; }
    return f;
  };
  const hechos = P.vistos.filter(v => v.ronda === ronda).map(v => v.id);
  const pasados = P.actuaron.filter(id => visible(de(P, id)) && P.ronda === ronda);
  const s = P.ronda > ronda ? { id: P.orden.find(id => pie(de(P, id)) && visible(de(P, id))) } : proximo(P, ult.id, [...hechos, ...pasados], c => pie(c) && visible(c)), sig = s.id && s.id !== ult.id ? de(P, s.id) : null;
  const A = P.ataque, at = A && de(P, A.de); let pedido = null;
  if (mio && A && A.a === mio.id && A.origen !== 'demorado' && at && visible(at)) {
    const op = opciones(P), esEmpate = A.def === 'esquivar' && A.vd === A.vel;
    if (op.length) pedido = { de: nombrePub(P, at), opciones: op, elegida: A.def, empate: esEmpate && !A.emp };
  }
  const yo = mio ? { ...yoBase, vida: cara(mio).vida, mana: mio.mana, usada: mio.usada && mio.usada.ronda === ronda ? mio.usada.nombre : null, efectos: efs(mio, ronda), estaEnPelea: true } : yoBase;
  let ataque = null; const prop = P.propuesta && P.propuesta.pj === pj ? P.propuesta : A && A.propio && A.propio.pj === pj ? A.propio : null;
  if (prop) { const o = de(P, prop.a); ataque = { mandado: true, que: prop.que, a: visible(o) ? nombrePub(P, o) : null, vel: prop.vel, dan: prop.dan, mult: prop.mult, crit: prop.crit }; }
  else if (mio && ult.id === mio.id && pie(mio)) ataque = { mandado: false, ya: mio.ataco === ronda, con: ataquesDe(mio).map(x => ({ ...x, vmax: mio.n[R.TIPOS[x.tipo].vel], dmax: mio.n[R.TIPOS[x.tipo].dan], alcanza: x.costo <= mio.mana || yo.usada === x.hab })), objetivos: objetivos(P, pj).map(id => base(de(P, id))) };
  return { estado: 'pelea', ronda, turno: fila(de(P, ult.id)), sigue: sig && { nombre: nombrePub(P, sig), yo: sig.pj === pj }, yo, pedido, ataque,
    // el enemigo que ya no pelea sale de la lista sin decir por qué, salvo que el GM muestre su vida
    lista: P.orden.map(id => de(P, id)).filter(c => visible(c) && (c.pj || pie(c) || c.id === ult.id || revelado(c).vida)).map(fila),
    avisos: P.avisos.filter(a => ((a.para === 'todos' && a.menos !== pj) || a.para === pj) && (a.desde || 0) <= ronda && sirve(P, a)).slice(-3).map(a => a.t).reverse() };
}
/* un aviso sobre un enemigo se calla si el GM volvió a taparlo */
function sirve(P, a) { if (!a.sobre) return true; const c = de(P, a.sobre); if (!c || c.oculto) return false; const r = revelado(c); return a.tipo === 'vida' ? !!r.vida : a.tipo === 'numeros' ? r.vida === 'numeros' : a.tipo === 'estados' ? !!r.estados : true; }
/* a quién puede apuntar un jugador: enemigos en pie que ve. Devuelve ids para este archivo; al celular solo le llega la posición en la lista */
function objetivos(P, pj) { const rv = rondaVista(P); return P.orden.filter(id => { const c = de(P, id); return !c.oculto && c.bando !== 'grupo' && (enPie(c) || (c.cobros || []).some(x => x.ronda > rv && x.cayo)); }); }

/* ---------- Terminar ---------- */
function resumen(P) {
  const l = g => ({ nombre: nombre(P, g), estado: palabra(g), vida: g.vida, max: g.n.vida, oculto: g.oculto, pj: g.pj });
  const rp = (P.vistos[P.vistos.length - 1] || { ronda: 1 }).ronda;
  return { rondas: P.ronda, minutos: Math.max(1, Math.round((Date.now() - P.inicio) / 60000)), grupo: P.gente.filter(c => c.bando === 'grupo').map(l), enemigos: P.gente.filter(c => c.bando !== 'grupo').map(l),
    pub: { rondas: rp, enemigos: P.gente.filter(c => c.bando !== 'grupo' && !c.oculto).map(c => ({ nombre: nombrePub(P, c), revelada: !!revelado(c).vida, palabra: revelado(c).vida ? palabra(c) : null })) } };
}

Object.assign(C, { dado, de, enPie, ver, nombre, nombrePub, lista, palabra, combatiente, empezar, proximo, siguiente, quedan, activos, vida, efecto, sale, ocultar, alias, refuerzo, mover, sacar, ataques, mejor, nuevoAtaque, tirar, apuntar, opciones, defender, empate, interponer, evaluar, aplicar, poder, concentrado, statDef, paraJugador, resumen, revelado, usada, usar, devolverCierre, proponer, tomar, descartar, objetivos });
raiz.COMBATE = C; if (typeof module !== 'undefined') module.exports = C;
})(typeof window !== 'undefined' ? window : globalThis);
