'use strict';
/* Controles de la prueba y arranque. ?ver=gm|jug|dos y ?pj=nira abren directo una pantalla */
const q0 = new URLSearchParams(location.search); if (['gm', 'jug', 'dos'].includes(q0.get('ver'))) S.ver = q0.get('ver'); if (K.fichas.some(f => f.id === q0.get('pj'))) S.pj = q0.get('pj');
$('#pj').innerHTML = K.fichas.map(f => `<option value="${f.id}">${f.nombre}</option>`).join(''); $('#pj').value = S.pj;
$('#pj').onchange = e => { S.pj = e.target.value; guardar(); pintar(); };
$$('[data-ver]').forEach(b => b.onclick = () => { S.ver = b.dataset.ver; ui.menu = null; guardar(); pintar(); });
let clics = 0;
$('#gm').addEventListener('click', e => { if (e.isTrusted && e.detail) $('#clics').textContent = ++clics; }, true);
$('#clics0').onclick = () => { clics = 0; $('#clics').textContent = 0; };
$('#reset').onclick = () => { const h = S.hist.concat({ que: 'empezar de nuevo', foto: foto() }).slice(-40), { ver, pj } = S; S = { ...deCero(), ver, pj, hist: h }; ui.sel = []; guardar(); pintar(); };
let ancho = innerWidth; addEventListener('resize', () => { if (innerWidth !== ancho) { ancho = innerWidth; pintar(); } });
pintar();
