/* =====================================================================
   GALERÍA: la portada del Bestiario. Tarjetas de especies y de combinaciones.
   Los filtros viven en ui.gal, así al volver del armador siguen como estaban.
   ===================================================================== */
'use strict';
const esMia = (k, x) => !!x.mia || !de(F[LISTA[k]], x.id);
const iconoDe = (k, x) => x.icono || (F.iconos[k] || {})[x.id] || (k === 'especie' ? (de(S.tipos, x.tipo) || {}).icono : null) || { especie: 'paw-print', mod: 'sliders-horizontal', pieza: 'sword', material: 'diamond', hab: 'sparkle', tipo: 'tag', grupo: 'sliders-horizontal' }[k];
const tonoTipo = t => t ? t.tono || F.tonos[t.id] || 1 + S.tipos.indexOf(t) % 8 : 8;
const tonoDe = e => tonoTipo(e && de(S.tipos, e.tipo));
const sola = e => M.dificultad(S, [{ receta: { ...M.recetaVacia(), esp: e.id }, cant: 1 }]);
const ataque = n => Math.max(n.dano || 0, n.dist || 0, n.mag || 0);
/* imagen si tiene; si no, el ícono sobre el color de su tipo */
const tapa = e => `<span class="tapa" style="--tono:var(--tono-${tonoDe(e)})">${e && e.img ? `<img src="${esc(e.img)}" alt="" loading="lazy">` : ic(e ? iconoDe('especie', e) : 'question')}</span>`;

