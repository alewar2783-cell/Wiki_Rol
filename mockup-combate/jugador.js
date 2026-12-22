/* PANTALLA DEL JUGADOR. Dibuja SOLO lo que devuelve C.paraJugador(): si algo no sale de ahí, no se puede ver. */
'use strict';
const icoJ = c => `<span class="ico" style="--tono:var(--tono-${c.tono})">${c.pj ? esc(c.nombre[0]) : ic(c.icono)}</span>`;
const barraJ = (cl, v, m) => `<span class="bar ${cl} ${cl === 'hp' && v / m <= .25 ? 'bajo' : ''}"><i style="width:${Math.round(v / m * 100)}%"></i></span>`;
function jPedido(p) {
  if (!p) return '';
  if (p.empate) return `<section class="ped" role="alert"><h2>No te alcanza para esquivar. ¿Qué hacés?</h2><div class="jdefs"><button class="jd" data-a="j-empate" data-v="rapido"><b>Golpe rápido</b><small>Recibís el golpe y le pegás a la vez.</small></button><button class="jd" data-a="j-empate" data-v="debil"><b>Bloqueo débil</b><small>Frenás con la mitad de tu daño.</small></button></div></section>`;
  if (p.elegida) return `<section class="ped ya" role="status"><p>Elegiste <b>${minus(R.DEFENSAS[p.elegida].nombre)}</b>. El GM está haciendo la cuenta.</p></section>`;
  return `<section class="ped" role="alert"><h2>${pegar(p.de)} te ataca</h2><p>¿Cómo te defendés?</p><div class="jdefs">${p.opciones.map(k => `<button class="jd" data-a="j-defensa" data-v="${k}">${ic(R.DEFENSAS[k].icono)}<b>${R.DEFENSAS[k].nombre}</b><small>${R.DEFENSAS[k].ayuda}</small></button>`).join('')}</div></section>`;
}
/* En su turno: con qué, a quién, dados y mandar. ui.jat guarda lo elegido hasta que lo manda */
function jAtaque(a) {
  if (!a) { ui.jat = null; return ''; }
  if (a.mandado) return `<section class="ja" role="status"><h2>Mandaste tu ataque</h2><p>${esc(a.que)}${a.a ? ' a ' + pegar(a.a) : ''}. Sacaste ${a.vel} de velocidad y ${a.dan} de daño${a.mult !== 1 ? ' (× ' + R.num(a.mult) + ')' : ''}${a.crit ? ', ¡crítico!' : ''}.</p><p class="muted">El GM lo está resolviendo.</p></section>`;
  const j = ui.jat;
  if (!j) return a.ya ? `<section class="ja"><p>Ya atacaste en este turno.</p><button class="btn quiet" data-a="j-otro">Atacar otra vez</button></section>` : a.objetivos.length ? `<section class="ja"><h2>¿Con qué atacás?</h2>${a.con.map((x, i) => `<button class="btn" data-a="j-con" data-v="${i}" ${x.alcanza ? '' : 'disabled'}>${ic(R.TIPOS[x.tipo].icono)}<span><b>${esc(x.que)}</b><small>${R.TIPOS[x.tipo].vel === 'prec' ? 'Precisión' : 'Velocidad'} 1d${x.vmax} · Daño 1d${x.dmax}${x.mult !== 1 ? ' × ' + R.num(x.mult) : ''}${x.costo ? ' · ' + x.costo + ' de maná' : ''}</small></span></button>`).join('')}</section>` : '';
  const x = a.con[j.con], cab = t => `<div class="ja-h"><h2>${t}</h2><button class="ib" data-a="j-volver" aria-label="Volver">${ic('arrow-left')}</button></div>`;
  if (!j.a) return `<section class="ja">${cab('¿A quién?')}${a.objetivos.map((o, i) => `<button class="btn" data-a="j-a" data-v="${i}">${icoJ(o)}<span>${pegar(o.nombre)}</span></button>`).join('')}</section>`;
  const t = (k, l, m) => `<label class="tir"><span>${l}<small>1d${m}</small></span><input class="input num" id="j-${k}" data-in="jdado" data-v="${k}" data-w="${m}" inputmode="numeric" placeholder="–" value="${j[k] || ''}"></label>`;
  return `<section class="ja">${cab(esc(x.que) + ' a ' + pegar(j.nombre))}<div class="tiras">${t('vel', R.TIPOS[x.tipo].vel === 'prec' ? 'Precisión' : 'Velocidad', x.vmax)}${t('dan', 'Daño', x.dmax)}</div>${j.crit ? '<p><b>¡Crítico!</b></p>' : ''}
  <button class="btn ${j.vel && j.dan ? 'quiet' : 'pri'}" data-a="j-tirar">${ic('dice-five')}${j.vel && j.dan ? 'Tirar de nuevo' : 'Tirar los dados'}</button>${j.vel && j.dan ? '<button class="btn pri" data-a="j-mandar">Mandar al GM</button>' : '<p class="xs muted">O escribí lo que salió en los tuyos.</p>'}</section>`;
}
function jYo(y, lista = '') {
  const at = ['arma', 'dist', 'mag', 'mano'].filter(t => y.n[R.TIPOS[t].dan] > 0 && (t !== 'mano' || !y.n.dano));
  return `<section class="panel jyo"><div class="jv"><span>Tu vida</span><b class="num">${y.vida}<small> / ${y.vidaMax}</small></b></div>${barraJ('hp', y.vida, y.vidaMax)}
  ${y.manaMax ? `<div class="jv ma"><span>Tu maná</span><b class="num">${y.mana}<small> / ${y.manaMax}</small></b></div>${barraJ('mp', y.mana, y.manaMax)}` : ''}
  ${y.efectos.length ? `<div class="jef">${y.efectos.map(e => `<span class="state bad">${esc(e.nombre)}<span class="n" title="Rondas que faltan">${e.quedan == null ? '–' : e.quedan}</span></span>`).join('')}</div>` : ''}
  ${y.estaEnPelea ? `<div class="jaj"><input class="input num" id="j-n" inputmode="numeric" placeholder="0" aria-label="Cuánto cambia tu vida"><button class="btn" data-a="j-vida" data-v="-1">Perdí</button><button class="btn" data-a="j-vida" data-v="1">Recuperé</button></div>` : ''}</section>
  ${lista}<section class="panel jh"><h2 class="gl">Tus ataques</h2>${at.map(t => { const T = R.TIPOS[t]; return `<div class="hab"><div class="grow"><b>${T.nombre}</b><p>${T.vel === 'prec' ? 'Precisión' : 'Velocidad'} ${'1d' + y.n[T.vel]} · Daño ${'1d' + y.n[T.dan]}</p></div>${ic(T.icono)}</div>`; }).join('')}
  <h2 class="gl">Tus habilidades</h2>${y.habs.map((h, i) => `<div class="hab"><div class="grow"><b>${esc(h.nombre)}</b>${h.costo ? `<span class="tag cost">${h.costo} de maná</span>` : ''}<p>${esc(h.texto)}</p></div>${h.costo && !h.at && y.estaEnPelea ? `<button class="btn sm" data-a="j-mana" data-v="${i}" ${h.costo > y.mana || y.usada === h.nombre ? 'disabled' : ''}>${y.usada === h.nombre ? 'Usada' : 'Usar'}</button>` : ''}</div>`).join('')}</section>`;
}
function pintarJugador(app) {
  if (app.hidden) return;
  const v = C.paraJugador(S, S.pj); let h = '';
  if (ui.jat && (ui.jat.pj !== S.pj || (ui.jat.a && !C.objetivos(P(), S.pj).includes(ui.jat.a)))) ui.jat = null; // cambió de celular, o el elegido ya no está a la vista
  if (v.estado === 'nada') h = `<div class="jt"><small>Combate</small><h1>No hay ninguna pelea en curso</h1><p>Cuando empiece, la seguís desde acá.</p></div>${jYo(v.yo)}`;
  else if (v.estado === 'fin') h = `<div class="jt"><small>Combate</small><h1>Terminó la pelea</h1><p>${plural(v.fin.rondas, 'ronda')}.</p></div>${v.fin.enemigos.length ? `<section class="panel jl">${v.fin.enemigos.map(e => `<div class="jf"><b class="grow">${esc(e.nombre)}</b>${e.palabra ? `<span>${e.palabra}</span>` : ''}</div>`).join('')}</section>` : ''}${jYo(v.yo)}`;
  else {
    const fi = c => `<div class="jf ${c.turno ? 'tu' : ''} ${c.fuera ? 'fu' : ''}">${icoJ(c)}<span class="grow"><b>${esc(c.nombre)}${c.yo ? ' <em>vos</em>' : ''}</b>${c.efectos.length ? `<small>${esc(c.efectos.join(', '))}</small>` : ''}</span>${c.vida ? `<span class="pal num">${c.vida.v} / ${c.vida.max}</span>` : c.palabra ? `<span class="pal p-${c.palabra[0] === 'I' ? 'ok' : /^(Her)/.test(c.palabra) ? 'me' : /^(Mal|Al)/.test(c.palabra) ? 'mal' : 'no'}">${c.palabra}</span>` : ''}</div>`;
    const te = v.turno.yo;
    h = `<div class="jt ${te ? 'mio' : ''}" role="status"><small>Ronda ${v.ronda}</small><h1>${te ? 'Te toca' : 'Turno de ' + pegar(v.turno.nombre)}</h1>${v.sigue ? `<p>${v.sigue.yo ? 'Después te toca a vos' : 'Después, ' + esc(v.sigue.nombre)}</p>` : ''}</div>
    ${jPedido(v.pedido)}${jAtaque(v.ataque)}${v.avisos.length ? `<ul class="jav" aria-label="Lo último">${v.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}${jYo(v.yo, `<section class="panel jl"><h2 class="gl">En la pelea</h2>${v.lista.map(fi).join('')}</section>`)}`;
  }
  $('.arriba', app).innerHTML = topMundo(`<span class="grow"></span><span class="av">${esc(v.yo.nombre[0])}</span>`);
  $('.main', app).innerHTML = `<div class="jg" data-scroll="jug">${h}</div>`;
  $('.nav', app).innerHTML = navCel('Combate'); $('.pops', app).innerHTML = '';
  const k = v.pedido && !v.pedido.elegida ? 'p' : v.turno && v.turno.yo ? 'yo' + v.ronda : ''; if (k && k !== ui.jk) $('.jg', app).scrollTop = 0; ui.jk = k;
}
const miC = () => P() && P().gente.find(c => c.pj === S.pj);
Object.assign(ACC, {
  'j-defensa': v => { const A = P() && P().ataque; if (A && A.a === miC().id && !A.def) cambiar(() => C.defender(P(), v)); },
  'j-con': i => { ui.jat = { pj: S.pj, con: +i, a: null }; pintar(); }, 'j-otro': () => { ui.jat = null; cambiar(() => { miC().ataco = null; }); }, 'j-volver': () => { ui.jat = ui.jat.a ? { pj: S.pj, con: ui.jat.con, a: null } : null; pintar(); },
  'j-a': i => { const id = C.objetivos(P(), S.pj)[i]; if (id) { ui.jat = { pj: S.pj, con: ui.jat.con, a: id, nombre: C.nombrePub(P(), G(id)) }; pintar(); } },
  'j-tirar': () => { const x = C.paraJugador(S, S.pj).ataque.con[ui.jat.con]; Object.assign(ui.jat, { vel: C.dado(x.vmax), dan: C.dado(x.dmax), crit: C.azar() < .01 }); pintar(); },
  'j-mandar': () => { const j = ui.jat, { que, tipo, hab, costo, mult } = C.paraJugador(S, S.pj).ataque.con[j.con]; ui.jat = null; cambiar(() => C.proponer(P(), S.pj, { que, tipo, hab, costo, mult, a: j.a, vel: j.vel, dan: j.dan, crit: !!j.crit })); },
  'j-empate': v => { const A = P() && P().ataque; if (A && A.a === miC().id) cambiar(() => C.empate(P(), v)); },
  'j-vida': v => { const n = entero($('#j-n').value); if (!n) return $('#j-n').focus(); $('#j-n').value = ''; hacer(`${miC().nombre} se ${+v < 0 ? 'sacó' : 'curó'} ${n}`, () => C.vida(P(), [miC().id], v * n)); },
  'j-mana': i => { const h = miC().habs[i]; hacer(`${miC().nombre} usó ${h.nombre}`, () => { miC().mana -= h.costo; C.usar(P(), miC(), h.nombre); }); },
});
CAMBIO.jdado = (v, d) => { const n = entero(v); if (ui.jat) { ui.jat[d.v] = n ? Math.max(1, Math.min(+d.w, n)) : null; ui.jat.crit = false; pintar(); } };
