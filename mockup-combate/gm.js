/* PANTALLA DEL GM: armar, pelea, turno, ataque guiado y final. */
'use strict';
const dadoTxt = n => n > 0 ? '1d' + n : '0';
const ico = (c, cl = '') => c.pj ? `<span class="ico ${cl}" style="--tono:var(--tono-${c.tono})">${esc(c.nombre[0])}</span>` : `<span class="ico ${cl}" style="--tono:var(--tono-${c.tono})">${ic(c.icono)}</span>`;
const paso = (a, v, n, l) => `<span class="cant" role="group" aria-label="${esc(l)}"><button class="ib" data-a="${a}" data-v="${v}" data-w="-1" aria-label="Uno menos">${ic('minus')}</button><b class="num">${n}</b><button class="ib" data-a="${a}" data-v="${v}" data-w="1" aria-label="Uno más">${ic('plus')}</button></span>`;

/* ---------- De dónde salen los enemigos ---------- */
function deReceta(r) {
  const c = B.calcular(F, r), e = c.especie, n = {}; B.CLAVES.forEach(k => n[k] = c.n[k].valor);
  return { nombre: B.nombreDe(F, r), g: e.g, icono: F.iconos.especie[e.id] || 'paw-print', tono: F.tonos[e.tipo] || 8, n, habs: c.habs.map(h => ({ nombre: h.nombre, texto: h.texto, costo: 0, ...(K.habsBestiario[h.id] || {}) })) };
}
const recetaDe = esp => ({ ...B.recetaVacia(), esp });
/* clave → lista de [enemigo, cantidad] */
function delCatalogo(clave) {
  const [k, id] = clave.split(':');
  if (k === 'g') return F.conjuntos.find(x => x.id === id).items.map(i => [deReceta(i.receta), i.cant]);
  if (k === 'c') return [[deReceta(F.combos.find(x => x.id === id).receta), 1]];
  if (k === 'm') return [[copia(K.minis.find(x => x.id === id)), 1]];
  if (k === 't') { const L = B.leer(F, ui.q); return L.receta.esp ? [[deReceta(L.receta), L.cant]] : []; }
  return [[deReceta(recetaDe(id)), 1]];
}
function catalogo() {
  const q = B.sinTildes(ui.q.trim()), va = t => !q || B.sinTildes(t).includes(q);
  const tj = (clave, x, sub) => `<button class="en" data-a="sumar" data-v="${clave}">${ico(x)}<span><b>${esc(x.nombre)}</b><small>${esc(sub)}</small></span>${ic('plus', 'mas')}</button>`;
  const L = q ? B.leer(F, ui.q) : null, entero = L && L.receta.esp && !L.sobra.length && (L.n > 1 || L.cant > 1);
  const gr = F.conjuntos.filter(g => va(g.nombre)).map(g => { const l = delCatalogo('g:' + g.id); return tj('g:' + g.id, { nombre: g.nombre, icono: 'users-three', tono: l[0][0].tono }, l.map(([x, c]) => c + ' × ' + x.nombre).join(' + ')); }).join('');
  const co = F.combos.map(c => ['c:' + c.id, deReceta(c.receta)]).concat(K.minis.map(m => ['m:' + m.id, m])).filter(([, x]) => va(x.nombre)).map(([k, x]) => tj(k, x, 'Vida ' + x.n.vida)).join('');
  const es = F.especies.filter(e => va(e.nombre) || (L && L.receta.esp === e.id)).map(e => tj('e:' + e.id, deReceta(recetaDe(e.id)), 'Vida ' + e.n.vida)).join('');
  const arma = entero ? (() => { const x = deReceta(L.receta); return tj('t:', x, (L.cant > 1 ? L.cant + ' de estos · ' : '') + 'Vida ' + x.n.vida); })() : '';
  return `<label class="caja">${ic('magnifying-glass')}<input class="input" id="q" autocomplete="off" spellcheck="false" placeholder="Buscar, o escribir: 3 lobos gigantes" aria-label="Buscar enemigos" value="${esc(ui.q)}"></label>
  <div id="cat">${arma ? `<div class="ens">${arma}</div>` : ''}${gr ? `<h3 class="gl">Grupos guardados</h3><div class="ens">${gr}</div>` : ''}${co ? `<h3 class="gl">Tus combinaciones y mini-fichas</h3><div class="ens">${co}</div>` : ''}${es ? `<h3 class="gl">Bestiario</h3><div class="ens">${es}</div>` : ''}${arma || gr || co || es ? '' : '<p class="muted">No hay nada con ese nombre. Sumalo a mano acá abajo.</p>'}</div>
  <h3 class="gl">A mano</h3><div class="amano"><input class="input" id="man-n" placeholder="Nombre" aria-label="Nombre del enemigo"><input class="input num" id="man-v" inputmode="numeric" placeholder="Vida" aria-label="Vida"><button class="btn" data-a="amano">Sumar</button></div>`;
}

