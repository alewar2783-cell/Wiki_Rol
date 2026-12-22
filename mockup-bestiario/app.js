/* =====================================================================
   PANTALLA: armador, guardadas y piezas. La portada está en galeria.js y los formularios en editor.js.
   Todo botón lleva data-a (acción) y data-v / data-w (sobre qué).
   ===================================================================== */
'use strict';
const F = window.FABRICA, M = window.MOTOR, { de, num, minus, copia } = M;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<i class="ph ph-${n} ${c}" aria-hidden="true"></i>`;
const NUM = F.NUMEROS, nk = k => NUM.find(x => x.k === k);
const plural = (n, s, p) => n + ' ' + (n === 1 ? s : p || s + 's');

/* ---------- Estado: S se guarda en el navegador; ui es lo de este momento ---------- */
const LLAVE = 'wiki-rol-mockup-bestiario-1';
const deFabrica = () => ({ ...copia({ tipos: F.tipos, especies: F.especies, grupos: F.grupos, mods: F.mods, piezas: F.piezas, materiales: F.materiales, frecuentes: F.frecuentes, habs: F.habs, combos: F.combos, conjuntos: F.conjuntos, mesa: F.mesa }),
  partida: [], ultimas: [], uso: {}, guLista: false, armando: { receta: M.recetaVacia(), cant: 1, combo: null }, grupo: { nombre: '', items: [], pelea: '', botin: '', id: null } });
let S = deFabrica(), guardaOk = true;
try { const t = localStorage.getItem(LLAVE); if (t) S = { ...S, ...JSON.parse(t) }; } catch (e) { guardaOk = false; }
const guardar = () => { try { localStorage.setItem(LLAVE, JSON.stringify(S)); guardaOk = true; } catch (e) { if (guardaOk) avisar('No entró en la memoria del navegador: al recargar se pierde lo último. Probá sacar alguna imagen.'); guardaOk = false; } };
const ui = { q: '', sel: 0, abierto: null, mas: {}, menu: null, dlg: null, ed: null, res: 'criatura', hoja: false, cerrados: {}, elegir: false, busq: false, gal: { tipo: '', dif: '', fav: false, de: '', orden: 'nombre', q: '' } };
const A = () => S.armando, R = () => S.armando.receta;
const LISTA = { especie: 'especies', mod: 'mods', pieza: 'piezas', material: 'materiales', hab: 'habs', tipo: 'tipos', grupo: 'grupos' };
const QUE = { especie: 'especie', mod: 'modificador', pieza: 'pieza de equipo', material: 'material', hab: 'habilidad', tipo: 'tipo', grupo: 'grupo' };
const nuevoId = (lista, nombre) => { const b = M.slug(nombre); let i = b, n = 2; while (de(lista, i)) i = b + '-' + n++; return i; };

const vista = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return p[0] === 'guardadas' ? { v: 'guardadas' } : p[0] === 'piezas' ? { v: 'piezas', c: LISTA[p[1]] ? p[1] : 'especie' } : p[0] === 'armar' && (de(S.especies, R().esp) || (S.grupo.items.length && ui.res === 'grupo')) ? { v: 'armar' } : { v: 'gal' }; };
const esCel = () => $('#app').clientWidth <= 760;

/* ---------- Avisos ---------- */
function avisar(texto, deshacer) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(texto)}</span>`;
  if (deshacer) { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = deshacer[0]; b.onclick = () => { t.remove(); deshacer[1](); }; t.append(b); }
  $('#toasts').replaceChildren(t); setTimeout(() => t.remove(), deshacer ? 9000 : 4500);
}
/* guarda una copia de todo antes de algo destructivo, para poder volver */
function conDeshacer(texto, fn) { const antes = copia(S); fn(); guardar(); pintar(); avisar(texto, ['Deshacer', () => { S = antes; guardar(); pintar(); }]); }

