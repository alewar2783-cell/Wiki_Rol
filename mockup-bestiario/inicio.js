'use strict';
/* Controles de la prueba y arranque */
$$('[data-dev]').forEach(b => b.onclick = () => { $('#stage').classList.toggle('phone', b.dataset.dev === 'phone'); $$('[data-dev]').forEach(x => x.setAttribute('aria-pressed', x === b)); ui.menu = null; pintar(); });
let clics = 0;
$('#app').addEventListener('click', () => { $('#clics').textContent = ++clics; }, true);
$('#clics0').onclick = () => { clics = 0; $('#clics').textContent = 0; };
$('#reset').onclick = () => { ui.dlg = { k: 'reset' }; pintar(); };
pintar();