/* ---------- Armar ---------- */
function vArmar() {
  const van = S.fichas.filter(f => S.van.includes(f.id)), tot = van.length + S.enemigos.reduce((s, e) => s + e.cant, 0);
  const ultima = S.peleas[S.peleas.length - 1];
  return `${cab('')}<div class="armar"><section class="panel lado" data-scroll="lado">
   <h2 class="t-h3">El grupo</h2><div class="pjs">${S.fichas.map(f => `<button class="pjb" data-a="va" data-v="${f.id}" aria-pressed="${S.van.includes(f.id)}" title="${S.van.includes(f.id) ? 'Va a la pelea' : 'No va a la pelea'}">${ico({ ...f, pj: 1 })}<span><b>${esc(f.nombre)}</b><small>Vida ${f.vida} de ${f.n.vida}</small></span>${ic(S.van.includes(f.id) ? 'check' : 'plus')}</button>`).join('')}</div>
   <h2 class="t-h3">Enemigos</h2>${S.enemigos.length ? S.enemigos.map((e, i) => `<div class="ef">${ico(e)}<span class="grow"><b>${esc(e.nombre)}</b><small>Vida ${e.n.vida}${e.oculto ? ' · oculto' : ''}</small></span><button class="ib ${e.oculto ? 'gm' : ''}" data-a="aroculto" data-v="${i}" aria-pressed="${!!e.oculto}" aria-label="Oculto para los jugadores" title="${e.oculto ? 'Oculto: los jugadores no se enteran' : 'Los jugadores lo ven'}">${ic(e.oculto ? 'eye-slash' : 'eye')}</button>${paso('arcant', i, e.cant, 'Cantidad')}</div>`).join('') : '<p class="muted">Tocá los que quieras sumar.</p>'}</section>
  <section class="panel cat" data-scroll="cat">${catalogo()}</section></div>
  <div class="pie"><button class="btn pri gran" data-a="empezar" ${van.length && S.enemigos.length ? '' : 'disabled'}>${ic('sword')}Empezar la pelea${tot && S.enemigos.length ? ` (${tot})` : ''}</button>${ultima ? `<small class="muted">Última: ${esc(ultima)}</small>` : ''}</div>`;
}
const ultHecho = () => { const h = S.hist[S.hist.length - 1]; return h ? h.que : ''; };
const cab = (acc, chip = '') => `<div class="cab"><h1 class="t-h2">Combate en vivo</h1>${chip}<span class="grow"></span>${acc}</div>`;
const btnDes = () => `<button class="btn des" data-a="deshacer" ${ultHecho() ? '' : 'disabled'} title="Deshacer: ${esc(ultHecho())} (Z)">${ic('arrow-counter-clockwise')}<span>Deshacer</span>${ultHecho() ? `<small>${esc(ultHecho())}</small>` : ''}</button>`;

/* ---------- La lista ---------- */
const efTxt = e => { const q = C.quedan(e, P().ronda); return e.nombre + (q == null ? '' : ' ' + q); };
const venTxt = c => { const r = C.revelado(c); return [r.vida && (r.vida === 'numeros' ? 'la vida en números' : 'la vida en palabras'), r.estados && 'los estados'].filter(Boolean).join(' y '); };
function fila(c, i) {
  const p = P(), tu = p.turno === c.id, sel = ui.sel.includes(c.id), x = c.vida / c.n.vida, fuera = !C.enPie(c), nom = C.nombre(p, c);
  return `<div class="fi ${tu ? 'tu' : ''} ${sel ? 'sel' : ''} ${c.oculto ? 'oc' : ''} ${fuera ? 'fu' : ''}" data-id="${c.id}">
  ${fuera ? '<span class="ini"></span>' : `<span class="ini"><button class="grip" data-grip="${c.id}" tabindex="-1" aria-hidden="true" title="Arrastrar para cambiar el orden">${ic('dots-six-vertical')}</button><b class="num" title="Lo que sacó de velocidad">${c.ini}</b></span>`}
  <button class="fb" data-a="sel" data-v="${c.id}" aria-pressed="${sel}">${ico(c)}<span class="fn"><b>${pegar(nom)}</b>${tu ? '<em>Su turno</em>' : ''}${c.alias ? `<small>Ellos ven «${esc(c.alias)}»</small>` : ''}${!c.pj && !c.oculto && venTxt(c) ? `<small>Les mostrás ${venTxt(c)}</small>` : ''}${fuera ? `<small>${C.palabra(c)}</small>` : ''}</span>
  <span class="fv"><span class="bar hp ${x <= .25 ? 'bajo' : ''}"><i style="width:${Math.round(x * 100)}%"></i></span><b class="num">${c.vida}<small> / ${c.n.vida}</small></b></span></button>
  <span class="efs">${C.activos(c, p.ronda).map(e => `<button class="efc" data-a="menu" data-v="efecto" data-w="${c.id}|${esc(e.nombre)}" aria-haspopup="menu" title="${e.dano ? `Saca ${e.dano} al cerrar cada ronda` : ''}"><span>${esc(efTxt(e))}</span></button>`).join('')}</span>
  ${c.pj ? '<span class="ib-hueco"></span>' : `<button class="ib ${c.oculto ? 'gm' : ''}" data-a="ojo" data-v="${c.id}" aria-pressed="${c.oculto}" aria-label="${c.oculto ? 'Mostrar' : 'Ocultar'} ${esc(nom)} a los jugadores" title="${c.oculto ? 'Oculto. Tocá para que aparezca' : 'Lo ven. Tocá para ocultarlo'}">${ic(c.oculto ? 'eye-slash' : 'eye')}</button>`}
  <button class="ib" data-a="menu" data-v="fila" data-w="${c.id}" aria-haspopup="menu" aria-label="Más opciones de ${esc(nom)}">${ic('dots-three')}</button></div>`;
}
function cierre() {
  const k = P().cierre; if (!k || (!k.fin.length && !k.danos.length)) return '';
  const n = id => G(id) ? C.nombre(P(), G(id)) : '';
  return `<div class="notice cierre" role="status">${ic('hourglass-medium')}<div class="grow">${k.fin.length ? `<p><b>Terminó:</b> ${esc(C.lista(k.fin.map(f => minus(f.por) + ' de ' + n(f.id))))}.</p>` : ''}${k.danos.length ? `<p><b>Ya descontado:</b> ${esc(C.lista(k.danos.map(d => `${n(d.id)} −${d.n} por ${minus(d.por)}${d.cayo ? ' y cayó' : ''}`)))}.</p>` : ''}</div>${k.danos.length ? '<button class="btn sm" data-a="devolver">Devolver esa vida</button>' : ''}<button class="ib sm" data-a="cerrarcierre" aria-label="Cerrar el aviso">${ic('x')}</button></div>`;
}
function rapido() {
  const l = ui.sel.map(G).filter(Boolean);
  if (!l.length) return `<div class="rap vacia"><p class="muted">Tocá a uno o a varios para dañar, curar o poner un estado.</p></div>`;
  return `<div class="rap"><span class="rq"><b>${esc(l.length > 2 ? plural(l.length, 'elegido') : C.lista(l.map(c => C.nombre(P(), c))))}</b><button class="ib sm" data-a="nadie" aria-label="No elegir a nadie">${ic('x')}</button></span>
  <input class="input num" id="cuanto" inputmode="numeric" autocomplete="off" placeholder="0" aria-label="Cuánto" value="${esc(ui.num)}"><button class="btn dan" data-a="dano">Daño</button><button class="btn cur" data-a="cura">Curar</button><button class="btn" data-a="menu" data-v="estado" aria-haspopup="menu" aria-expanded="${!!ui.menu && ui.menu.k === 'estado'}">Estado</button></div>`;
}