/* ---------- Armazón ---------- */
function barra() {
  const p = (i, l, c) => `<button class="ptab" data-a="fuera" data-v="${l}" ${c ? 'aria-current="page"' : ''}>${ic(i)}${l}</button>`;
  return `<header class="top"><button class="ptab mundo" data-a="fuera" data-v="Los ajustes del mundo"><span class="mk"></span><span>Valdeniebla</span>${ic('caret-down')}</button>
  <span class="solo-anc">${p('book-open-text', 'Wiki')}${p('users-three', 'Personajes')}${p('map-trifold', 'Mundo', 1)}${p('castle-turret', 'Mazmorras')}</span><span class="grow"></span><span class="av">A</span></header>`;
}
const navCel = () => `<nav class="mobnav panel solid" aria-label="Apartados">${[['house-simple', 'Inicio'], ['book-open-text', 'Wiki'], ['users-three', 'Personajes'], ['map-trifold', 'Mundo', 1], ['dots-three-outline', 'Más']].map(([i, l, c]) => `<button data-a="fuera" data-v="${l}" ${c ? 'aria-current="page"' : ''}>${ic(i)}${l}</button>`).join('')}</nav>`;
function cabecera(v) {
  const t = [['gal', 'Galería', '#/'], ['guardadas', 'Mis combinaciones', '#/guardadas'], ['piezas', 'Piezas', '#/piezas/' + (v.c || 'especie')]];
  return `<div class="cab"><div class="cab-t"><span class="crumb">Mundo ${ic('caret-right')}</span><h1 class="t-h2">Bestiario</h1><span class="chip gm" title="Los jugadores no ven nada de esta pantalla">${ic('eye-slash')}Solo GM</span></div>
  <nav class="tabs" aria-label="Partes del Bestiario">${t.map(([k, l, h]) => `<a href="${h}" ${v.v === k || (v.v === 'armar' && k === 'gal') ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <button class="btn crear" data-a="menu" data-v="crear" aria-haspopup="menu" aria-expanded="${ui.menu && ui.menu.k === 'crear' ? 'true' : 'false'}">${ic('plus')}Crear</button></div>`;
}

/* ---------- Buscador: elige, arma entero o crea ---------- */
function opciones() {
  const t = ui.q.trim(); if (!t) return [];
  const L = M.leer(S, t), out = [], q = M.sinTildes(t), G = vista().v === 'gal';
  // en la galería, lo que ya se ve como tarjeta no se repite en la lista
  if (G && !L.sobra.length && L.receta.esp && L.n === 1 && L.cant === 1) return [];
  if (G && !L.n && S.especies.some(e => !e.oculto && coincide(e, q))) return [];
  const arma = L.receta.esp || L.n;
  if (arma) {
    const r = copia(L.receta);
    if (!r.esp) { // sin especie: se suma a lo que ya está armado
      const act = R().esp ? M.nombreAuto(S, R()) : null, partes = [...r.mods.map(i => de(S.mods, i).nombre), ...M.equipoDe(S, r).map(([p, m]) => M.nombreEquipo(p, m)), ...r.habs.map(i => de(S.habs, i).nombre)];
      if (act) out.push({ i: 'plus-circle', t: 'Sumar ' + partes.join(', '), s: 'a ' + act, f: () => sumarLeido(L) });
      else out.push({ i: 'info', t: partes.join(', '), s: 'Elegí primero una criatura, o escribila también', f: null });
    } else { const hs = r.habs.map(i => de(S.habs, i).nombre); out.push({ i: 'hammer', t: (L.cant > 1 ? L.cant + ' × ' : '') + M.nombreAuto(S, r) + (hs.length ? ', ' + hs.join(', ') : ''), s: L.sobra.length ? 'Armar sin ' + L.sobra.map(x => '«' + x.texto + '»').join(', ') : 'Armar', f: () => { A().receta = r; A().cant = L.cant; A().combo = null; armado(); } }); }
  }
  const sug = (l, k, i) => l.filter(x => !x.oculto && M.sinTildes(x.nombre).split(' ').some((w, j, a) => a.slice(j).join(' ').startsWith(q))).slice(0, 3).forEach(x => out.push({ i, t: x.nombre, s: QUE[k], f: () => ponerPieza(k, x.id) }));
  if (!L.receta.esp || L.sobra.length || L.n === 1) {
    if (!G && !(L.receta.esp && L.n === 1 && !L.sobra.length)) sug(S.especies, 'especie', 'paw-print');
    if (R().esp && !L.n) { sug(S.mods, 'mod', 'sliders-horizontal'); sug(S.habs, 'hab', 'sparkle'); sug(S.piezas, 'pieza', 'shield'); }
  }
  // lo que no existe se puede crear acá mismo
  const falta = L.sobra.filter((x, i) => L.sobra.length < 3 || i < 1).map(x => ({ ...x }));
  if (!L.n && L.sobra.length > 1) { falta.length = 0; falta.push({ texto: t, pieza: null }); }
  falta.forEach(x => {
    const n = M.mayus(x.texto.trim()), esDe = /^de /i.test(n), base = { ...L };
    const crear = (kind, extra = {}) => () => { if (L.receta.esp) { A().receta = copia(L.receta); A().cant = L.cant; A().combo = null; } abrirEditor(kind, null, { nombre: n, ...extra }, true); };
    if (x.pieza) out.push({ i: 'plus', t: `Crear el material «${M.mayus(n.replace(/^de /i, ''))}»`, s: 'y ponerlo en ' + minus(de(S.piezas, x.pieza).nombre), f: crear('material', { nombre: M.mayus(n.replace(/^de /i, '')), _pieza: x.pieza }) });
    out.push({ i: 'plus', t: `Crear el modificador «${n}»`, s: L.receta.esp || R().esp ? 'y dejarlo puesto' : '', f: crear('mod', esDe ? { grupo: de(S.grupos, 'origen') ? 'origen' : undefined } : {}) });
    if (!esDe) { if (!L.receta.esp) out.push({ i: 'plus', t: `Crear la especie «${n}»`, s: '', f: crear('especie') }); out.push({ i: 'plus', t: `Crear la habilidad «${n}»`, s: '', f: crear('hab') }); }
  });
  return out.slice(0, 7);
}
function sumarLeido(L) { L.receta.mods.forEach(m => M.ponerMod(S, R(), m)); L.receta.equipo.forEach(([p, m]) => M.ponerEquipo(R(), p, m)); L.receta.habs.forEach(h => R().habs.includes(h) || R().habs.push(h)); armado(); }
function armado() { ui.q = ''; if (R().esp) { S.uso = S.uso || {}; S.uso[R().esp] = Date.now(); } ui.busq = false; ui.elegir = false; ui.abierto = null; ui.res = 'criatura'; guardar(); if (vista().v !== 'armar') location.hash = '#/armar'; pintar(); }
function ponerPieza(k, id) {
  const r = R();
  if (k === 'especie') { if (r.esp !== id) { r.ajustes = {}; r.nombre = ''; r.pelea = ''; r.botin = ''; A().combo = null; } r.esp = id; }
  else if (!r.esp) return avisar('Elegí primero una criatura.');
  else if (k === 'mod') M.ponerMod(S, r, id); else if (k === 'hab') { if (!r.habs.includes(id)) r.habs.push(id); }
  else if (k === 'pieza') M.ponerEquipo(r, id, (de(S.materiales, 'hierro') || S.materiales[0]).id);
  armado();
}
const htmlOpc = () => { const o = opciones(); ui.sel = Math.min(ui.sel, Math.max(0, o.length - 1)); return !ui.busq || !ui.q.trim() || (!o.length && vista().v === 'gal') ? '' : `<div class="menu sug" role="listbox" id="sug" aria-label="Sugerencias">${o.length ? o.map((x, i) => `<div role="option" id="op${i}" class="opt ${x.f ? '' : 'nof'}" data-a="opc" data-v="${i}" aria-selected="${i === ui.sel}">${ic(x.i)}<span class="grow">${esc(x.t)}</span><span class="end">${esc(x.s)}</span></div>`).join('') : '<p class="muted pad">No encontré nada con eso.</p>'}</div>`; };
function pintarOpc() { const c = $('#sugs'); if (!c) return; c.innerHTML = htmlOpc(); const q = $('#q'), h = !!$('#sug'); q.setAttribute('aria-expanded', h); h ? q.setAttribute('aria-activedescendant', 'op' + ui.sel) : q.removeAttribute('aria-activedescendant'); }
const buscador = () => `<div class="busca">${vista().v === 'armar' ? `<a class="btn volver" href="#/">${ic('arrow-left')}Galería</a>` : ''}<div class="caja">${ic('magnifying-glass')}<input class="input" id="q" role="combobox" aria-autocomplete="list" aria-controls="sug" aria-expanded="false" autocomplete="off" spellcheck="false" placeholder="${vista().v === 'gal' ? 'Buscá, o escribila' : 'Escribila'} entera: esqueleto gigante armadura de oro" aria-label="Buscar una pieza o escribir la criatura entera" value="${esc(ui.q)}"></div><div id="sugs"></div>
 <button class="btn" data-a="menu" data-v="dado" aria-haspopup="menu" title="Una combinación al azar">${ic('shuffle')}<span>Sorprendeme</span></button></div>`;

/* ---------- Armar ---------- */
function listaCriaturas() {
  const tipos = [...S.tipos, { id: null, nombre: 'Sin tipo', icono: 'tag' }];
  return tipos.map(t => { const l = S.especies.filter(e => !e.oculto && (t.id ? e.tipo === t.id : !de(S.tipos, e.tipo))); if (!l.length) return '';
    const c = ui.cerrados[t.id]; return `<section class="tipo"><button class="tipo-h" data-a="plegar" data-v="${t.id}" aria-expanded="${!c}">${ic(t.icono || 'tag')}<span>${esc(t.nombre)}</span>${ic(c ? 'caret-right' : 'caret-down', 'cv')}</button>${c ? '' : `<div class="cris">${l.map(e => `<button class="cri" data-a="esp" data-v="${e.id}" aria-pressed="${R().esp === e.id}">${esc(e.nombre)}</button>`).join('')}</div>`}</section>`; }).join('');
}
const chip = (a, v, txt, on, tit = '') => `<button class="pz" data-a="${a}" data-v="${v}" aria-pressed="${on}" ${tit ? `title="${esc(tit)}"` : ''}>${esc(txt)}</button>`;
const sumarBtn = (k, v, l) => `<button class="pz mas" data-a="crear" data-v="${k}" data-w="${v}" aria-label="${esc(l)}" title="${esc(l)}">${ic('plus')}</button>`;
const signo = v => (v < 0 ? '−' : '+') + num(Math.abs(v));
const cambioTxt = ([k, op, v]) => minus(nk(k).n) + ' ' + (op === '*' ? '×' + num(v) : op === '=' ? '= ' + num(v) : signo(v));
const cambiosTxt = m => m.cambios.map(cambioTxt).join(', ');
const TOPE = 8;
function armador() {
  const r = R(), e = de(S.especies, r.esp);
  if (!e) {
    const faltaEsp = r.esp || r.mods.length || r.equipo.length || r.habs.length;
    return `<div class="vacio">${ic('puzzle-piece')}<h2 class="t-h3">${faltaEsp ? 'A esta combinación le falta la criatura' : 'Elegí una criatura para empezar'}</h2><p class="muted">Después le sumás tamaño, rango, equipo o habilidades.</p></div>
    ${S.ultimas.length ? `<div class="grupo"><h2 class="gl">Últimas que armaste</h2><div class="chips">${S.ultimas.map((u, i) => chip('ultima', i, M.nombreDe(S, u), false)).join('')}</div></div>` : ''}`;
  }
  const g = [...S.grupos, { id: null, nombre: 'Sin grupo', uno: false }].map(g => {
    const l = S.mods.filter(m => (g.id ? m.grupo === g.id : !de(S.grupos, m.grupo)) && (!m.oculto || r.mods.includes(m.id))); if (!g.id && !l.length) return '';
    const todo = ui.mas[g.id] || l.length <= TOPE, ver = todo ? l : l.filter((m, i) => i < TOPE - 1 || r.mods.includes(m.id));
    return `<div class="grupo" role="group" aria-label="${esc(g.nombre)}"><h2 class="gl">${esc(g.nombre)}${g.uno ? '' : '<small>los que quieras</small>'}</h2><div class="chips">${ver.map(m => chip('mod', m.id, m.nombre, r.mods.includes(m.id), [cambiosTxt(m), m.regla].filter(Boolean).join('. '))).join('')}${todo ? '' : `<button class="pz ver" data-a="mas" data-v="${g.id}">Ver todos</button>`}${g.id ? sumarBtn('mod', g.id, 'Crear un modificador de ' + minus(g.nombre)) : ''}</div></div>`; }).join('');
  const eqs = S.frecuentes.filter(([p, m]) => { const a = de(S.piezas, p), b = de(S.materiales, m); return a && b && !a.oculto && !b.oculto; });
  r.equipo.forEach(x => { if (de(S.piezas, x[0]) && de(S.materiales, x[1]) && !eqs.some(y => y[0] === x[0] && y[1] === x[1])) eqs.push(x); });
  const lleva = (p, m) => r.equipo.some(x => x[0] === p && x[1] === m);
  const eq = `<div class="grupo" role="group" aria-label="Equipo"><h2 class="gl">Equipo</h2><div class="chips">${eqs.map(([p, m]) => chip('eq', p + '|' + m, M.nombreEquipo(de(S.piezas, p), de(S.materiales, m)), lleva(p, m), M.cambiosEquipo(de(S.piezas, p), de(S.materiales, m)).map(cambioTxt).join(', '))).join('')}<button class="pz ver" data-a="mas" data-v="equipo" aria-expanded="${!!ui.mas.equipo}">${ui.mas.equipo ? 'Ver menos' : 'Todo el equipo'}</button></div>
   ${ui.mas.equipo ? `<div class="matriz">${S.piezas.filter(p => !p.oculto).map(p => `<div class="mf"><span>${esc(p.nombre)} de</span><div class="chips">${S.materiales.filter(m => !m.oculto).map(m => `<button class="pz" data-a="eq" data-v="${p.id}|${m.id}" aria-pressed="${lleva(p.id, m.id)}" aria-label="${esc(M.nombreEquipo(p, m))}">${esc(minus(m.nombre))}</button>`).join('')}</div></div>`).join('')}<div class="chips"><button class="btn sm quiet" data-a="crear" data-v="pieza">${ic('plus')}Pieza nueva</button><button class="btn sm quiet" data-a="crear" data-v="material">${ic('plus')}Material nuevo</button></div></div>` : ''}</div>`;
  const hs = S.habs.filter(h => !e.habs.includes(h.id) && (!h.oculto || r.habs.includes(h.id))), th = ui.mas.habs || hs.length <= 6;
  const ha = `<div class="grupo" role="group" aria-label="Habilidades"><h2 class="gl">Habilidades</h2><div class="chips">${hs.filter((h, i) => th || i < 4 || r.habs.includes(h.id)).map(h => chip('hab', h.id, h.nombre, r.habs.includes(h.id), h.texto)).join('')}${hs.length > 6 ? `<button class="pz ver" data-a="mas" data-v="habs">${ui.mas.habs ? 'Ver menos' : 'Ver las ' + hs.length}</button>` : ''}${sumarBtn('hab', '', 'Crear una habilidad')}</div></div>`;
  return g + eq + ha;
}

/* Resultado en vivo */
function filaNum(c, k) {
  const x = c.n[k], d = nk(k), ab = ui.abierto === k, tocado = x.pasos.length || x.ajuste != null;
  const cta = x.ajuste != null ? 'cambiado a mano' : x.pasos.length ? M.cuentaTexto(x) : '';
  return `<div class="nf ${ab ? 'ab' : ''}"><button class="nb ${tocado ? 'toc' : ''}" data-a="num" data-v="${k}" aria-expanded="${ab}">${ic(d.icono)}<span class="nl">${d.n}</span><span class="cta">${esc(cta)}</span><b class="num">${num(x.valor)}</b></button>${ab ? `<div class="nd">
   <p class="cu">${esc(d.n)} ${num(x.cuenta)} = ${esc(M.cuentaTexto(x))}${x.redondeo ? ', redondeado' : ''}</p>
   ${x.pasos.length ? `<div class="chips">${x.pasos.map(p => `<button class="btn sm quiet" data-a="editar" data-v="${p.clase}" data-w="${p.id}">${ic('pencil-simple')}${esc(p.clase === 'pieza' ? de(S.piezas, p.id).nombre : p.de)}</button>`).filter((t, i, a) => a.indexOf(t) === i).join('')}</div>` : ''}
   <div class="dosc"><label class="field"><span class="flab">Solo esta vez</span><input class="input num" inputmode="decimal" id="aj-${k}" data-in="ajuste" data-v="${k}" value="${num(x.valor)}"></label>
   <label class="field"><span class="flab">Siempre, en ${esc(c.especie.nombre)}</span><input class="input num" inputmode="decimal" id="ba-${k}" data-in="base" data-v="${k}" value="${num(x.base)}"></label></div>
   ${x.ajuste != null ? `<button class="btn sm" data-a="sinajuste" data-v="${k}">${ic('arrow-counter-clockwise')}Volver a ${num(x.cuenta)}</button>` : ''}</div>` : ''}</div>`;
}
const nombresCopias = (n, c) => c < 2 ? n : n + ' ' + Array.from({ length: Math.min(c, 4) }, (_, i) => i + 1).join(', ') + (c > 4 ? '… ' + c : '');
const difChip = d => `<span class="chip ${d.tono}">${d.nombre}</span>`;
const paso = (a, v, n, l) => `<div class="cant" role="group" aria-label="${l}"><button class="ib" data-a="${a}" data-v="${v}" data-w="-1" aria-label="Uno menos" ${n <= 1 ? 'disabled' : ''}>${ic('minus')}</button><b class="num">${n}</b><button class="ib" data-a="${a}" data-v="${v}" data-w="1" aria-label="Uno más" ${n >= 20 ? 'disabled' : ''}>${ic('plus')}</button></div>`;
function resultado() {
  const c = M.calcular(S, R()), G = S.grupo.items;
  if (!c && !G.length) return '';
  const enG = ui.res === 'grupo' && G.length || !c, tg = G.reduce((s, i) => s + i.cant, 0);
  const dif = enG ? M.dificultad(S, G) : M.dificultad(S, [{ receta: R(), cant: A().cant }]);
  const mini = `<button class="mini" data-a="hoja" aria-expanded="${ui.hoja}" aria-label="${ui.hoja ? 'Cerrar' : 'Ver'} el resultado"><span class="grow"><b>${ui.hoja ? 'Resultado' : esc(enG ? S.grupo.nombre || 'Grupo sin nombre' : c.nombre)}</b><small>${enG ? plural(tg, 'criatura') : `Vida ${num(c.n.vida.valor)}, ataque ${num(Math.max(c.n.dano.valor, c.n.dist.valor, c.n.mag.valor))}`}</small></span>${difChip(dif)}${ic(ui.hoja ? 'caret-down' : 'caret-up')}</button>`;
  const seg = G.length ? `<div class="seg full"><button data-a="res" data-v="criatura" aria-pressed="${!enG}" ${c ? '' : 'disabled'}>Criatura</button><button data-a="res" data-v="grupo" aria-pressed="${!!enG}">Grupo (${tg})</button></div>` : '';
  let b;
  if (enG) b = `<input class="input" id="gnom" data-in="gnom" placeholder="Nombre del grupo" aria-label="Nombre del grupo" value="${esc(S.grupo.nombre)}"><div class="gits">${G.map((it, i) => `<div class="git"><span class="grow">${esc(M.nombreDe(S, it.receta))}</span>${paso('gcant', i, it.cant, 'Cantidad')}<button class="ib" data-a="gquitar" data-v="${i}" aria-label="Quitar del grupo">${ic('x')}</button></div>`).join('')}</div>${lineaDif(dif)}${extras('g')}`;
  else {
    const vis = NUM.filter(x => ui.todos || c.n[x.k].valor || c.n[x.k].pasos.length), faltan = NUM.length - vis.length;
    b = `<div class="rn"><textarea class="nombre" rows="1" id="rnom" data-in="rnom" aria-label="Nombre (se puede cambiar)" title="Se puede escribir otro nombre" spellcheck="false">${esc(c.nombre)}</textarea>${R().nombre ? `<button class="ib sm" data-a="autonombre" aria-label="Volver al nombre automático" title="Volver al nombre automático">${ic('arrow-counter-clockwise')}</button>` : ''}</div>
   ${lineaDif(dif)}<div class="nums">${vis.map(x => filaNum(c, x.k)).join('')}${faltan ? `<button class="btn sm quiet" data-a="todos">Ver también los que están en 0</button>` : ''}</div>
   ${c.habs.length || c.reglas.length ? `<ul class="habs">${c.habs.map(h => `<li><b>${esc(h.nombre)}</b> ${esc(h.texto)}</li>`).join('')}${c.reglas.map(x => `<li><b>${esc(x.de)}</b> ${esc(x.texto)}</li>`).join('')}</ul>` : ''}${extras('r', c)}
   <div class="fcant"><span>Cantidad</span>${paso('cant', '', A().cant, 'Cantidad')}<button class="btn sm" data-a="agrupo">${ic('users-three')}Sumar al grupo</button></div>${A().cant > 1 ? `<p class="muted xs">Quedan como ${esc(nombresCopias(c.nombre, A().cant))}.</p>` : ''}`;
  }
  const id = enG ? S.grupo.id : A().combo;
  const acc = `<div class="acc"><button class="btn pri" data-a="dlg" data-v="partida" data-w="${enG ? 'g' : 'r'}">${ic('flag')}Poner en la partida</button><button class="btn" data-a="dlg" data-v="sim" data-w="${enG ? 'g' : 'r'}">${ic('sword')}Probar en el Simulador</button><button class="btn" data-a="${enG ? 'gguardar' : 'guardar'}">${ic('bookmark-simple')}${id ? 'Guardar cambios' : 'Guardar'}</button><button class="ib" data-a="menu" data-v="${enG ? 'gmas' : 'rmas'}" aria-haspopup="menu" aria-label="Más opciones">${ic('dots-three')}</button></div>`;
  return `<aside class="res panel ${ui.hoja ? 'hoja' : ''}" aria-label="Resultado">${mini}<div class="res-b" data-scroll="res">${seg}${b}</div>${acc}</aside>`;
}
const lineaDif = d => `<div class="ldif">${difChip(d)}<button class="lk2" data-a="menu" data-v="mesa" aria-haspopup="dialog">contra ${plural(S.mesa.n, 'personaje')}</button></div>`;
function extras(t, c) {
  const o = t === 'g' ? S.grupo : { pelea: c.pelea, botin: c.botin }, ab = ui.mas['x' + t];
  if (!ab) return `<button class="btn sm quiet" data-a="mas" data-v="x${t}">${ic('note-pencil')}${o.pelea || o.botin ? 'Cómo pelea y botín' : 'Sumar cómo pelea y botín'}</button>`;
  return `<div class="stack"><label class="field"><span class="flab">Cómo pelea</span><input class="input" id="x${t}p" data-in="x${t}" data-v="pelea" value="${esc(o.pelea)}"></label><label class="field"><span class="flab">Botín</span><input class="input" id="x${t}b" data-in="x${t}" data-v="botin" value="${esc(o.botin)}"></label></div>`;
}
function vArmar() {
  const e = de(S.especies, R().esp), ver = !e || ui.elegir;
  const rs = resultado();
  return `${buscador()}<div class="armar ${e ? 'con' : ''} ${rs ? 'cres' : ''}"><div class="izq panel" data-scroll="izq">${e ? `<button class="elegida" data-a="elegir" aria-expanded="${ui.elegir}"><b>${esc(e.nombre)}</b><span>${ui.elegir ? 'Cerrar' : 'Cambiar'}</span></button>` : ''}<div class="lc ${ver ? '' : 'plegada'}">${listaCriaturas()}<button class="btn sm quiet" data-a="crear" data-v="especie">${ic('plus')}Especie nueva</button></div></div>
  <div class="cen panel" data-scroll="cen">${e && (R().mods.length || R().equipo.length || R().habs.length || Object.keys(R().ajustes).length) ? `<button class="btn sm quiet lim" data-a="limpiarmods" title="Saca modificadores, equipo y habilidades agregadas. La criatura queda.">${ic('eraser')}Limpiar modificadores</button>` : ''}${armador()}</div>${rs}</div>`;
}

/* ---------- Mis combinaciones ---------- */
const piezasTxt = r => { const e = de(S.especies, r.esp); return [e ? e.nombre : 'Falta la especie', ...M.modsDe(S, r).map(m => m.nombre), ...M.equipoDe(S, r).map(([p, m]) => M.nombreEquipo(p, m)), ...r.habs.map(h => (de(S.habs, h) || {}).nombre).filter(Boolean), ...(Object.keys(r.ajustes).length ? ['números a mano'] : [])].join(' · '); };
function vGuardadas() {
  const fila = (k, id, t, s, d, roto) => `<div class="gu"><button class="gu-b" data-a="abrir" data-v="${k}" data-w="${id}"><b>${esc(t)}</b><small class="${roto ? 'roto' : ''}">${esc(s)}</small></button>${d ? difChip(d) : ''}<button class="btn sm" data-a="abrir" data-v="${k}" data-w="${id}">Usar</button><button class="ib" data-a="menu" data-v="gu" data-w="${k}|${id}" aria-haspopup="menu" aria-label="Más opciones de ${esc(t)}">${ic('dots-three')}</button></div>`;
  const filaG = g => fila('g', g.id, g.nombre, g.items.map(i => i.cant + ' × ' + M.nombreDe(S, i.receta)).join(' + '), M.dificultad(S, g.items));
  const filaC = c => { const x = M.calcular(S, c.receta); return fila('c', c.id, M.nombreDe(S, c.receta), piezasTxt(c.receta), x && M.dificultad(S, [{ receta: c.receta, cant: 1 }]), !x); };
  const L = S.guLista, env = h => L ? h : `<div class="gal">${h}</div>`;
  return `<div class="hojas panel ${L ? '' : 'ancha'}" data-scroll="gu"><button class="ib verl" data-a="gulista" aria-label="${L ? 'Ver en tarjetas' : 'Ver en lista'}" title="${L ? 'Ver en tarjetas' : 'Ver en lista'}">${ic(L ? 'squares-four' : 'list-bullets')}</button><section><h2 class="t-h3">Grupos</h2>${S.conjuntos.length ? env(S.conjuntos.map(g => L ? filaG(g) : tarjetaGu('g', g)).join('')) : '<p class="muted">Todavía no guardaste ninguno. Mientras armás una criatura, tocá «Sumar al grupo».</p>'}</section>
  <section><h2 class="t-h3">Combinaciones</h2>${S.combos.length ? env(S.combos.map(c => L ? filaC(c) : tarjetaGu('c', c)).join('')) : '<p class="muted">Todavía no guardaste ninguna.</p>'}</section>
  ${S.partida.length ? `<section><h2 class="t-h3">En la partida <small class="muted">simulado</small></h2><p class="muted xs">Tienen su vida propia. Si después cambiás una pieza, estas no cambian.</p>${S.partida.map((p, i) => `<div class="gu"><span class="grow"><b>${esc(p.nombre)}</b><small>Vida ${p.vida} de ${p.vida} · ${p.bando}</small></span><button class="btn sm" data-a="archivar" data-v="${i}">Archivar</button></div>`).join('')}</section>` : ''}</div>`;
}

/* ---------- Piezas: todo editable, números a un clic ---------- */
const celda = (ruta, v, l, pre = '') => `<button class="celda num" data-a="celda" data-v="${ruta}" aria-label="${esc(l)}: ${num(v)}. Cambiar">${pre}${num(v)}</button>`;
const cambiosCeldas = (k, x) => x.cambios.map(([c, op, v], i) => `<span class="cc">${minus(nk(c).n)}${celda(`${k}|${x.id}|c|${i}`, v, `${nk(c).n} de ${x.nombre}`, op === '*' ? '×' : op === '=' ? '= ' : v > 0 ? '+' : '')}</span>`).join('');
function vPiezas(c) {
  const t = [['especie', 'Especies'], ['mod', 'Modificadores'], ['pieza', 'Equipo'], ['material', 'Materiales'], ['hab', 'Habilidades'], ['tipo', 'Tipos y grupos']];
  const act = c === 'grupo' ? 'tipo' : c, acc = (k, x) => `<span class="fa">${x.oculto ? '<span class="chip">Oculta</span>' : ''}<button class="ib" data-a="menu" data-v="pz" data-w="${k}|${x.id}" aria-haspopup="menu" aria-label="Más opciones de ${esc(x.nombre)}">${ic('dots-three')}</button></span>`;
  const nom = (k, x) => `<button class="nomb" data-a="editar" data-v="${k}" data-w="${x.id}">${esc(x.nombre)}</button>`;
  const fila = (k, x, m) => `<div class="pc ${x.oculto ? 'oc' : ''}"><div class="pc-h">${ic(iconoDe(k, x))}${nom(k, x)}${acc(k, x)}</div><div class="pm">${m}</div></div>`;
  const gr = h => `<div class="pgal">${h}</div>`;
  let h = '';
  if (act === 'especie') h = `<div class="tw"><table class="tt"><thead><tr><th>Especie</th>${NUM.map(n => `<th class="nn" title="${n.n}">${n.corto}</th>`).join('')}<th></th></tr></thead>${[...S.tipos, { id: null, nombre: 'Sin tipo' }].map(tp => { const l = S.especies.filter(e => tp.id ? e.tipo === tp.id : !de(S.tipos, e.tipo)); return l.length ? `<tbody><tr class="sep"><th colspan="10">${esc(tp.nombre)}</th></tr>${l.map(e => `<tr class="${e.oculto ? 'oc' : ''}"><td>${nom('especie', e)}<small class="solo-cel muted">Vida ${e.n.vida}, daño ${e.n.dano}, velocidad ${e.n.vel}</small></td>${NUM.map(n => `<td class="nn">${celda(`especie|${e.id}|n|${n.k}`, e.n[n.k] || 0, `${n.n} de ${e.nombre}`)}</td>`).join('')}<td>${acc('especie', e)}</td></tr>`).join('')}</tbody>` : ''; }).join('')}</table></div>`;
  if (act === 'mod') h = [...S.grupos, { id: null, nombre: 'Sin grupo' }].map(g => { const l = S.mods.filter(m => g.id ? m.grupo === g.id : !de(S.grupos, m.grupo)); return l.length ? `<h3 class="gl">${esc(g.nombre)}</h3>${gr(l.map(m => fila('mod', m, cambiosCeldas('mod', m) + (m.hab && de(S.habs, m.hab) ? `<span class="cc">suma ${esc(de(S.habs, m.hab).nombre)}</span>` : ''))).join(''))}` : ''; }).join('');
  if (act === 'pieza') h = gr(S.piezas.map(p => fila('pieza', p, cambiosCeldas('pieza', p))).join('')) + '<p class="muted xs nota">El material multiplica lo bueno de la pieza. Lo malo, como el peso de la armadura, queda igual.</p>';
  if (act === 'material') h = gr(S.materiales.map(m => fila('material', m, `<span class="cc">lo bueno de la pieza${celda(`material|${m.id}|factor`, m.factor, 'Multiplicador de ' + m.nombre, '×')}</span>` + cambiosCeldas('material', m))).join(''));
  if (act === 'hab') h = gr(S.habs.map(x => fila('hab', x, `<span class="cc tx">${esc(x.texto)}</span>`)).join(''));
  if (act === 'tipo') h = `<h3 class="gl">Tipos de criatura</h3>${gr(S.tipos.map(x => fila('tipo', x, `<span class="cc">${plural(S.especies.filter(e => e.tipo === x.id).length, 'especie')}</span>`)).join(''))}<h3 class="gl">Grupos de modificadores</h3>${gr(S.grupos.map(x => fila('grupo', x, `<span class="cc">${x.uno ? 'se elige uno' : 'los que quieras'}</span>`)).join(''))}`;
  return `<div class="hojas panel" data-scroll="pz${act}"><div class="pzc"><div class="tabs" role="group" aria-label="Clase de pieza">${t.map(([k, l]) => `<a href="#/piezas/${k}" ${act === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</div><button class="btn sm" data-a="crear" data-v="${act}">${ic('plus')}${{ especie: 'Especie', mod: 'Modificador', pieza: 'Pieza', material: 'Material', hab: 'Habilidad', tipo: 'Tipo o grupo' }[act]}</button></div><p class="muted xs ayuda">${act === 'hab' || act === 'tipo' ? 'Tocá el nombre para editar.' : 'Tocá un número para cambiarlo, o el nombre para editar todo.'}</p>${h}</div>`;
}

/* ---------- Menús ---------- */
const op = (a, v, w, i, l, c = '') => `<button class="opt ${c}" role="menuitem" data-a="${a}" data-v="${esc(v)}" data-w="${esc(w)}">${ic(i)}<span class="grow">${l}</span></button>`;
function menuHTML() {
  const m = ui.menu; if (!m) return ''; let h = '', rol = 'menu';
  if (m.k === 'crear') h = op('crear', 'especie', '', 'paw-print', 'Especie') + op('crear', 'mod', '', 'sliders-horizontal', 'Modificador') + op('crear', 'pieza', '', 'shield', 'Equipo o material') + op('crear', 'hab', '', 'sparkle', 'Habilidad') + op('crear', 'tipo', '', 'folder-simple', 'Tipo o grupo');
  if (m.k === 'rmas') h = op('convertir', 'r', '', 'paw-print', 'Convertir en especie') + (A().combo ? op('guardarnueva', '', '', 'copy', 'Guardar como otra') : '') + op('limpiar', '', '', 'eraser', 'Empezar de nuevo');
  if (m.k === 'gmas') h = (S.grupo.id ? op('gnuevo', '', '', 'copy', 'Guardar como otro') : '') + op('gvaciar', '', '', 'eraser', 'Vaciar el grupo');
  if (m.k === 'gu') { const [k, id] = m.w.split('|'), v = k + '|' + id; h = op('dlg', 'partida', v, 'flag', 'Poner en la partida') + op('dlg', 'sim', v, 'sword', 'Probar en el Simulador') + (k === 'c' ? op('sumarcombo', id, '', 'users-three', 'Sumar al grupo') + op('convertir', id, '', 'paw-print', 'Convertir en especie') : '') + op('dupgu', k, id, 'copy', 'Duplicar') + op('borrargu', k, id, 'trash', 'Borrar', 'danger'); }
  if (m.k === 'pz') { const [k, id] = m.w.split('|'), x = de(S[LISTA[k]], id); h = op('editar', k, id, 'pencil-simple', 'Editar') + op('duplicar', k, id, 'copy', 'Duplicar') + (k === 'tipo' || k === 'grupo' ? '' : op('ocultar', k, id, x.oculto ? 'eye' : 'eye-slash', x.oculto ? 'Mostrar en el armador' : 'Ocultar del armador')) + op('dlg', 'borrar', k + '|' + id, 'trash', 'Borrar', 'danger'); }
  if (m.k === 'dado') { rol = 'dialog'; h = `<div class="pad stack"><label class="field"><span class="flab">Tipo</span><select class="select" id="d-tipo"><option value="">Cualquiera</option>${S.tipos.map(t => `<option value="${t.id}" ${ui.dTipo === t.id ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</select></label><label class="field"><span class="flab">Dificultad</span><select class="select" id="d-dif"><option value="">Cualquiera</option>${[['facil', 'Fácil'], ['pareja', 'Pareja'], ['dificil', 'Difícil'], ['mortal', 'Mortal']].map(([k, l]) => `<option value="${k}" ${ui.dDif === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button class="btn pri" data-a="azar">Armar una</button></div>`; }
  if (m.k === 'mesa') { rol = 'dialog'; h = `<div class="pad stack"><p class="muted xs">La dificultad es una guía rápida: compara con estos números.</p>${[['n', 'Personajes'], ['vida', 'Vida de cada uno'], ['dano', 'Daño de cada uno']].map(([k, l]) => `<label class="field"><span class="flab">${l}</span><input class="input num" id="mesa-${k}" inputmode="numeric" data-in="mesa" data-v="${k}" value="${S.mesa[k]}"></label>`).join('')}</div>`; }
  return `<div class="menu flota" id="menu" role="${rol}" ${rol === 'dialog' ? 'aria-label="Opciones"' : ''} style="visibility:hidden">${h}</div>`;
}
function ubicarMenu() {
  const m = $('#menu'); if (!m) return; const a = $('#app').getBoundingClientRect(), r = ui.menu.r, w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(a.width - w - 8, r.right - a.left - w)) + 'px';
  const ab = r.bottom - a.top + 6; m.style.top = Math.max(8, ab + h > a.height - 8 ? r.top - a.top - h - 6 : ab) + 'px'; m.style.visibility = '';
}

/* ---------- Diálogos ---------- */
function itemsDe(w) { if (w === 'r') return { items: [{ receta: R(), cant: A().cant }], t: M.nombreDe(S, R()) }; if (w === 'g') return { items: S.grupo.items, t: S.grupo.nombre || 'Grupo sin nombre' };
  const [k, id] = w.split('|'); if (k === 'c') { const c = de(S.combos, id); return { items: [{ receta: c.receta, cant: 1 }], t: M.nombreDe(S, c.receta) }; } const g = de(S.conjuntos, id); return { items: g.items, t: g.nombre }; }
function copiasDe(items) { // copias numeradas, también si dos renglones se llaman igual
  const tot = {}, van = {}, out = []; items.forEach(i => { const n = M.nombreDe(S, i.receta); tot[n] = (tot[n] || 0) + i.cant; });
  items.forEach(i => { const c = M.calcular(S, i.receta); if (!c) return; for (let j = 0; j < i.cant; j++) { van[c.nombre] = (van[c.nombre] || 0) + 1; out.push({ nombre: c.nombre + (tot[c.nombre] > 1 ? ' ' + van[c.nombre] : ''), vida: c.n.vida.valor }); } }); return out; }
function dlgHTML() {
  const d = ui.dlg; if (!d) return ''; let t = '', b = '', p = '';
  const x = d.w && d.k !== 'borrar' ? itemsDe(d.w) : null, lista = x && copiasDe(x.items);
  const cs = x && `<ul class="copias">${lista.map(c => `<li><b>${esc(c.nombre)}</b><span class="num">Vida ${c.vida}</span></li>`).join('')}</ul>`;
  if (d.k === 'partida') { t = 'Poner en la partida'; b = `<div class="field"><span class="flab">¿De qué lado están?</span><div class="seg full">${['enemigo', 'neutral', 'aliado'].map(v => `<button data-a="bando" data-v="${v}" aria-pressed="${(d.bando || 'enemigo') === v}">${M.mayus(v)}</button>`).join('')}</div></div>${cs}<p class="muted xs">Cada una entra con su vida propia. Los jugadores no la ven hasta que vos la reveles.</p>`; p = `<button class="btn pri" data-a="poner" data-foco>Poner ${lista.length}</button>`; }
  if (d.k === 'sim') { t = 'Probar en el Simulador'; b = `<div class="field"><span class="flab">Si ya hay una pelea armada</span><div class="seg full">${[['sumar', 'Sumarlas'], ['reemplazar', 'Reemplazar']].map(([v, l]) => `<button data-a="modo" data-v="${v}" aria-pressed="${(d.modo || 'sumar') === v}">${l}</button>`).join('')}</div></div>${cs}<p class="muted xs">Se abriría el Simulador con ${lista.length === 1 ? 'esta criatura' : 'estas criaturas'} en el bando enemigo y tu grupo enfrente. No se guarda nada. En este mockup la pelea no se corre.</p>`; p = `<button class="btn pri" data-a="simular" data-foco>Abrir el Simulador</button>`; }
  if (d.k === 'reset') { t = '¿Volver al ejemplo inicial?'; b = '<p>Se borra todo lo que creaste y cambiaste en este mockup. No se puede deshacer.</p>'; p = '<button class="btn danger" data-a="reset">Borrar y volver</button>'; }
  if (d.k === 'borrar') { const [k, id] = d.w.split('|'), o = de(S[LISTA[k]], id), u = M.usos(S, k, id); t = `¿Borrar «${esc(o.nombre)}»?`;
    const que = k === 'especie' ? 'Quedan guardadas, pero vas a tener que elegirles otra especie.' : k === 'tipo' ? 'Pasan a «Sin tipo».' : k === 'grupo' ? 'Pasan a «Sin grupo».' : 'Siguen existiendo, sin esta pieza.';
    b = u.length ? `<p>Está en ${plural(u.length, 'lugar', 'lugares')}:</p><ul class="copias">${u.slice(0, 8).map(([c, n]) => `<li><b>${esc(n)}</b><span class="muted">${c}</span></li>`).join('')}${u.length > 8 ? `<li class="muted">y ${u.length - 8} más</li>` : ''}</ul><p class="muted">${que}</p>` : '<p>No se usa en ningún lado.</p>'; b += '<p class="muted xs">Las criaturas que ya están en una partida no cambian.</p>'; p = `<button class="btn danger" data-a="borrar" data-v="${k}" data-w="${id}">Borrar</button>`; }
  return `<div class="velo" data-a="cerrar"></div><div class="modal panel solid" role="dialog" aria-modal="true" aria-labelledby="dt"><div class="panel-h"><h3 id="dt">${t}</h3><span class="end"><button class="ib" data-a="cerrar" aria-label="Cerrar">${ic('x')}</button></span></div><div class="mb stack">${b}</div><div class="mp"><button class="btn" data-a="cerrar">Cancelar</button>${p}</div></div>`;
}

/* ---------- Pintar todo, conservando foco y desplazamiento ---------- */
const llave = el => el && el !== document.body ? el.id ? '#' + CSS.escape(el.id) : el.dataset && el.dataset.a ? `[data-a="${el.dataset.a}"][data-v="${CSS.escape(el.dataset.v || '')}"]` + (el.dataset.w != null ? `[data-w="${CSS.escape(el.dataset.w)}"]` : '') : null : null;
/* no redibujar entre que se aprieta y se suelta el botón: se perdería el clic */
let apretado = false; const espera = [];
document.addEventListener('pointerdown', () => { apretado = true; }, true);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { apretado = false; setTimeout(() => espera.splice(0).forEach(f => f()), 0); }, true));
const luego = f => setTimeout(() => apretado ? espera.push(f) : f(), 0);
let modalAntes = false, volver = null, vAntes = '', posGal = 0;
var pintar = function () {
  const v = vista(), ac = document.activeElement, f = llave(ac), s0 = ac && ac.selectionStart, s1 = ac && ac.selectionEnd, sc = {};
  $$('[data-scroll]').forEach(e => sc[e.dataset.scroll] = e.scrollTop);
  const fx = ($('[data-scrollx]') || {}).scrollLeft || ui.fx || 0; ui.fx = fx; if (sc.gal != null) posGal = sc.gal; else sc.gal = posGal;
  $('#bar').innerHTML = barra();
  $('#main').innerHTML = cabecera(v) + (v.v === 'gal' ? vGaleria() : v.v === 'armar' ? vArmar() : v.v === 'guardadas' ? vGuardadas() : vPiezas(v.c));
  $('#nav').innerHTML = navCel();
  $('#pops').innerHTML = menuHTML() + (ui.ed ? editorHTML() : '') + dlgHTML();
  $$('[data-scroll]').forEach(e => { if (sc[e.dataset.scroll]) e.scrollTop = sc[e.dataset.scroll]; });
  const fl = $('[data-scrollx]'); if (fl) fl.scrollLeft = fx;
  const modal = !!(ui.ed || ui.dlg); $('#fondo').inert = modal;
  if (ui.dlg && ui.ed) { const e = $('.editor'); if (e) e.inert = true; }
  ubicarMenu(); pintarOpc();
  const cont = ui.dlg ? $('.modal:not(.editor)') : ui.ed ? $('.editor') : ui.menu ? $('#menu') : null;
  let el = null; try { el = f && $$(f).find(x => x.offsetParent !== null && (!cont || cont.contains(x))); } catch (e) { }
  if (modal && !modalAntes) { volver = volver || f; el = null; }
  if (!modal && modalAntes && volver) { el = el || $(volver); el = el || $('.crear'); volver = null; }
  if (!el && cont) el = $('[data-foco]', cont) || $('input,select,button:not([data-a=cerrar]):not([data-a=edcerrar])', cont) || $('button', cont);
  if (el && el !== document.activeElement) { el.focus({ preventScroll: !cont }); if (s0 != null && el.setSelectionRange && llave(el) === f) try { el.setSelectionRange(s0, s1); } catch (e) { } }
  modalAntes = modal;
  const vv = v.v + (v.c || ''); if (vv !== vAntes) { vAntes = vv; const a = $('.pzc .tabs [aria-current]'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
};
window.addEventListener('hashchange', () => { const antes = vAntes, v = vista().v; ui.menu = null; ui.busq = false; ui.hoja = false; ui.q = v === 'gal' ? ui.gal.q : ''; pintar();
  if (v === 'gal' && antes === 'armar') { const t = $(`.tj [data-a=esp][data-v="${CSS.escape(R().esp || '')}"]`); if (t) t.focus({ preventScroll: true }); } });

/* ---------- Acciones ---------- */
const leerNum = t => { const n = parseFloat(String(t).replace('−', '-').replace(',', '.')); return isFinite(n) ? n : null; };
const recordar = r => { const c = copia(r), t = JSON.stringify(c); S.ultimas = [c, ...S.ultimas.filter(u => JSON.stringify(u) !== t)].slice(0, 5); };
const alternar = (l, x) => { const i = l.indexOf(x); i < 0 ? l.push(x) : l.splice(i, 1); };
const cambio = () => { guardar(); pintar(); };
const ACC = {
  fuera: v => avisar(`${v}: en este mockup solo funciona el Bestiario.`),
  menu: (v, w, el) => { ui.menu = ui.menu && ui.menu.k === v && ui.menu.w === w ? null : { k: v, w, r: el.getBoundingClientRect(), f: llave(el) }; pintar(); },
  plegar: v => { ui.cerrados[v] = !ui.cerrados[v]; pintar(); },
  elegir: () => { ui.elegir = !ui.elegir; pintar(); },
  esp: v => { const antes = R().esp; ponerPieza('especie', v); if (esCel() && antes !== v) { const c = $('.armar'); if (c) c.scrollTop = 0; } },
  ultima: v => { A().receta = copia(S.ultimas[v]); A().combo = null; A().cant = 1; armado(); },
  mod: v => { if (R().mods.includes(v)) R().mods = R().mods.filter(x => x !== v); else M.ponerMod(S, R(), v); cambio(); },
  eq: v => { const [p, m] = v.split('|'), r = R(); if (r.equipo.some(x => x[0] === p && x[1] === m)) r.equipo = r.equipo.filter(x => x[0] !== p); else M.ponerEquipo(r, p, m); cambio(); },
  hab: v => { alternar(R().habs, v); cambio(); },
  mas: v => { ui.mas[v] = !ui.mas[v]; pintar(); },
  num: v => { ui.abierto = ui.abierto === v ? null : v; pintar(); },
  sinajuste: v => { delete R().ajustes[v]; cambio(); },
  todos: () => { ui.todos = true; pintar(); },
  hoja: () => { ui.hoja = !ui.hoja; pintar(); },
  res: v => { ui.res = v; pintar(); },
  autonombre: () => { R().nombre = ''; cambio(); },
  cant: (v, w) => { A().cant = Math.max(1, Math.min(20, A().cant + +w)); cambio(); },
  limpiar: () => { ui.menu = null; conDeshacer('Armador vacío.', () => { S.armando = { receta: M.recetaVacia(), cant: 1, combo: null }; ui.abierto = null; ui.hoja = false; ui.elegir = false; }); },
  limpiarmods: () => conDeshacer('Quedó la criatura sola.', () => { Object.assign(R(), { mods: [], equipo: [], habs: [], ajustes: {}, nombre: '' }); ui.abierto = null; }),
  opc: v => { const o = opciones()[v]; if (o && o.f) { ui.q = ''; ui.gal.q = ''; ui.busq = false; o.f(); } },
  azar: () => { ui.dTipo = $('#d-tipo').value; ui.dDif = $('#d-dif').value; const E = S.especies.filter(e => !e.oculto && (!ui.dTipo || e.tipo === ui.dTipo)), al = l => l[Math.floor(Math.random() * l.length)];
    let r = null; for (let i = 0; i < 600 && E.length; i++) { const x = M.recetaVacia(); x.esp = al(E).id; const ms = S.mods.filter(m => !m.oculto); if (ms.length) { M.ponerMod(S, x, al(ms).id); if (Math.random() < .4) M.ponerMod(S, x, al(ms).id); } if (Math.random() < .5 && S.piezas.length && S.materiales.length) M.ponerEquipo(x, al(S.piezas).id, al(S.materiales).id); if (!ui.dDif || M.dificultad(S, [{ receta: x, cant: 1 }]).id === ui.dDif) { r = x; break; } }
    ui.menu = null; if (!r) { pintar(); return avisar('Con ese tipo no sale nada de esa dificultad. Probá con otra.'); } S.armando = { receta: r, cant: 1, combo: null }; armado(); },
  /* guardar */
  guardar: () => { const t = JSON.stringify(R()), n = M.nombreDe(S, R()); if (A().combo && de(S.combos, A().combo)) { de(S.combos, A().combo).receta = copia(R()); avisar('Cambios guardados.'); } else if (S.combos.some(c => JSON.stringify(c.receta) === t)) return avisar('Ya la tenías guardada.'); else { const id = 'c' + Date.now(); S.combos.unshift({ id, receta: copia(R()) }); A().combo = id; avisar(`«${n}» quedó en Mis combinaciones.`); } recordar(R()); cambio(); },
  guardarnueva: () => { ui.menu = null; A().combo = null; ACC.guardar(); pintar(); },
  agrupo: () => { const t = JSON.stringify(R()), y = S.grupo.items.find(i => JSON.stringify(i.receta) === t); if (y) y.cant = Math.min(20, y.cant + A().cant); else S.grupo.items.push({ receta: copia(R()), cant: A().cant }); A().cant = 1; recordar(R()); avisar('Sumada al grupo. Podés seguir armando y sumar otra.'); cambio(); },
  sumarcombo: v => { ui.menu = null; S.grupo.items.push({ receta: copia(de(S.combos, v).receta), cant: 1 }); ui.res = 'grupo'; guardar(); location.hash = '#/armar'; pintar(); },
  gcant: (v, w) => { const i = S.grupo.items[v]; i.cant = Math.max(1, Math.min(20, i.cant + +w)); cambio(); },
  gquitar: v => { S.grupo.items.splice(v, 1); if (!S.grupo.items.length) ui.res = 'criatura'; cambio(); },
  gvaciar: () => { ui.menu = null; conDeshacer('Grupo vacío.', () => { S.grupo = { nombre: '', items: [], pelea: '', botin: '', id: null }; ui.res = 'criatura'; }); },
  gguardar: () => { const g = S.grupo; if (!g.nombre.trim()) g.nombre = g.items.map(i => i.cant + ' × ' + M.nombreDe(S, i.receta)).join(' + ').slice(0, 60); const x = g.id && de(S.conjuntos, g.id); if (x) Object.assign(x, copia(g)); else { g.id = 'g' + Date.now(); S.conjuntos.unshift(copia(g)); } avisar(`«${g.nombre}» quedó en Mis combinaciones.`); cambio(); },
  gnuevo: () => { ui.menu = null; S.grupo.id = null; S.grupo.nombre += ' (copia)'; ACC.gguardar(); },
  abrir: (k, id) => { if (k === 'c') { S.armando = { receta: copia(de(S.combos, id).receta), cant: 1, combo: id }; ui.res = 'criatura'; } else { S.grupo = { pelea: '', botin: '', ...copia(de(S.conjuntos, id)) }; ui.res = 'grupo'; } ui.abierto = null; guardar(); location.hash = '#/armar'; if (esCel()) setTimeout(() => { ui.hoja = k === 'g'; pintar(); }, 0); },
  dupgu: (k, id) => { ui.menu = null; const l = k === 'c' ? S.combos : S.conjuntos, i = l.findIndex(x => x.id === id), n = copia(l[i]); n.id = k + Date.now(); if (k === 'c') n.receta.nombre = M.nombreDe(S, n.receta) + ' (copia)'; else n.nombre += ' (copia)'; l.splice(i + 1, 0, n); cambio(); },
  borrargu: (k, id) => { ui.menu = null; conDeshacer('Borrada.', () => { const l = k === 'c' ? 'combos' : 'conjuntos'; S[l] = S[l].filter(x => x.id !== id); if (A().combo === id) A().combo = null; if (S.grupo.id === id) S.grupo.id = null; }); },
  archivar: v => conDeshacer('Archivada.', () => S.partida.splice(v, 1)),
  /* diálogos */
  dlg: (v, w) => { if (ui.menu) volver = ui.menu.f; ui.menu = null; ui.dlg = { k: v, w }; pintar(); },
  cerrar: () => { ui.dlg = null; pintar(); },
  bando: v => { ui.dlg.bando = v; pintar(); }, modo: v => { ui.dlg.modo = v; pintar(); },
  poner: () => { const d = ui.dlg, x = itemsDe(d.w), l = copiasDe(x.items); S.partida.push(...l.map(c => ({ ...c, bando: d.bando || 'enemigo' }))); x.items.forEach(i => recordar(i.receta)); ui.dlg = null; ui.hoja = false; cambio(); avisar(`${plural(l.length, 'criatura')} en la partida (simulado).`, ['Ver', () => { location.hash = '#/guardadas'; }]); },
  simular: () => { const d = ui.dlg; itemsDe(d.w).items.forEach(i => recordar(i.receta)); ui.dlg = null; cambio(); avisar(`Acá se abriría el Simulador${d.modo === 'reemplazar' ? ', en lugar de la pelea que hubiera' : ''}.`); },
  reset: () => { S = deFabrica(); try { localStorage.removeItem(LLAVE); } catch (e) { } Object.assign(ui, { q: '', abierto: null, mas: {}, dlg: null, ed: null, menu: null, res: 'criatura', hoja: false, cerrados: {}, todos: false, gal: { tipo: '', dif: '', fav: false, de: '', orden: 'nombre', q: '' } }); posGal = 0; location.hash = '#/'; pintar(); avisar('Volviste al ejemplo inicial.'); },
  /* piezas */
  celda: (v, w, el) => editarCelda(el, v),
  ocultar: (k, id) => { ui.menu = null; const x = de(S[LISTA[k]], id); x.oculto = !x.oculto; cambio(); },
  duplicar: (k, id) => { ui.menu = null; const l = S[LISTA[k]], i = l.findIndex(x => x.id === id), n = copia(l[i]); let nom = n.nombre + ' (copia)', j = 2; while (l.some(x => x.nombre === nom)) nom = n.nombre + ` (copia ${j++})`; n.nombre = nom; if (n.f) n.f += ' (copia)'; delete n.alias; n.mia = true; n.icono = iconoDe(k, l[i]); n.id = nuevoId(l, nom); l.splice(i + 1, 0, n); guardar(); abrirEditor(k, n.id); },
  borrar: (k, id) => { const n = de(S[LISTA[k]], id).nombre; ui.dlg = null; ui.ed = null; conDeshacer(`«${n}» borrada.`, () => borrarPieza(k, id)); },
};
function borrarPieza(k, id) {
  S[LISTA[k]] = S[LISTA[k]].filter(x => x.id !== id);
  const lim = r => { if (k === 'especie' && r.esp === id) { r.esp = null; r.ajustes = {}; } r.mods = r.mods.filter(x => !(k === 'mod' && x === id)); r.habs = r.habs.filter(x => !(k === 'hab' && x === id)); r.equipo = r.equipo.filter(e => !(k === 'pieza' && e[0] === id || k === 'material' && e[1] === id)); };
  [R(), ...S.combos.map(c => c.receta), ...S.ultimas, ...S.grupo.items.map(i => i.receta), ...S.conjuntos.flatMap(g => g.items.map(i => i.receta))].forEach(lim);
  S.frecuentes = S.frecuentes.filter(([p, m]) => !(k === 'pieza' && p === id || k === 'material' && m === id));
  if (k === 'hab') { S.especies.forEach(e => e.habs = e.habs.filter(h => h !== id)); S.mods.forEach(m => { if (m.hab === id) m.hab = null; }); }
  S.ultimas = S.ultimas.filter(r => r.esp);
}
/* un número de la lista: clic, escribir, Enter. Tab pasa al siguiente */
function editarCelda(el, ruta) {
  const [k, id, c, i] = ruta.split('|'), x = de(S[LISTA[k]], id), ver = () => c === 'n' ? x.n[i] || 0 : c === 'c' ? x.cambios[i][2] : x.factor;
  const inp = document.createElement('input'); inp.className = 'celda-in num'; inp.inputMode = 'decimal'; inp.value = num(ver()); inp.setAttribute('aria-label', el.getAttribute('aria-label')); el.replaceWith(inp); inp.focus(); inp.select();
  let listo = false; const cerrar = (ok, sig) => { if (listo) return; listo = true; const v = leerNum(inp.value); if (ok && v != null) { if (c === 'n') x.n[i] = Math.max(i === 'vida' ? 1 : 0, Math.round(v)); else if (c === 'c') x.cambios[i][2] = v; else x.factor = Math.max(0, v); guardar(); } else if (ok) avisar('Eso no es un número: quedó como estaba.');
    const cel = $$('.celda,.celda-in'), n = cel.indexOf(inp); const dest = sig ? n + sig : n; const foco = document.activeElement === inp || sig; pintar(); if (foco) { const o = $$('.celda')[dest]; if (o) sig ? o.click() : o.focus(); } };
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); cerrar(true); } else if (e.key === 'Escape') { e.stopPropagation(); cerrar(false); } else if (e.key === 'Tab') { e.preventDefault(); cerrar(true, e.shiftKey ? -1 : 1); } };
  /* al salir con un clic, primero deja que ese clic haga lo suyo */
  inp.onblur = () => luego(() => cerrar(true));
}

/* ---------- Eventos ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (ui.menu && !e.target.closest('#menu') && !(b && b.dataset.a === 'menu')) { ui.menu = null; if (!b) return pintar(); }
  if (ui.busq && !e.target.closest('.busca')) { ui.busq = false; pintarOpc(); }
  if (b && !b.disabled && ACC[b.dataset.a]) ACC[b.dataset.a](b.dataset.v, b.dataset.w, b);
});
/* se guarda al salir del campo o con Enter, para no redibujar mientras se escribe */
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset.in, v = el.dataset.v; if (!k) return; const n = leerNum(el.value);
  if (k === 'ajuste') { if (n == null) avisar('Eso no es un número.'); else { const c = M.calcular(S, R()).n[v], x = Math.max(v === 'vida' ? 1 : 0, Math.round(n)); if (x === c.cuenta) delete R().ajustes[v]; else R().ajustes[v] = x; } }
  else if (k === 'base') { if (n == null) avisar('Eso no es un número.'); else { const s = de(S.especies, R().esp); s.n[v] = Math.max(v === 'vida' ? 1 : 0, Math.round(n)); avisar(`${nk(v).n} de ${s.nombre} ahora es ${num(s.n[v])}, en todos lados.`); } }
  else if (k === 'rnom') { const t = el.value.trim(); R().nombre = t && t !== M.nombreAuto(S, R()) ? t : ''; }
  else if (k === 'gnom') S.grupo.nombre = el.value.trim();
  else if (k === 'xr') R()[v] = el.value.trim(); else if (k === 'xg') S.grupo[v] = el.value.trim();
  else if (k === 'gal') { ui.gal[v] = el.value; const p = $('[data-scroll=gal]'); if (p) p.scrollTop = 0; }
  else if (k === 'mesa') S.mesa[v] = Math.max(1, Math.round(n || 1));
  else return;
  guardar(); luego(() => pintar());
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; ui.busq = true; ui.sel = 0; if (vista().v === 'gal') { ui.gal.q = ui.q; $('[data-scroll=gal]').scrollTop = 0; $('#grilla').innerHTML = grilla(); } pintarOpc(); } });
document.addEventListener('focusin', e => { if (e.target.id === 'q' && ui.q) { ui.busq = true; pintarOpc(); } });
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.id === 'q') {
    const o = opciones();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ui.busq = true; ui.sel = o.length ? (ui.sel + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length : 0; return pintarOpc(); }
    if (e.key === 'Enter') { e.preventDefault(); if (!o.length && vista().v === 'gal' && ui.q.trim()) { const l = filtradas(); return l.length ? ACC.esp(l[0].id) : undefined; } return ACC.opc(ui.sel); }
    if (e.key === 'Escape') { ui.busq = false; return pintarOpc(); }
    if (e.key === 'Tab') { ui.busq = false; pintarOpc(); }
    return;
  }
  if (e.key === 'Escape') { if (ui.dlg) return ACC.cerrar(); if (ui.menu) { const f = ui.menu.f; ui.menu = null; pintar(); const b = f && $(f); if (b) b.focus(); return; } if (ui.ed) return ACC.edcerrar(); if (ui.abierto) { ui.abierto = null; return pintar(); } if (ui.hoja) return ACC.hoja(); }
  if (ui.menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && t.tagName !== 'SELECT') { const l = $$('#menu .opt'); if (l.length) { e.preventDefault(); l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); } }
  if (e.key === 'Enter' && t.dataset.in) { e.preventDefault(); t.blur(); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !ui.ed && !ui.dlg && $('#q')) { e.preventDefault(); $('#q').focus(); }
  if (e.key === 'Tab' && (ui.ed || ui.dlg)) { const c = ui.dlg ? $('.modal:not(.editor)') : $('.editor'), l = $$('button,input,select,textarea', c).filter(x => !x.disabled && x.offsetParent !== null); if (!l.length) return; const a = l[0], z = l[l.length - 1]; if (e.shiftKey && t === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && t === z) { e.preventDefault(); a.focus(); } else if (!c.contains(t)) { e.preventDefault(); a.focus(); } }
});
window.addEventListener('resize', () => { if (ui.menu) { ui.menu = null; pintar(); } });
