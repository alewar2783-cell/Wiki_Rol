/* =====================================================================
   MOTOR: cuentas, nombre y lectura del texto. No toca la pantalla.
   S = estado (piezas y guardados). r = receta: { esp, mods, equipo, habs, ajustes, nombre }
   ===================================================================== */
(function (raiz) {
'use strict';
const CLAVES = ['vida', 'mana', 'vel', 'prec', 'fue', 'dano', 'dist', 'mag'];
const de = (lista, id) => lista.find(x => x.id === id);
const minus = t => t ? t[0].toLocaleLowerCase('es') + t.slice(1) : t;
const mayus = t => t ? t[0].toLocaleUpperCase('es') + t.slice(1) : t;
const sinTildes = t => t.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ');
const slug = t => sinTildes(t).replace(/ñ/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pieza';
const num = v => String(Math.round(v * 100) / 100).replace('.', ',').replace('-', '−');

const recetaVacia = () => ({ esp: null, mods: [], equipo: [], habs: [], ajustes: {}, nombre: '', pelea: '', botin: '' });
const copia = x => JSON.parse(JSON.stringify(x));

/* Femenino probable de una palabra: acorazado/acorazada, volador/voladora, de hielo/de hielo */
function femenino(t) {
  if (/\s/.test(t.trim())) return t;
  if (/[^aeiou]?or$/i.test(t)) return t + 'a';
  if (/o$/i.test(t)) return t.replace(/o$/i, 'a');
  return t;
}
const generoProbable = t => /a$/i.test(t.trim().split(/\s+/)[0] || '') ? 'f' : 'm';

/* Lo que suma un equipo: lo bueno se multiplica por el material, lo malo no */
function cambiosEquipo(p, m) {
  const suma = {};
  p.cambios.forEach(([k, , v]) => { suma[k] = (suma[k] || 0) + (v > 0 ? v * m.factor : v); });
  (m.cambios || []).forEach(([k, , v]) => { suma[k] = (suma[k] || 0) + v; });
  return CLAVES.filter(k => suma[k]).map(k => [k, '+', Math.round(suma[k])]);
}
const nombreEquipo = (p, m) => p.nombre + ' de ' + minus(m.nombre);

function modsDe(S, r) {
  const pos = g => { const i = S.grupos.findIndex(x => x.id === g); return i < 0 ? 99 : i; };
  return r.mods.map(id => de(S.mods, id)).filter(Boolean).sort((a, b) => pos(a.grupo) - pos(b.grupo) || S.mods.indexOf(a) - S.mods.indexOf(b));
}
const equipoDe = (S, r) => r.equipo.map(([p, m]) => [de(S.piezas, p), de(S.materiales, m)]).filter(([p, m]) => p && m);

/* «Jefa araña gigante venenosa de hielo con armadura de oro y espada de hierro» */
function nombreAuto(S, r) {
  const e = de(S.especies, r.esp); if (!e) return '';
  const ms = modsDe(S, r), leer = m => minus(e.g === 'f' ? (m.f || m.nombre) : m.nombre);
  const antes = ms.filter(m => m.antes).map(leer);
  const resto = ms.filter(m => !m.antes);
  const esDe = m => /^(de|del|con|sin)\s/i.test(m.nombre);
  const orden = { rango: 1 };
  const adj = resto.filter(m => !esDe(m)).sort((a, b) => (orden[a.grupo] || 0) - (orden[b.grupo] || 0)).map(leer);
  const con = resto.filter(esDe).map(leer);
  const eq = equipoDe(S, r).map(([p, m]) => minus(nombreEquipo(p, m)));
  const lista = eq.length > 1 ? eq.slice(0, -1).join(', ') + (/^h?i/i.test(eq[eq.length - 1]) ? ' e ' : ' y ') + eq[eq.length - 1] : eq[0];
  return mayus([...antes, antes.length ? minus(e.nombre) : e.nombre, ...adj, ...con].join(' ') + (lista ? ' con ' + lista : ''));
}

function calcular(S, r) {
  const e = de(S.especies, r.esp); if (!e) return null;
  const ms = modsDe(S, r), eq = equipoDe(S, r), n = {};
  CLAVES.forEach(k => {
    const base = e.n[k] || 0, pasos = [];
    ms.forEach(m => m.cambios.forEach(([c, op, v]) => { if (c === k) pasos.push({ op, v, de: m.nombre, clase: 'mod', id: m.id }); }));
    eq.forEach(([p, m]) => cambiosEquipo(p, m).forEach(([c, op, v]) => { if (c === k) pasos.push({ op, v, de: nombreEquipo(p, m), clase: 'pieza', id: p.id }); }));
    const peso = { '*': 0, '+': 1, '=': 2 };
    const orden = pasos.map((p, i) => [p, i]).sort((a, b) => peso[a[0].op] - peso[b[0].op] || a[1] - b[1]).map(x => x[0]);
    let v = base;
    orden.forEach(p => { v = p.op === '*' ? v * p.v : p.op === '+' ? v + p.v : p.v; });
    const minimo = k === 'vida' ? 1 : 0, crudo = v;
    v = Math.max(minimo, Math.round(v));
    const aj = r.ajustes[k];
    n[k] = { base, pasos: orden.filter(p => !(p.op === '*' && base === 0)), cuenta: v, valor: aj == null ? v : aj, ajuste: aj == null ? null : aj, redondeo: Math.abs(crudo - v) > 1e-9 };
  });
  const habs = [], suma = (id, dd) => { const h = de(S.habs, id); if (h && !habs.some(x => x.id === id)) habs.push({ ...h, de: dd }); };
  e.habs.forEach(id => suma(id, 'propia')); ms.forEach(m => m.hab && suma(m.hab, m.nombre)); r.habs.forEach(id => suma(id, 'agregada'));
  const reglas = ms.filter(m => m.regla).map(m => ({ de: m.nombre, texto: m.regla }))
    .concat(eq.filter(([, m]) => m.regla).map(([, m]) => ({ de: m.nombre, texto: m.regla })));
  return { especie: e, nombre: r.nombre || nombreAuto(S, r), n, habs, reglas, pelea: r.pelea || e.pelea || '', botin: r.botin || e.botin || '' };
}

/* «30 × 2 (Gigante) + 24 (Armadura de oro)» */
function cuentaTexto(c) {
  let t = num(c.base);
  c.pasos.forEach(p => { t += (p.op === '*' ? ' × ' + num(p.v) : p.op === '=' ? ' → ' + num(p.v) : (p.v < 0 ? ' − ' : ' + ') + num(Math.abs(p.v))) + ' (' + p.de + ')'; });
  return t;
}

/* Dificultad: qué parte de la vida del grupo se pierde hasta ganar. Es una guía, no el Simulador. */
function dificultad(S, items) {
  const M = S.mesa; let vida = 0, golpe = 0;
  items.forEach(({ receta, cant }) => { const c = calcular(S, receta); if (!c) return;
    const ataque = Math.max(c.n.dano.valor, c.n.dist.valor, c.n.mag.valor);
    vida += c.n.vida.valor * cant; golpe += cant * (ataque / 2) * Math.min(1, Math.max(.35, c.n.prec.valor / 18)); });
  const turnos = vida / Math.max(1, M.n * M.dano / 2);
  const perdida = turnos * golpe / Math.max(1, M.n * M.vida);
  const [id, nombre, tono] = perdida < .12 ? ['facil', 'Fácil', 'ok'] : perdida < .4 ? ['pareja', 'Pareja', ''] : perdida < .95 ? ['dificil', 'Difícil', 'warn'] : ['mortal', 'Mortal', 'bad'];
  return { id, nombre, tono, turnos: Math.max(1, Math.ceil(turnos)), perdida };
}

/* ---------- Leer «3 esqueletos gigantes con armadura de oro y regenerar» ---------- */
function distancia1(a, b) { // ¿iguales salvo un error de tipeo?
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}
const plurales = p => [p, p + 's', p + 'es'];
function leer(S, texto) {
  const pal = sinTildes(texto).replace(/[^a-zñ0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const orig = texto.replace(/[.,;+()«»"]+/g, ' ').split(/\s+/).filter(Boolean);
  const r = recetaVacia(); let cant = 1; const sobra = [], pend = []; let ultimaPieza = null, n = 0;
  const dic = [];
  const meter = (clase, id, t) => dic.push({ clase, id, p: sinTildes(t).split(/\s+/) });
  S.especies.forEach(x => meter('esp', x.id, x.nombre));
  S.mods.forEach(x => { meter('mod', x.id, x.nombre); if (x.f && x.f !== x.nombre) meter('mod', x.id, x.f); });
  S.habs.forEach(x => meter('hab', x.id, x.nombre));
  S.piezas.forEach(x => meter('pieza', x.id, x.nombre));
  S.materiales.forEach(x => [x.nombre, ...(x.alias || [])].forEach(t => meter('mat', x.id, t)));
  dic.sort((a, b) => b.p.length - a.p.length);
  const igual = (a, b, laxo) => plurales(b).includes(a) || (laxo && b.length >= 5 && distancia1(a, b));
  const buscar = (i, laxo, clases) => dic.find(d => (!clases || clases.includes(d.clase)) && d.p.every((w, j) => pal[i + j] != null && igual(pal[i + j], w, laxo)));
  const RELLENO = ['con', 'y', 'e', 'un', 'una', 'la', 'el', 'los', 'las', 'de', 'habilidad', 'mas', 'x'];
  for (let i = 0; i < pal.length;) {
    if (/^\d+$/.test(pal[i])) { cant = Math.max(1, Math.min(20, +pal[i])); i++; continue; }
    const trasPieza = ultimaPieza && !ultimaPieza[1];
    const j = pal[i] === 'de' && trasPieza ? i + 1 : i;
    let d = trasPieza && buscar(j, false, ['mat']) || trasPieza && buscar(j, true, ['mat']), desde = j;
    if (!d) { d = buscar(i, false, ['esp', 'mod', 'hab', 'pieza', 'mat']) || buscar(i, true, ['esp', 'mod', 'hab', 'pieza']); desde = i; }
    if (d && !(d.clase === 'esp' && r.esp)) {
      n++;
      if (d.clase === 'esp') r.esp = d.id;
      else if (d.clase === 'mod') ponerMod(S, r, d.id);
      else if (d.clase === 'hab') { if (!r.habs.includes(d.id)) r.habs.push(d.id); }
      else if (d.clase === 'pieza') { ultimaPieza = [d.id, null]; pend.push(ultimaPieza); }
      else pend.filter(x => !x[1]).forEach(x => { x[1] = d.id; });
      i = desde + d.p.length; continue;
    }
    if (RELLENO.includes(pal[i]) && !(pal[i] === 'de' && pal[i + 1] && !buscar(i + 1, true) && !RELLENO.includes(pal[i + 1]))) { i++; continue; }
    // lo que no existe: junta «de cristal» como un solo pedazo
    const t = [orig[i] || pal[i]]; i++;
    if (pal[i - 1] === 'de') { t.push(orig[i] || pal[i]); i++; }
    sobra.push({ texto: t.join(' '), pieza: ultimaPieza && !ultimaPieza[1] && t[0].toLowerCase() === 'de' ? ultimaPieza[0] : null });
  }
  const porDefecto = de(S.materiales, 'hierro') ? 'hierro' : (S.materiales[0] || {}).id;
  pend.forEach(([p, m]) => { if (m || porDefecto) ponerEquipo(r, p, m || porDefecto); });
  return { receta: r, cant, sobra, n };
}

function ponerMod(S, r, id) {
  const m = de(S.mods, id), g = de(S.grupos, m.grupo);
  if (g && g.uno) r.mods = r.mods.filter(x => (de(S.mods, x) || {}).grupo !== m.grupo);
  if (!r.mods.includes(id)) r.mods.push(id);
}
/* de cada pieza se lleva una sola: elegir otra de oro reemplaza la de hierro */
function ponerEquipo(r, p, m) {
  const i = r.equipo.findIndex(x => x[0] === p);
  if (i < 0) r.equipo.push([p, m]); else r.equipo[i] = [p, m];
}

/* Quién usa una pieza (para avisar antes de borrar) */
function usos(S, clase, id) {
  const usa = r => clase === 'especie' ? r.esp === id : clase === 'mod' ? r.mods.includes(id) : clase === 'hab' ? r.habs.includes(id)
    : clase === 'pieza' ? r.equipo.some(e => e[0] === id) : clase === 'material' ? r.equipo.some(e => e[1] === id) : false;
  const out = [];
  S.combos.forEach(c => usa(c.receta) && out.push(['Combinación', nombreDe(S, c.receta)]));
  S.conjuntos.forEach(g => g.items.some(i => usa(i.receta)) && out.push(['Grupo', g.nombre]));
  if (clase === 'hab') { S.especies.forEach(e => e.habs.includes(id) && out.push(['Especie', e.nombre])); S.mods.forEach(m => m.hab === id && out.push(['Modificador', m.nombre])); }
  if (clase === 'tipo') S.especies.forEach(e => e.tipo === id && out.push(['Especie', e.nombre]));
  if (clase === 'grupo') S.mods.forEach(m => m.grupo === id && out.push(['Modificador', m.nombre]));
  return out;
}
const nombreDe = (S, r) => r.nombre || nombreAuto(S, r) || 'Combinación sin especie';

const M = { CLAVES, de, minus, mayus, sinTildes, slug, num, recetaVacia, copia, femenino, generoProbable, cambiosEquipo, nombreEquipo, modsDe, equipoDe, nombreAuto, nombreDe, calcular, cuentaTexto, dificultad, leer, ponerMod, ponerEquipo, usos };
raiz.MOTOR = M; if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