/* ---------- Turno actual y ataque guiado ---------- */
const btnSig = () => `<button class="btn ${P().ataque ? '' : 'pri'} gran sig" data-a="siguiente" title="Siguiente turno (N)">Siguiente turno${ic('arrow-right')}</button>`;
function turno() {
  const p = P(), c = G(p.turno); if (!c) return '';
  const x = p.propuesta, espera = x ? `<div class="notice prop" role="status">${ic('device-mobile')}<div class="grow"><p><b>${esc(K.fichas.find(f => f.id === x.pj).nombre)} mandó un ataque</b> a ${esc(G(x.a) ? C.nombre(p, G(x.a)) : 'alguien que ya no está')}: ${esc(minus(x.que))}, ${x.vel} de velocidad y ${x.dan} de daño.</p><div class="row">${p.ataque ? '<span class="xs muted">Terminá este ataque y lo resolvés.</span>' : '<button class="btn sm" data-a="tomar">Resolverlo</button>'}<button class="btn sm quiet" data-a="descartar">Dejarlo pasar</button></div></div></div>` : '';
  return espera + (p.ataque ? ataque() : turnoDe(p, c));
}
function turnoDe(p, c) {
  const s = C.proximo(p, p.turno, [...p.actuaron, p.turno]), sg = s.id && G(s.id);
  const at = C.ataques(c).map(t => { const T = R.TIPOS[t]; return `<button class="btn ata" data-a="atacar" data-v="${t}" ${C.enPie(c) ? '' : 'disabled'}>${ic(T.icono)}<span><b>${T.nombre}</b><small>${T.vel === 'prec' ? 'Precisión' : 'Velocidad'} ${dadoTxt(c.n[T.vel])} · Daño ${dadoTxt(c.n[T.dan])}</small></span></button>`; }).join('');
  const ha = c.habs.map((h, i) => { const paga = h.costo && C.usada(p, c) === h.nombre, falta = !paga && h.costo > c.mana; return `<div class="hab"><div class="grow"><b>${esc(h.nombre)}</b>${h.costo ? `<span class="tag cost">${paga ? 'maná ya gastado' : h.costo + ' de maná'}</span>` : ''}<p>${esc(h.texto)}</p></div>${h.at || (h.costo && !paga) ? `<button class="btn sm" data-a="hab" data-v="${i}" ${falta || !C.enPie(c) ? 'disabled' : ''} title="${falta ? 'No le alcanza el maná' : ''}">${h.at ? 'Atacar' : 'Usar'}</button>` : ''}</div>`; }).join('');
  return `<div class="tu-h">${ico(c, 'gr')}<div class="grow"><small>Turno de</small><h2>${esc(C.nombre(p, c))}</h2></div>${c.oculto ? `<span class="chip gm">${ic('eye-slash')}Oculto</span>` : ''}</div>
  ${c.oculto ? '<p class="xs muted">Los jugadores siguen viendo el turno anterior.</p>' : ''}
  <p class="datos">Vida <b class="num">${c.vida}</b> de ${c.n.vida}${c.n.mana ? ` · Maná <b class="num">${c.mana}</b> de ${c.n.mana}` : ''} · Reacción <b class="num">${R.reaccion(c.n.vel)}</b></p>
  ${at ? `<h3 class="gl">Atacar</h3><div class="atas">${at}</div>` : ''}${ha ? `<h3 class="gl">Habilidades</h3>${ha}` : ''}
  ${sg ? `<p class="sigue muted">Sigue ${esc(C.nombre(p, sg))}${s.ronda ? ', en la ronda ' + (p.ronda + 1) : ''}.</p>` : ''}`;
}
const tirada = (l, d, k, v) => `<label class="tir"><span>${l}<small>${d}</small></span><input class="input num" id="t-${k}" data-in="tirada" data-v="${k}" inputmode="numeric" value="${v}"></label>`;
const ORIGEN = { turno: 'ataca', contra: 'contraataca', gratis: 'pega gratis', improvisado: 'responde rápido', extra: 'ataca otra vez', demorado: 'golpea' };
function ataque() {
  const p = P(), A = p.ataque, c = G(A.de), d = A.a && G(A.a), T = R.TIPOS[A.tipo], N = x => pegar(C.nombre(p, x));
  const cabe = `<div class="tu-h"><div class="grow"><small>${A.hab ? esc(A.hab) : T.nombre}</small><h2>${N(c)} ${ORIGEN[A.origen]}${d ? ` a ${N(d)}` : ''}</h2></div><button class="ib" data-a="noataque" aria-label="Dejar el ataque" title="Dejar el ataque (Esc)">${ic('x')}</button></div>`;
  if (!d) {
    const ot = p.gente.filter(x => x.id !== c.id && C.enPie(x)), rival = ot.filter(x => x.bando !== c.bando), am = ot.filter(x => x.bando === c.bando);
    const b = x => `<button class="btn obj" data-a="objetivo" data-v="${x.id}">${ico(x, 'ch')}<span>${N(x)}</span>${x.oculto ? ic('eye-slash') : ''}</button>`;
    return `${cabe}<h3 class="gl">¿A quién?</h3><div class="objs">${rival.map(b).join('')}</div>${am.length ? `<details class="otros"><summary>A uno de su lado</summary><div class="objs">${am.map(b).join('')}</div></details>` : ''}`;
  }
  const D = C.poder(A), op = C.opciones(p), emp = A.def === 'esquivar' && A.vd === A.vel;
  let h = cabe + (A.propio ? `<p class="xs muted">${ic('device-mobile')} Lo mandó ${N(c)} desde su celular.</p>` : '');
  if (A.origen !== 'demorado') h += `<div class="tiras">${tirada(T.vel === 'prec' ? 'Precisión' : 'Velocidad', dadoTxt(c.n[T.vel]), 'vel', A.vel)}${tirada('Daño', dadoTxt(c.n[T.dan]), 'dan', A.dan)}<button class="ib" data-a="retirar" aria-label="Tirar de nuevo" title="Tirar de nuevo">${ic('dice-five')}</button></div>
   <div class="row wrap"><label class="check"><input type="checkbox" id="crit" data-a="crit" ${A.crit ? 'checked' : ''}>Crítico</label>${A.mult !== 1 || A.crit ? `<span class="xs muted">${A.dan}${A.mult !== 1 ? ' × ' + R.num(A.mult) : ''}${A.crit ? ' × 2' : ''} = <b>${R.num(D)}</b> de daño</span>` : ''}</div>`;
  if (A.origen === 'turno' && !A.inter) { const al = p.gente.filter(x => x.bando === d.bando && x.id !== d.id && C.enPie(x)); if (al.length && !A.res) h += `<button class="btn sm quiet" data-a="menu" data-v="inter" aria-haspopup="menu">${ic('person-arms-spread')}Se interpone otro</button>`; }
  if (A.inter) { const x = G(A.inter.id); h += `<p class="xs muted">${N(x)} ${A.inter.llega ? 'llega a ponerse delante' : 'no llega a ponerse delante'} (${A.inter.v} de velocidad contra ${A.vel}).</p>`; }
  if (op.length) h += `<h3 class="gl">¿Cómo se defiende ${N(d)}?</h3>${d.pj && !A.def ? (c.oculto ? `<p class="notice gm">${ic('eye-slash')}<span>${N(c)} está oculto, así que a ${N(d)} no le llega el aviso. Preguntale vos o hacelo aparecer.</span></p>` : `<p class="xs muted">${ic('device-mobile')} Le llegó el aviso a ${N(d)}. También podés elegir vos.</p>`) : ''}
   <div class="defs">${Object.keys(R.DEFENSAS).filter(k => A.permitidas.includes(k)).map(k => `<button class="btn" data-a="defensa" data-v="${k}" aria-pressed="${A.def === k}" ${op.includes(k) ? '' : 'disabled'}>${ic(R.DEFENSAS[k].icono)}${R.DEFENSAS[k].nombre}</button>`).join('')}</div>`;
  if (A.def && A.def !== 'nada') {
    const m = C.mejor(d), velL = A.def === 'contra' && m === 'dist' ? ['Precisión', d.n.prec] : ['Velocidad', d.n.vel];
    const ti = (A.vd != null ? tirada(velL[0], dadoTxt(velL[1]), 'vd', A.vd) : '') + (A.dd != null ? tirada('Daño', dadoTxt(d.n[C.statDef(d)]), 'dd', A.dd) : '');
    h += `<div class="tiras">${ti}<button class="ib" data-a="defensa" data-v="${A.def}" data-w="otra" aria-label="Tirar la defensa de nuevo" title="Tirar la defensa de nuevo">${ic('dice-five')}</button></div>`;
    if (emp) h += `<p><b>Empataron.</b> ¿Qué hace ${N(d)}?</p><div class="defs"><button class="btn" data-a="empate" data-v="rapido" aria-pressed="${A.emp === 'rapido'}">Golpe rápido</button><button class="btn" data-a="empate" data-v="debil" aria-pressed="${A.emp === 'debil'}">Bloqueo débil</button></div>`;
  }
  if (A.res) h += `<div class="cuenta"><p>${esc(A.res.motivo)}</p>${A.res.golpes.map((g, i) => `<label class="golpe"><span class="grow">${N(G(g.a))} pierde</span><input class="input num" id="g-${i}" data-in="golpe" data-v="${i}" inputmode="numeric" value="${g.n}"></label>`).join('') || (A.res.sigue ? '' : '<p><b>No pierde vida.</b></p>')}
   <button class="btn pri gran" data-a="aplicar">${A.res.golpes.some(g => g.n) ? 'Aplicar' : 'Listo'}${A.res.sigue ? ' y seguir' : ''}</button>${A.res.sigue ? `<p class="xs muted">Después: ${esc(A.res.dice)}.</p><button class="btn sm quiet" data-a="aplicar" data-v="corta">${A.res.golpes.some(g => g.n) ? 'Aplicar y terminar acá' : 'Terminar acá'}</button>` : ''}</div>`;
  return h;
}