function tarjeta(e) {
  const d = sola(e), t = de(S.tipos, e.tipo);
  return `<article class="tj"><button class="tj-b" data-a="esp" data-v="${e.id}">${tapa(e)}<span class="tj-t"><b>${esc(e.nombre)}</b><small>${esc(t ? t.nombre : 'Sin tipo')}</small><small class="tj-n num">Vida ${num(e.n.vida)} · Ataque ${num(ataque(e.n))}</small></span></button>${difChip(d)}<button class="ib fav" data-a="fav" data-v="${e.id}" aria-pressed="${!!e.fav}" aria-label="Favorita: ${esc(e.nombre)}" title="${e.fav ? 'Sacar de favoritas' : 'Marcar como favorita'}"><i class="${e.fav ? 'ph-fill' : 'ph'} ph-star" aria-hidden="true"></i></button><button class="ib tj-m" data-a="menu" data-v="pz" data-w="especie|${e.id}" aria-haspopup="menu" aria-label="Más opciones de ${esc(e.nombre)}">${ic('dots-three')}</button></article>`;
}
const coincide = (e, q, leida) => { const t = de(S.tipos, e.tipo); return leida === e.id || M.sinTildes(e.nombre).includes(q) || (q.length > 2 && !!t && M.sinTildes(t.nombre).startsWith(q)); };
function filtradas(sinDif) {
  const g = ui.gal, q = M.sinTildes(ui.q.trim()), leida = q && M.leer(S, q).receta.esp;
  const l = S.especies.filter(e => !e.oculto && (!g.tipo || (g.tipo === '-' ? !de(S.tipos, e.tipo) : e.tipo === g.tipo)) && (!g.fav || e.fav) && (!g.de || (g.de === 'mias') === esMia('especie', e)) && (!q || coincide(e, q, leida)) && (sinDif || !g.dif || sola(e).id === g.dif));
  const nom = (a, b) => a.nombre.localeCompare(b.nombre, 'es'), uso = e => (S.uso || {})[e.id] || 0;
  return l.sort(g.orden === 'dif' ? (a, b) => sola(a).perdida - sola(b).perdida || nom(a, b) : g.orden === 'uso' ? (a, b) => uso(b) - uso(a) || nom(a, b) : nom);
}
const hayFiltro = () => { const g = ui.gal; return !!(g.tipo || g.dif || g.fav || g.de || ui.q.trim()); };
const DIF = [['facil', 'Fácil'], ['pareja', 'Pareja'], ['dificil', 'Difícil'], ['mortal', 'Mortal']];
function filtros() {
  const g = ui.gal, base = filtradas(true), n = k => base.filter(e => sola(e).id === k).length;
  const s = (v, l, ops) => `<select class="fs ${v !== 'orden' && g[v] ? 'on' : ''}" id="f-${v}" data-in="gal" data-v="${v}" aria-label="${l}">${ops.map(([k, t]) => `<option value="${k}" ${g[v] === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const c = (v, t, i) => `<button class="pz" data-a="gtipo" data-v="${v}" aria-pressed="${g.tipo === v}">${i ? ic(i) : ''}${esc(t)}</button>`;
  return `<div class="filt" data-scrollx="filt" role="group" aria-label="Filtros">${c('', 'Todas')}${S.tipos.map(t => c(t.id, t.nombre, t.icono || 'tag')).join('')}${S.especies.some(e => !de(S.tipos, e.tipo)) ? c('-', 'Sin tipo') : ''}<span class="fsep"></span><button class="pz" data-a="gfav" data-v="" aria-pressed="${g.fav}">${ic('star')}Favoritas</button>${s('dif', 'Dificultad', [['', 'Dificultad'], ...DIF.map(([k, l]) => [k, `${l} (${n(k)})`])])}${s('de', 'De quién', [['', 'Mías y de fábrica'], ['mias', 'Mías'], ['fabrica', 'De fábrica']])}${s('orden', 'Orden', [['nombre', 'Por nombre'], ['dif', 'Por dificultad'], ['uso', 'Últimas usadas']])}</div>`;
}
function grilla() {
  const l = filtradas(), f = hayFiltro();
  const nada = ui.gal.dif && filtradas(true).length ? `Contra ${plural(S.mesa.n, 'personaje')}, ninguna llega sola a esa dificultad. Sumale Jefe o poné varias.` : ui.gal.fav ? 'Todavía no hay favoritas acá. Se marcan con la estrella de cada tarjeta.' : 'Ninguna especie coincide.';
  return `${f ? `<div class="fcta" role="status"><span>${l.length ? plural(l.length, 'especie') : nada}</span><button class="btn sm quiet" data-a="glimpiar">${ic('x')}Limpiar filtros</button></div>` : ''}<div class="gal">${l.map(tarjeta).join('')}<button class="tj nueva" data-a="crear" data-v="especie">${ic('plus')}<b>Crear especie</b></button></div>`;
}
/* lo que quedó a medio armar: no se pierde al volver a la galería */
function sigue() {
  const r = R(), G = S.grupo.items, tg = G.reduce((s, i) => s + i.cant, 0), algo = de(S.especies, r.esp) && (r.mods.length || r.equipo.length || r.habs.length || Object.keys(r.ajustes).length);
  if (!algo && !tg) return '';
  return `<div class="sigue">${algo ? `<p><b>${esc(M.nombreDe(S, r))}</b><small>A medio armar. Si elegís otra criatura, conserva lo puesto.</small></p><button class="btn sm" data-a="seguir" data-v="criatura">Seguir</button><button class="btn sm quiet" data-a="limpiar">Empezar de nuevo</button>` : `<p><b>${esc(S.grupo.nombre || 'Grupo sin nombre')}</b><small>${plural(tg, 'criatura')} en el grupo. Elegí otra para sumarla.</small></p><button class="btn sm" data-a="seguir" data-v="grupo">Ver el grupo</button>`}</div>`;
}
const vGaleria = () => `${buscador()}${filtros()}<div class="hojas panel galp" data-scroll="gal">${sigue()}<div id="grilla">${grilla()}</div></div>`;

/* ---------- Combinaciones y grupos como tarjetas ---------- */
function tarjetaGu(k, x) {
  const esC = k === 'c', c = esC && M.calcular(S, x.receta), t = esC ? M.nombreDe(S, x.receta) : x.nombre;
  const d = esC ? c && M.dificultad(S, [{ receta: x.receta, cant: 1 }]) : M.dificultad(S, x.items);
  const tp = esC ? tapa(c && c.especie) : `<span class="tapas">${x.items.slice(0, 3).map(i => `<span class="tp">${tapa(de(S.especies, i.receta.esp))}<i class="num">×${i.cant}</i></span>`).join('')}</span>`;
  const s = esC ? piezasTxt(x.receta) : x.items.map(i => i.cant + ' × ' + M.nombreDe(S, i.receta)).join(' + ');
  return `<article class="tj"><button class="tj-b" data-a="abrir" data-v="${k}" data-w="${x.id}">${tp}<span class="tj-t"><b>${esc(t)}</b><small class="dos ${esC && !c ? 'roto' : ''}">${esc(s)}</small></span></button>${d ? difChip(d) : ''}<button class="ib tj-m" data-a="menu" data-v="gu" data-w="${k}|${x.id}" aria-haspopup="menu" aria-label="Más opciones de ${esc(t)}">${ic('dots-three')}</button></article>`;
}

/* ---------- Acciones ---------- */
const verGal = () => { const p = $('[data-scroll=gal]'); if (p) p.scrollTop = 0; pintar(); };
Object.assign(ACC, {
  gtipo: v => { ui.gal.tipo = v; verGal(); },
  gfav: () => { ui.gal.fav = !ui.gal.fav; verGal(); },
  glimpiar: () => { Object.assign(ui.gal, { tipo: '', dif: '', fav: false, de: '', q: '' }); ui.q = ''; verGal(); $('#q').focus({ preventScroll: true }); },
  fav: v => { const e = de(S.especies, v); e.fav = !e.fav; cambio(); },
  seguir: v => { ui.res = v; ui.q = ''; location.hash = '#/armar'; if (esCel() && v === 'grupo') setTimeout(() => { ui.hoja = true; pintar(); }, 0); },
  gulista: () => { S.guLista = !S.guLista; cambio(); },
});
