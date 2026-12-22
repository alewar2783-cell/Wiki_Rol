/* =====================================================================
   REGLAS DE ROLLEANDOU para un ataque. Salen de
   docs/superpowers/specs/2026-11-19-simulador-combate-design.md y dan lo mismo
   que src/engines/combat/rolleandou/defenses.ts. No toca la pantalla ni la pelea.
   ===================================================================== */
(function (raiz) {
'use strict';
const num = v => String(Math.round(v * 100) / 100).replace('.', ',');
const redondear = v => Math.max(0, Math.floor(v + 0.5 + 1e-9)); // el 0,5 sube
const reaccion = velMax => 2 * velMax;
const superaReaccion = (vel, velMax) => vel > reaccion(velMax);

const TIPOS = {
  arma: { nombre: 'Cuerpo a cuerpo', vel: 'vel', dan: 'dano', icono: 'sword' },
  mano: { nombre: 'Desarmado', vel: 'vel', dan: 'fue', icono: 'hand-fist' },
  dist: { nombre: 'A distancia', vel: 'prec', dan: 'dist', icono: 'crosshair' },
  mag: { nombre: 'Mágico', vel: 'vel', dan: 'mag', icono: 'magic-wand' },
};
const DEFENSAS = {
  esquivar: { nombre: 'Esquivar', icono: 'wind', ayuda: 'Velocidad contra velocidad. Todo o nada.' },
  bloquear: { nombre: 'Bloquear', icono: 'shield', ayuda: 'Tu daño contra el suyo. Frena una parte.' },
  desviar: { nombre: 'Desviar', icono: 'arrows-split', ayuda: 'Velocidad y daño. Si ganás las dos, le pegás gratis.' },
  contra: { nombre: 'Contraatacar', icono: 'sword', ayuda: 'Recibís el golpe y devolvés uno.' },
};

/* Cada una devuelve { caso, dano (sin redondear), a: 'def' | 'atk', motivo } */
function esquivar(vd, va, d) {
  if (vd > va) return { caso: 'evita', dano: 0, motivo: `Esquiva: ${num(vd)} de velocidad contra ${num(va)}.` };
  if (vd < va) return { caso: 'recibe', dano: d, motivo: `No llega a esquivar: ${num(vd)} de velocidad contra ${num(va)}. Entra todo.` };
  return { caso: 'empate', dano: 0, motivo: `Empatan en velocidad (${num(vd)}): se golpean los dos.` };
}
function bloquear(dd, da) {
  if (dd > da) return { caso: 'frena', dano: 0, motivo: `Bloquea todo: ${num(dd)} contra ${num(da)} de daño.` };
  if (dd === da) return { caso: 'empate', dano: .15 * da, motivo: `Empatan en daño (${num(da)}): entra el 15 %.` };
  return { caso: 'parte', dano: .85 * (da - dd), motivo: `Bloquea una parte: 85 % de (${num(da)} − ${num(dd)}) = ${num(.85 * (da - dd))}.` };
}
function desviar(vd, dd, va, da) {
  const v = Math.sign(vd - va), d = Math.sign(dd - da), t = `velocidad ${num(vd)} contra ${num(va)}, daño ${num(dd)} contra ${num(da)}`;
  if (v < 0 && d < 0) return { caso: 'desprotegido', dano: da, a: 'def', motivo: `Pierde las dos (${t}): entra todo y queda desprotegido.` };
  if (v > 0 && d > 0) return { caso: 'evita', dano: 0, motivo: `Gana las dos (${t}): lo evita y pega gratis.` };
  if (!v && !d) return { caso: 'vueltas', dano: 0, motivo: `Empatan en las dos (${t}): se pegan los dos.` };
  const s = v < 0 ? 'v' : d < 0 ? 'd' : v !== 0 ? 'v' : 'd', r = s === 'v' ? v : d;
  const x = s === 'v' ? vd : dd, y = s === 'v' ? va : da, mayor = Math.max(x, y), a = r < 0 ? 'def' : 'atk', base = a === 'def' ? da : dd;
  const parte = mayor ? Math.abs(x - y) / mayor : 0;
  return { caso: 'parte', a, dano: Math.min(base, parte * base), motivo: `Desvía a medias (${t}): ${num(Math.round(parte * 100))} % de ${num(base)}.` };
}
const contraPrimero = (vc, va) => vc >= 1.7 * va;

const R = { num, redondear, reaccion, superaReaccion, TIPOS, DEFENSAS, esquivar, bloquear, desviar, contraPrimero };
raiz.REGLAS = R; if (typeof module !== 'undefined') module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