function vPelea() {
  const p = P(), o = p.orden.map(G), pie = o.filter(C.enPie), fu = o.filter(c => !C.enPie(c)), ene = pie.some(c => c.bando !== 'grupo'), gru = pie.some(c => c.bando === 'grupo');
  const tc = G(p.turno), cel = esCel();
  const acc = `${btnDes()}<button class="btn" data-a="panel" data-v="refuerzo">${ic('user-plus')}<span>Refuerzo</span></button><button class="btn" data-a="terminar">${ic('flag-checkered')}<span>Terminar</span></button>`;
  const fin = !ene || !gru ? `<div class="notice ok">${ic('flag-checkered')}<div class="grow"><b>${!ene ? 'No quedan enemigos en pie.' : 'El grupo cayó.'}</b></div><button class="btn sm" data-a="terminar">Terminar la pelea</button></div>` : '';
  return `${cab(acc, `<span class="chip ronda">Ronda ${p.ronda}</span>`)}<div class="pelea ${p.ataque ? 'conataque' : ''}"><section class="panel lis"><div class="lisc" data-scroll="lis">${cierre()}${fin}${pie.map(fila).join('')}${fu.length ? `<h3 class="gl fuh">Ya no pelean</h3>${fu.map(fila).join('')}` : ''}</div>${rapido()}</section>
  <aside class="panel tur ${cel && (ui.atacar || p.ataque) ? 'ab' : ''}" aria-label="Turno actual">${cel ? `<button class="tur-m" data-a="veratacar" aria-expanded="${ui.atacar}">${tc ? ico(tc) : ''}<span class="grow"><small>Turno de</small><b>${tc ? esc(C.nombre(p, tc)) : ''}</b></span><span class="lk2">${ui.atacar ? 'Cerrar' : 'Atacar'}</span></button>` : ''}<div class="tur-b" data-scroll="tur">${turno()}</div>${cel ? '' : `<div class="tur-p">${btnSig()}</div>`}</aside>${cel ? `<div class="pie">${btnSig()}</div>` : ''}</div>`;
}

