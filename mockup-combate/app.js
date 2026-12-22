/* =====================================================================
   ARMAZÓN: estado guardado, deshacer, dibujo de las dos pantallas y eventos.
   Todo botón lleva data-a (acción) y data-v / data-w (sobre qué).
   ===================================================================== */
'use strict';
const F = window.FABRICA, B = window.MOTOR, K = window.COMBATE_DATOS, R = window.REGLAS, C = window.COMBATE;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<i class="ph ph-${n} ${c}" aria-hidden="true"></i>`;
const copia = x => JSON.parse(JSON.stringify(x)), plural = (n, s, p) => n + ' ' + (n === 1 ? s : p || s + 's');
const minus = B.minus, pegar = t => esc(t).replace(/ (\d+)$/, '&nbsp;$1'); // el número no queda solo en otro renglón

/* ---------- Estado: S se guarda en el navegador; ui es lo de este momento ---------- */
const LLAVE = 'wiki-rol-mockup-combate-1';
const deCero = () => ({ fichas: copia(K.fichas).map(f => ({ ...f, vida: f.n.vida, mana: f.n.mana, efectos: [] })), van: K.fichas.map(f => f.id), enemigos: [], pelea: null, resumen: null, peleas: [], hist: [], ver: 'dos', pj: 'nira', v2: true });
let S = deCero();
const leerGuardado = () => { try { const t = localStorage.getItem(LLAVE); if (!t) return; const x = JSON.parse(t); if (!x.v2) { x.v2 = true; x.hist = []; if (x.pelea) x.pelea.avisos = []; } S = { ...deCero(), ...x }; } catch (e) { } };
leerGuardado();
const P = () => S.pelea, G = id => C.de(P(), id);
const guardar = () => {
  if (S.pelea) S.pelea.gente.forEach(c => { if (!c.pj) return; const f = S.fichas.find(x => x.id === c.pj); f.vida = c.vida; f.mana = c.mana; });
  try { localStorage.setItem(LLAVE, JSON.stringify(S)); } catch (e) { }
};
/* otra pestaña abierta (por ejemplo, el celular del jugador) se entera al momento */
window.addEventListener('storage', e => { if (e.key !== LLAVE || !e.newValue) return; const { ver, pj } = S; leerGuardado(); S.ver = ver; S.pj = pj; ui.sel = []; pintar(); });
const ui = { sel: [], menu: null, panel: null, q: '', oculto: false, atacar: false, hist: [], num: '', causa: null, jat: null };

/* ---------- Deshacer: guarda cómo estaba todo antes de cada cambio ---------- */
const foto = () => JSON.stringify({ fichas: S.fichas, van: S.van, enemigos: S.enemigos, pelea: S.pelea, resumen: S.resumen, peleas: S.peleas });
function hacer(que, fn) {
  S.hist.push({ que, foto: foto() }); if (S.hist.length > 40) S.hist.shift();
  const r = fn(); guardar(); pintar(); return r;
}
function deshacer() { const h = S.hist.pop(); if (!h) return; const p = S.pelea && S.pelea.propuesta; Object.assign(S, JSON.parse(h.foto));
  // lo que un jugador mandó mientras tanto no se pierde
  if (p && S.pelea && !S.pelea.propuesta && !(S.pelea.ataque && S.pelea.ataque.propio)) { const u = S.pelea.vistos[S.pelea.vistos.length - 1]; if (u && G(u.id) && G(u.id).pj === p.pj) S.pelea.propuesta = p; }
  ui.sel = []; ui.menu = null; guardar(); pintar(); }
/* cambios que no hace falta deshacer (elegir la defensa, tirar otra vez) */
const cambiar = fn => { fn(); guardar(); pintar(); };

/* ---------- Dibujo ---------- */
const llave = el => el && el !== document.body ? el.id ? '#' + CSS.escape(el.id) : el.dataset && el.dataset.a ? `[data-a="${el.dataset.a}"][data-v="${CSS.escape(el.dataset.v || '')}"]` + (el.dataset.w != null ? `[data-w="${CSS.escape(el.dataset.w)}"]` : '') : null : null;
let apretado = false; const espera = [];
document.addEventListener('pointerdown', () => { apretado = true; }, true);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { apretado = false; setTimeout(() => espera.splice(0).forEach(f => f()), 0); }, true));
const luego = f => setTimeout(() => apretado ? espera.push(f) : f(), 0);
const esCel = () => $('#gm').clientWidth <= 760;
const veDos = () => S.ver === 'dos' && innerWidth > 760;
const topMundo = (extra = '') => `<header class="top"><button class="ptab mundo" data-a="fuera"><span class="mk"></span><span>${K.mundo}</span>${ic('caret-down')}</button>${extra}</header>`;
const navCel = act => `<nav class="mobnav panel solid" aria-label="Apartados">${[['house-simple', 'Inicio'], ['book-open-text', 'Wiki'], ['users-three', 'Personajes'], ['sword', 'Combate'], ['dots-three-outline', 'Más']].map(([i, l]) => `<button data-a="fuera" ${l === act ? 'aria-current="page"' : ''}>${ic(i)}${l}</button>`).join('')}</nav>`;
function pintar() {
  const ac = document.activeElement, raiz = ac && ac.closest('.app'), f = llave(ac), s0 = ac && ac.selectionStart, s1 = ac && ac.selectionEnd, sc = {};
  $$('[data-scroll]').forEach(e => sc[e.dataset.scroll] = e.scrollTop);
  $('#stage').className = 'stage ' + (veDos() ? 'dos' : S.ver === 'jug' ? 'jug' : 'gm');
  $('#gm').hidden = S.ver === 'jug'; $('#jug').hidden = S.ver !== 'jug' && !veDos();
  pintarGM($('#gm')); pintarJugador($('#jug'));
  $$('[data-scroll]').forEach(e => { if (sc[e.dataset.scroll] != null) e.scrollTop = sc[e.dataset.scroll]; });
  $$('[data-ver]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ver === (veDos() ? 'dos' : S.ver === 'jug' ? 'jug' : 'gm')));
  $('#quien').hidden = S.ver === 'gm' || (S.ver === 'dos' && !veDos());
  if (ui.foco) { const e = $(ui.foco); ui.foco = null; if (e) { e.focus({ preventScroll: true }); if (e.select) e.select(); return; } }
  const el = f && raiz && raiz.isConnected ? $(f, raiz) : null;
  if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) try { el.setSelectionRange(s0, s1); } catch (e) { } }
}

/* ---------- Eventos ---------- */
const ACC = { fuera: () => { } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (ui.menu && !e.target.closest('.menu') && !(b && b.dataset.a === 'menu')) { ui.menu = null; if (!b) return pintar(); }
  if (b && !b.disabled && ACC[b.dataset.a]) ACC[b.dataset.a](b.dataset.v, b.dataset.w, b, e);
});
const CAMBIO = {};
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.in; if (k && CAMBIO[k]) { const v = e.target.value, d = { ...e.target.dataset }; luego(() => CAMBIO[k](v, d)); } });
const entero = t => { const m = String(t).match(/\d+/); return m ? Math.min(9999, +m[0]) : null; };