/* ---------- Final ---------- */
function vFin() {
  const r = S.resumen, l = x => `<div class="li"><b>${esc(x.nombre)}</b><span class="end">${x.pj ? `${x.estado} · vida ${S.fichas.find(f => f.id === x.pj).vida} de ${x.max}` : x.estado + (x.oculto ? ' · nunca lo vieron' : '')}</span></div>`;
  const ef = S.fichas.flatMap(f => f.efectos.map(e => f.nombre + ': ' + minus(e.nombre)));
  return `${cab(btnDes())}<div class="fin"><section class="panel"><h2 class="t-h2">Terminó la pelea</h2><p class="muted">${plural(r.rondas, 'ronda')}, ${plural(r.minutos, 'minuto')}. Queda anotada en ${K.sesion}.</p>
  <div class="dosc"><div><h3 class="gl">El grupo</h3>${r.grupo.map(l).join('')}</div><div><h3 class="gl">Enemigos</h3>${r.enemigos.map(l).join('')}</div></div>
  ${ef.length ? `<p class="notice">${ic('bandaids')}<span>Siguen hasta que los curen. ${esc(C.lista(ef))}.</span></p>` : ''}
  ${r.descanso ? `<p class="notice ok">${ic('campfire')}<span>El grupo descansó: vida y maná completos.</span></p>` : ''}
  <div class="row wrap"><button class="btn ${r.descanso ? '' : 'pri'} gran2" data-a="descanso" ${r.descanso ? 'disabled' : ''}>${ic('campfire')}Descansé, para todo el grupo</button><button class="btn gran2 ${r.descanso ? 'pri' : ''}" data-a="otra">${ic('sword')}Armar otra pelea</button></div></section></div>`;
}

/* ---------- Menús ---------- */
const verMenu = c => { const r = C.revelado(c), b = (k, t) => `<button data-a="muestra" data-v="${c.id}" data-w="vida:${k}" aria-pressed="${(r.vida || '') === k}">${t}</button>`;
  return `<div class="field mh"><span class="flab">Les muestro su vida</span><div class="seg full">${b('', 'No')}${b('palabras', 'Palabras')}${b('numeros', 'Números')}</div></div><button class="opt" role="menuitemcheckbox" aria-checked="${!!r.estados}" data-a="muestra" data-v="${c.id}" data-w="estados:">${ic(r.estados ? 'check-square' : 'square')}<span class="grow">Les muestro sus estados</span></button><hr>`; };
const opt = (a, v, w, i, t, s = '', cl = '') => `<button class="opt ${cl}" role="menuitem" data-a="${a}" data-v="${v}" data-w="${esc(w)}">${ic(i)}<span class="grow">${t}</span>${s ? `<span class="end">${s}</span>` : ''}</button>`;
/* quién causó un estado: si no se elige otro, el personaje que tiene el turno */
const causa = () => ui.causa != null ? ui.causa : (G(P().turno) || {}).pj || '';
function menu() {
  const m = ui.menu; if (!m || !P()) return ''; let h = '';
  if (m.k === 'estado') h = (ui.sel.some(i => !G(i).pj) ? `<label class="field mh"><span class="flab">Lo causó (ese jugador lo ve)</span><select class="select" id="causa" data-in="causa"><option value="">Nadie del grupo</option>${P().gente.filter(c => c.pj).map(c => `<option value="${c.pj}" ${causa() === c.pj ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>` : '') + K.estados.map(e => opt('estado', e.nombre, '', 'circle', e.nombre, (e.rondas == null ? 'hasta quitarlo' : plural(e.rondas, 'ronda')) + (e.dano ? ` · −${e.dano}` : ''))).join('').replace(/<i class="ph ph-circle[^>]*><\/i>/g, '') + `<hr><div class="otro"><input class="input" id="eo-n" placeholder="Otro estado" aria-label="Nombre del estado"><input class="input num" id="eo-r" inputmode="numeric" placeholder="Rondas" aria-label="Rondas; vacío es hasta quitarlo"><button class="btn" data-a="otroestado">Poner</button></div>`;
  else if (m.k === 'efecto') { const [id, n] = m.w.split('|'), c = G(id), e = c && c.efectos.find(x => x.nombre === n); if (!e) return ''; const q = C.quedan(e, P().ronda);
    h = `<p class="mh"><b>${esc(n)}</b> de ${esc(C.nombre(P(), c))}${Object.keys(e.causas || {}).length ? `<br><span class="muted">Lo causó ${esc(C.lista(Object.keys(e.causas).map(i => K.fichas.find(f => f.id === i).nombre)))}</span>` : ''}</p>${q == null ? '<p class="mh muted">Hasta que lo quiten.</p>' : `<div class="mh row"><span class="grow">Rondas que faltan</span>${paso('efrondas', esc(m.w), q, 'Rondas')}</div>`}${opt('efquitar', id, n, 'x', 'Quitar')}`; }
  else if (m.k === 'inter') { const A = P().ataque; if (!A || !A.a) return ''; const d = G(A.a); h = `<p class="mh muted">Tira velocidad contra ${A.vel}. Si llega, recibe el golpe.</p>` + P().gente.filter(x => x.bando === d.bando && x.id !== d.id && C.enPie(x)).map(x => opt('interponer', x.id, '', 'person-arms-spread', esc(C.nombre(P(), x)), dadoTxt(x.n.vel))).join(''); }
  else if (m.k === 'fila') { const c = G(m.w); if (!c) return ''; const en = C.enPie(c), i = P().orden.indexOf(c.id);
    h = `${c.pj ? '' : `<label class="field mh"><span class="flab">Nombre que ven los jugadores</span><input class="input" id="alias" data-in="alias" data-v="${c.id}" placeholder="${esc(C.nombre(P(), c))}" value="${esc(c.alias)}"></label>${verMenu(c)}`}
    ${en ? opt('ini', c.id, '', 'arrow-up', 'Subir en el orden').replace('data-w=""', 'data-w="-1"') + opt('ini', c.id, '', 'arrow-down', 'Bajar en el orden').replace('data-w=""', 'data-w="1"') + (P().turno !== c.id ? opt('darturno', c.id, '', 'arrow-right', 'Darle el turno ahora') : '') : ''}
    ${opt('lejos', c.id, '', c.lejos ? 'check' : 'shield-chevron', 'Lejos o preparado', c.lejos ? 'sí' : '')}<hr>
    ${en ? opt('sale', c.id, 'huyo', 'person-simple-run', 'Huyó') + opt('sale', c.id, 'rendido', 'flag', 'Se rindió') + opt('sale', c.id, 'fuera', 'x-circle', 'Fuera de combate') : opt('vuelve', c.id, '', 'arrow-u-up-left', 'Vuelve a la pelea')}
    ${c.pj ? '' : opt('bando', c.id, '', 'arrows-left-right', c.bando === 'grupo' ? 'Pasa a ser enemigo' : 'Pasa al lado del grupo') + opt('sacar', c.id, '', 'trash', 'Sacarlo, fue un error', '', 'danger')}`; }
  return `<div class="menu" role="menu">${h}</div>`;
}
function panelRef() {
  return `<div class="velo" data-a="cerrarpanel"></div><section class="hoja panel" role="dialog" aria-modal="true" aria-label="Sumar un refuerzo"><div class="hoja-h"><h2 class="t-h3">Refuerzo</h2><label class="check"><input type="checkbox" id="roc" data-a="roculto" ${ui.oculto ? 'checked' : ''}>Entra oculto</label><button class="ib" data-a="cerrarpanel" aria-label="Cerrar">${ic('x')}</button></div><div class="hoja-b" data-scroll="cat">${ui.aviso ? `<p class="notice ok">${ic('check')}<span>${esc(ui.aviso)}</span></p>` : ''}${catalogo()}</div></section>`;
}
let turAntes = null;
function pintarGM(app) {
  if (app.hidden) return;
  if (P()) ui.sel = ui.sel.filter(G); else { ui.sel = []; ui.menu = null; ui.panel = null; }
  $('.arriba', app).innerHTML = topMundo(`<span class="grow"></span><span class="chip gm solo-anc">${ic('crown-simple')}GM</span><span class="av">A</span>`);
  $('.main', app).innerHTML = P() ? vPelea() : S.resumen ? vFin() : vArmar();
  $('.nav', app).innerHTML = navCel('Combate');
  $('.pops', app).innerHTML = (ui.panel === 'refuerzo' && P() ? panelRef() : '') + menu();
  const m = $('.menu', app);
  if (m) { const a = app.getBoundingClientRect(), r = ui.menu.r, w = m.offsetWidth, h = m.offsetHeight; let y = r.bottom - a.top + 4; if (y + h > a.height - 8) y = Math.max(8, Math.min(r.top - a.top - h - 4, a.height - h - 8)); m.style.left = Math.max(8, Math.min(r.right - a.left - w, a.width - w - 8)) + 'px'; m.style.top = y + 'px'; if (ui.menu.nuevo) { ui.menu.nuevo = false; const p = $('button,input', m); if (p && !esCel()) p.focus({ preventScroll: true }); } }
  const t = P() && P().turno; if (t !== turAntes) { turAntes = t; const f = $('.fi.tu', app); if (f) f.scrollIntoView({ block: 'nearest' }); const b = $('.tur-b', app); if (b) b.scrollTop = 0; }
}

/* ---------- Acciones ---------- */
const nombresDe = ids => ids.length > 2 ? ids.length + ' a la vez' : C.lista(ids.map(i => C.nombre(P(), G(i))));
function aplicarNumero(signo) {
  const i = $('#cuanto'), n = entero(i ? i.value : ui.num); if (!ui.sel.length) return;
  if (!n) { ui.foco = '#cuanto'; return pintar(); }
  const ids = ui.sel.slice(); ui.sel = []; ui.num = '';
  hacer(`${signo < 0 ? 'daño' : 'cura'} ${n} a ${nombresDe(ids)}`, () => C.vida(P(), ids, signo * n));
}
function sumarEnemigo(x, cant) {
  if (P()) return hacer(`llegó ${x.nombre}`, () => { let r; for (let i = 0; i < cant; i++) r = C.refuerzo(P(), C.combatiente({ ...x, oculto: ui.oculto })); ui.aviso = `Entró ${x.nombre}. Actúa en la ronda ${r}.`; });
  const y = S.enemigos.find(e => e.nombre === x.nombre && !e.oculto && JSON.stringify(e.n) === JSON.stringify(x.n)); if (y) y.cant = Math.min(20, y.cant + cant); else S.enemigos.push({ ...x, cant, oculto: false });
}
Object.assign(ACC, {
  va: v => cambiar(() => { S.van = S.van.includes(v) ? S.van.filter(x => x !== v) : [...S.van, v]; }),
  sumar: v => { const l = delCatalogo(v); cambiar(() => l.forEach(([x, c]) => sumarEnemigo(x, c))); },
  amano: () => { const n = $('#man-n').value.trim(), v = entero($('#man-v').value); if (!n) return $('#man-n').focus(); if (!v) return $('#man-v').focus();
    cambiar(() => sumarEnemigo({ nombre: B.mayus(n), g: B.generoProbable(n), icono: 'user', tono: 8, n: { vida: v, mana: 0, vel: 10, prec: 10, fue: 4, dano: 6, dist: 0, mag: 0 }, habs: [] }, 1)); },
  arcant: (v, w) => cambiar(() => { const e = S.enemigos[v]; e.cant += +w; if (e.cant < 1) S.enemigos.splice(v, 1); }),
  aroculto: v => cambiar(() => { const e = S.enemigos[v]; if (e.cant > 1 && !e.oculto) { e.cant--; S.enemigos.splice(+v + 1, 0, { ...copia(e), cant: 1, oculto: true }); } else e.oculto = !e.oculto; }),
  empezar: () => hacer('empezar la pelea', () => {
    const g = S.fichas.filter(f => S.van.includes(f.id)).map(f => C.combatiente({ ...f, pj: f.id })); S.enemigos.forEach(e => { for (let i = 0; i < e.cant; i++) g.push(C.combatiente(e)); });
    S.pelea = C.empezar(g); S.enemigos = []; S.resumen = null; ui.q = ''; ui.sel = []; ui.atacar = false; }),
  deshacer, siguiente: () => { ui.atacar = false; ui.sel = []; ui.num = ''; hacer(`turno de ${C.nombre(P(), G(P().turno))}`, () => C.siguiente(P())); },
  sel: v => { ui.sel = ui.sel.includes(v) ? ui.sel.filter(x => x !== v) : [...ui.sel, v]; ui.num = ($('#cuanto') || {}).value || ''; if (ui.sel.length) ui.foco = '#cuanto'; pintar(); },
  nadie: () => { ui.sel = []; ui.num = ''; pintar(); }, dano: () => aplicarNumero(-1), cura: () => aplicarNumero(1),
  menu: (v, w, el) => { ui.num = ($('#cuanto') || {}).value || ui.num; ui.causa = null; ui.menu = ui.menu && ui.menu.k === v && ui.menu.w === w ? null : { k: v, w, r: el.getBoundingClientRect(), nuevo: true }; pintar(); },
  estado: v => { const e = K.estados.find(x => x.nombre === v), ids = ui.sel.slice(); ui.menu = null; ui.sel = []; hacer(`${minus(v)} a ${nombresDe(ids)}`, () => C.efecto(P(), ids, e, e.rondas, causa() || null)); },
  otroestado: () => { const n = $('#eo-n').value.trim(), r = entero($('#eo-r').value), ids = ui.sel.slice(); if (!n) return $('#eo-n').focus(); ui.menu = null; ui.sel = []; hacer(`${minus(n)} a ${nombresDe(ids)}`, () => C.efecto(P(), ids, { nombre: B.mayus(n) }, r || null, causa() || null)); },
  efrondas: (v, w) => { const [id, n] = v.split('|'); hacer(`rondas de ${minus(n)}`, () => { const e = G(id).efectos.find(x => x.nombre === n); e.hasta += +w; Object.keys(e.causas || {}).forEach(k => { if (e.causas[k] != null) e.causas[k] += +w; }); e.dur = Math.max(1, e.dur + +w); if (e.hasta <= P().ronda) { G(id).efectos = G(id).efectos.filter(x => x !== e); ui.menu = null; } }); },
  efquitar: (id, n) => { ui.menu = null; hacer(`quitar ${minus(n)}`, () => { G(id).efectos = G(id).efectos.filter(x => x.nombre !== n); }); },
  ojo: v => hacer(`${G(v).oculto ? 'mostrar' : 'ocultar'} a ${C.nombre(P(), G(v))}`, () => C.ocultar(P(), G(v), !G(v).oculto)),
  ini: (v, w) => { ui.menu = null; hacer('cambio de orden', () => { const pie = P().orden.filter(i => C.enPie(G(i))), i = pie.indexOf(v) + +w; if (i >= 0 && i < pie.length) C.mover(P(), v, P().orden.indexOf(pie[i])); }); },
  darturno: v => { ui.menu = null; hacer(`turno a ${C.nombre(P(), G(v))}`, () => { P().turno = v; P().ataque = null; P().actuaron = P().actuaron.filter(x => x !== v); C.ver(P()); }); },
  lejos: v => { ui.menu = null; hacer('lejos o preparado', () => { G(v).lejos = !G(v).lejos; if (P().ataque) C.evaluar(P()); }); },
  sale: (v, w) => { ui.menu = null; hacer(`${C.nombre(P(), G(v))}: ${{ huyo: 'huyó', rendido: 'se rindió', fuera: 'fuera' }[w]}`, () => C.sale(P(), G(v), w)); },
  vuelve: v => { ui.menu = null; hacer(`volvió ${C.nombre(P(), G(v))}`, () => { const c = G(v); if (c.vida < 1) c.vida = 1; C.sale(P(), c, 'en'); }); },
  bando: v => { ui.menu = null; hacer('cambio de bando', () => { const c = G(v); c.bando = c.bando === 'grupo' ? 'enemigo' : 'grupo'; }); },
  sacar: v => { ui.menu = null; hacer(`sacar a ${C.nombre(P(), G(v))}`, () => { if (P().ataque && [P().ataque.de, P().ataque.a].includes(v)) P().ataque = null; C.sacar(P(), v); }); },
  devolver: () => hacer('devolver la vida del cierre', () => C.devolverCierre(P())),
  muestra: (v, w) => { const c = G(v), [k, x] = w.split(':'); hacer(`qué ven de ${C.nombre(P(), c)}`, () => { c.muestra = { ...C.revelado(c), [k]: k === 'estados' ? !C.revelado(c).estados : x }; }); },
  tomar: () => cambiar(() => C.tomar(P())), descartar: () => cambiar(() => C.descartar(P())),
  cerrarcierre: () => cambiar(() => { P().cierre = null; }),
  veratacar: () => { ui.atacar = !ui.atacar; pintar(); },
  atacar: v => { ui.sel = []; cambiar(() => C.nuevoAtaque(P(), P().turno, v)); },
  hab: i => { const c = G(P().turno), h = c.habs[i]; ui.sel = [];
    if (h.at) return cambiar(() => C.nuevoAtaque(P(), c.id, h.at.tipo || C.mejor(c), { hab: h.nombre, costo: C.usada(P(), c) === h.nombre ? 0 : h.costo || 0, mult: h.at.mult || 1 }));
    hacer(`${h.nombre} (${h.costo} de maná)`, () => { c.mana -= h.costo; C.usar(P(), c, h.nombre); }); },
  objetivo: v => cambiar(() => C.apuntar(P(), v)), noataque: () => { ui.atacar = false; cambiar(() => { if (P().ataque.propio) C.descartar(P()); else P().ataque = null; }); }, retirar: () => cambiar(() => C.tirar(P())),
  crit: () => cambiar(() => { P().ataque.crit = !P().ataque.crit; C.evaluar(P()); }),
  defensa: (v, w) => { if (P().ataque.def === v && !w) return; cambiar(() => C.defender(P(), v)); }, empate: v => cambiar(() => C.empate(P(), v)), interponer: v => { ui.menu = null; cambiar(() => C.interponer(P(), v)); },
  aplicar: v => { const A = P().ataque; ui.atacar = false; hacer(A.res.golpes.some(g => g.n) ? A.res.golpes.filter(g => g.n).map(g => `daño ${g.n} a ${C.nombre(P(), G(g.a))}`).join(' y ') : `ataque de ${C.nombre(P(), G(A.de))}`, () => C.aplicar(P(), v !== 'corta')); },
  panel: v => { ui.panel = v; ui.q = ''; ui.aviso = ''; ui.oculto = false; if (!esCel()) ui.foco = '#q'; pintar(); }, cerrarpanel: () => { ui.panel = null; ui.q = ''; pintar(); }, roculto: () => { ui.oculto = !ui.oculto; pintar(); },
  terminar: () => hacer('terminar la pelea', () => { const p = P(); guardar(); S.resumen = C.resumen(p);
    // lo que dura rondas termina con la pelea; lo que hay que curar queda en la ficha
    p.gente.forEach(c => { if (c.pj) S.fichas.find(f => f.id === c.pj).efectos = c.efectos.filter(e => e.hasta == null && e.nombre !== 'Concentrado'); });
    S.peleas.push(`${C.lista(S.resumen.enemigos.map(e => e.nombre)).slice(0, 60)}, ${plural(S.resumen.rondas, 'ronda')}`); S.pelea = null; }),
  descanso: () => hacer('descanso del grupo', () => { S.fichas.forEach(f => { f.vida = f.n.vida; f.mana = f.n.mana; }); S.resumen.descanso = true; }),
  otra: () => hacer('armar otra pelea', () => { S.resumen = null; }),
});
Object.assign(CAMBIO, {
  causa: v => { ui.causa = v; pintar(); },
  tirada: (v, d) => cambiar(() => { const A = P().ataque, n = entero(v); if (n == null) return; A[d.v] = n; if (d.v === 'vd' && A.def === 'esquivar' && n !== A.vel) A.emp = null; C.evaluar(P()); }),
  golpe: (v, d) => cambiar(() => { const n = entero(v); if (n != null && P().ataque && P().ataque.res) P().ataque.res.golpes[d.v].n = n; }),
  alias: (v, d) => { if (G(d.v) && v.trim() !== G(d.v).alias) hacer('nombre para los jugadores', () => C.alias(P(), G(d.v), v)); },
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; const t = document.createElement('div'); t.innerHTML = catalogo(); $('#cat').innerHTML = $('#cat', t).innerHTML; }
  if (e.target.id === 'cuanto') { const l = e.target.value.replace(/\D/g, '').slice(0, 4); if (l !== e.target.value) e.target.value = l; ui.num = l; }
});

/* ---------- Teclado del GM ---------- */
document.addEventListener('keydown', e => {
  if (S.ver === 'jug' || e.altKey || e.target.closest('#jug,.ctl')) return;
  const t = e.target, k = e.key.toLowerCase(), cuanto = t.id === 'cuanto', escribe = t.matches('input:not([type=checkbox]),select,textarea');
  const ir = f => { e.preventDefault(); f(); };
  if (e.key === 'Escape') { if (ui.menu) { ui.menu = null; return pintar(); } if (ui.panel) return ACC.cerrarpanel(); if (escribe && !cuanto) return t.blur(); if (P() && P().ataque) return ACC.noataque(); if (ui.sel.length) return ACC.nadie(); return; }
  if (e.key === 'Enter' && cuanto) return ir(() => aplicarNumero(e.shiftKey ? 1 : -1));
  if (e.key === 'Enter' && t.id === 'q') return ir(() => { const b = $('#cat .en'); if (b && ui.q.trim()) ACC.sumar(b.dataset.v); });
  if (e.key === 'Enter' && ['man-n', 'man-v'].includes(t.id)) return ir(ACC.amano);
  if (e.key === 'Enter' && ['eo-n', 'eo-r'].includes(t.id)) return ir(ACC.otroestado);
  if (t.closest('.menu') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return ir(() => { const l = $$('.menu button,.menu input'), i = l.indexOf(t); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); });
  if ((e.ctrlKey || e.metaKey) && k === 'z' && (!escribe || cuanto)) return ir(deshacer);
  if (e.ctrlKey || e.metaKey || (escribe && !cuanto) || ui.menu || ui.panel || !P()) return;
  if (k === 'n') return ir(ACC.siguiente); if (k === 'z') return ir(deshacer);
  if (k === 'd' && ui.sel.length) return ir(() => aplicarNumero(-1)); if (k === 'c' && ui.sel.length) return ir(() => aplicarNumero(1));
  if (k === 'a' && !P().ataque) { const a = C.mejor(G(P().turno)); if (a) return ir(() => ACC.atacar(a)); }
  if (/^[1-9]$/.test(k) && !cuanto) { const c = P().orden.map(G).filter(C.enPie)[k - 1]; if (c) return ir(() => ACC.sel(c.id)); }
});

/* ---------- Arrastrar para cambiar el orden ---------- */
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-grip]'); if (!g) return; e.preventDefault();
  const id = g.dataset.grip, fs = $$('#gm .fi:not(.fu)'), yo = fs.find(f => f.dataset.id === id), y0 = e.clientY, otros = fs.filter(f => f !== yo); let destino = null;
  yo.classList.add('arr');
  const mueve = ev => { yo.style.transform = `translateY(${ev.clientY - y0}px)`; const i = otros.findIndex(f => { const r = f.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); destino = i < 0 ? otros.length : i; fs.forEach(f => f.classList.remove('antes', 'despues')); if (otros[destino]) otros[destino].classList.add('antes'); else otros[otros.length - 1].classList.add('despues'); };
  const suelta = () => { document.removeEventListener('pointermove', mueve); document.removeEventListener('pointerup', suelta); document.removeEventListener('pointercancel', suelta);
    if (destino == null || destino === fs.indexOf(yo)) return luego(pintar);
    luego(() => hacer('cambio de orden', () => { const sin = P().orden.filter(x => x !== id), ref = otros[destino]; C.mover(P(), id, ref ? sin.indexOf(ref.dataset.id) : sin.indexOf(otros[otros.length - 1].dataset.id) + 1); })); };
  document.addEventListener('pointermove', mueve); document.addEventListener('pointerup', suelta); document.addEventListener('pointercancel', suelta);
});
