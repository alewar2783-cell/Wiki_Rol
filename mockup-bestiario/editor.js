/* =====================================================================
   FORMULARIOS para crear y editar cada pieza. d = borrador.
   Con nombre (y tipo o grupo) alcanza: el resto arranca con algo razonable.
   ===================================================================== */
'use strict';
const VACIO = {
  especie: () => ({ nombre: '', g: null, tipo: (de(S.especies, R().esp) || S.tipos[0] || {}).tipo || (S.tipos[0] || {}).id || '', n: { ...F.puntos[1].n }, habs: [], pelea: '', botin: '', _punto: 'normal' }),
  mod: () => ({ nombre: '', f: null, grupo: (S.grupos.find(g => g.id === 'rasgos') || S.grupos[0] || {}).id || '', cambios: [['vida', '*', 1.5]], hab: '', regla: '', antes: false }),
  pieza: () => ({ nombre: '', cambios: [['dano', '+', 4]] }),
  material: () => ({ nombre: '', factor: 1.5, cambios: [] }),
  hab: () => ({ nombre: '', texto: '' }),
  tipo: () => ({ nombre: '' }),
  grupo: () => ({ nombre: '', uno: true }),
};
function abrirEditor(kind, id, pre = {}, poner = false) {
  if (ui.menu) volver = ui.menu.f; // al cerrar, el foco vuelve al botón que abrió el menú
  $('#toasts').replaceChildren(); ui.menu = null; ui.busq = false; ui.q = ''; ui.gal.q = '';
  const d = id ? copia(de(S[LISTA[kind]], id)) : { ...VACIO[kind](), ...Object.fromEntries(Object.entries(pre).filter(([, v]) => v !== undefined)) };
  ui.ed = { kind, id, d, poner, err: '', prev: R().esp || (S.especies[0] || {}).id, ini: JSON.stringify(d) };
  pintar();
}
const sel = (id, ed, ops, val, nuevo) => `<select class="select" id="${id}" data-ed="${ed}">${ops.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}${nuevo ? `<option value="+" ${val === '+' ? 'selected' : ''}>${nuevo}</option>` : ''}</select>`;
const campo = (l, c, h = '') => `<div class="field"><span class="flab">${l}</span>${c}${h ? `<span class="help">${h}</span>` : ''}</div>`;
const txt = (id, ed, v, l, ph = '', foco) => `<input class="input" id="${id}" data-ed="${ed}" aria-label="${l}" placeholder="${esc(ph)}" value="${esc(v)}" ${foco ? 'data-foco' : ''} autocomplete="off">`;

function renglones(d, soloSuma) {
  return `<div class="field"><span class="flab">Qué cambia</span>${d.cambios.map(([k, op, v], i) => `<div class="rg">${sel('rk' + i, 'ck|' + i, NUM.map(n => [n.k, n.n]), k).replace('<select', '<select aria-label="Qué número"')}${soloSuma ? '' : sel('ro' + i, 'co|' + i, [['*', 'por'], ['+', 'más'], ['=', 'queda en']], op).replace('<select', '<select aria-label="Cómo cambia"')}<input class="input num" id="rv${i}" data-ed="cv|${i}" inputmode="text" aria-label="Cuánto" value="${num(v)}"><button class="ib" data-a="edquitar" data-v="${i}" aria-label="Quitar renglón">${ic('x')}</button></div>`).join('')}<button class="btn sm quiet izqd" data-a="edrenglon">${ic('plus')}Sumar un cambio</button>${soloSuma ? '' : '<span class="help">Para restar, poné «más» y un número negativo, como −2.</span>'}</div>`;
}
function editorHTML() {
  const E = ui.ed, d = E.d, k = E.kind, nuevo = !E.id; let b = '';
  const seg = (a, b2) => nuevo ? `<div class="seg full">${[a, b2].map(([v, l]) => `<button data-a="edclase" data-v="${v}" aria-pressed="${k === v}">${l}</button>`).join('')}</div>` : '';
  if (k === 'pieza' || k === 'material') b += seg(['pieza', 'Pieza'], ['material', 'Material']);
  if (k === 'tipo' || k === 'grupo') b += seg(['tipo', 'Tipo de criatura'], ['grupo', 'Grupo de modificadores']);
  const ph = { especie: 'Basilisco', mod: 'De cristal', pieza: 'Lanza', material: 'Obsidiana', hab: 'Saltar lejos', tipo: 'Plantas', grupo: 'Oficio' }[k];
  b += campo('Nombre', txt('e-nom', 'nombre', d.nombre, 'Nombre', 'Por ejemplo: ' + ph, 1) + `<span class="err" id="e-err" role="alert">${esc(E.err)}</span>`);
  if (k === 'especie') {
    b += campo('Tipo', sel('e-tipo', 'tipo', [...S.tipos.map(t => [t.id, t.nombre]), ...(de(S.tipos, d.tipo) || d.tipo === '+' ? [] : [['', 'Sin tipo']])], d.tipo, 'Crear un tipo…') + (d.tipo === '+' ? txt('e-tipon', '_tipo', d._tipo || '', 'Nombre del tipo nuevo', 'Nombre del tipo nuevo') : ''));
    if (nuevo && !E.fija) b += campo('Partir de', `<div class="seg full">${F.puntos.map(p => `<button data-a="edpunto" data-v="${p.id}" aria-pressed="${d._punto === p.id}">${p.nombre}</button>`).join('')}</div>` + sel('e-copia', '_copia', [['', 'o copiar de otra especie…'], ...S.especies.map(e => [e.id, e.nombre])], d._copia || ''));
    b += campo('Imagen', `<div class="imgf">${tapa({ ...d, id: E.id || '' })}<label class="btn sm">${ic('image')}${d.img ? 'Cambiar' : 'Elegir'}<input type="file" accept="image/*" id="e-img" class="oculto"></label>${d.img ? '<button type="button" class="btn sm quiet" data-a="edsinimg">Quitar</button>' : ''}</div>`, 'Se achica sola. Sin imagen, lleva el ícono de su tipo.');
    b += campo('Números', `<div class="ng">${NUM.map(n => `<label><span>${n.n}</span><input class="input num" id="en-${n.k}" data-ed="n|${n.k}" inputmode="decimal" value="${num(d.n[n.k] || 0)}"></label>`).join('')}</div>`);
    b += campo('Habilidades propias', `${d.habs.length ? `<div class="chips">${d.habs.map(h => `<button class="pz" data-a="edhab" data-v="${h}" aria-label="Quitar ${esc((de(S.habs, h) || {}).nombre)}">${esc((de(S.habs, h) || {}).nombre)}${ic('x')}</button>`).join('')}</div>` : ''}${sel('e-hab', '_hab', [['', 'Sumar una…'], ...S.habs.filter(h => !d.habs.includes(h.id)).map(h => [h.id, h.nombre])], d._hab || '', 'Crear una habilidad…')}${d._hab === '+' ? `<div class="rg2">${txt('e-habn', '_habn', d._habn || '', 'Nombre de la habilidad nueva', 'Nombre de la habilidad nueva')}<button class="btn" data-a="edhabn">Sumar</button></div>` : ''}`, d.habs.length > 3 ? 'Con 1 a 3 alcanza: con más cuesta dirigirla.' : '');
    b += `<details class="mas" ${E.mas ? 'open' : ''}><summary>Cómo pelea, botín y género del nombre</summary><div class="stack">${campo('Cómo pelea', txt('e-pel', 'pelea', d.pelea || '', 'Cómo pelea', 'Una línea'))}${campo('Botín', txt('e-bot', 'botin', d.botin || '', 'Botín', 'Una línea'))}${campo('Género del nombre', `<div class="seg full">${[['m', 'El (acorazado)'], ['f', 'La (acorazada)']].map(([v, l]) => `<button data-a="edgen" data-v="${v}" aria-pressed="${(d.g || M.generoProbable(d.nombre)) === v}">${l}</button>`).join('')}</div>`, 'Se adivina por la última letra.')}</div></details>`;
  }
  if (k === 'mod') {
    b += campo('Grupo', sel('e-gru', 'grupo', [...S.grupos.map(g => [g.id, g.nombre + (g.uno ? '' : ' (los que quieras)')]), ...(de(S.grupos, d.grupo) || d.grupo === '+' ? [] : [['', 'Sin grupo']])], d.grupo, 'Crear un grupo…') + (d.grupo === '+' ? txt('e-grun', '_grupo', d._grupo || '', 'Nombre del grupo nuevo', 'Nombre del grupo nuevo') + `<label class="check"><input type="checkbox" id="e-uno" data-ed="_uno" ${d._uno ? 'checked' : ''}>Se elige uno solo</label>` : ''));
    b += renglones(d);
    b += `<div class="prev" id="e-prev"></div>`;
    b += `<details class="mas" ${E.mas || d.hab || d.regla ? 'open' : ''}><summary>Habilidad, regla y cómo se lee en el nombre</summary><div class="stack">${campo('Suma una habilidad', sel('e-mh', 'hab', [['', 'Ninguna'], ...S.habs.map(h => [h.id, h.nombre])], d.hab || '', 'Crear una habilidad…') + (d.hab === '+' ? txt('e-mhn', '_habn', d._habn || '', 'Nombre de la habilidad nueva', 'Nombre de la habilidad nueva') : ''))}${campo('Regla especial', txt('e-reg', 'regla', d.regla || '', 'Regla especial', 'Una línea que se ve en el resultado'))}${campo('En femenino', txt('e-fem', 'f', d.f || M.femenino(d.nombre), 'Cómo se lee en femenino'), 'Para que diga «araña acorazada».')}<label class="check"><input type="checkbox" id="e-ant" data-ed="antes" ${d.antes ? 'checked' : ''}>Va adelante, como en «Jefe esqueleto»</label></div></details>`;
  }
  if (k === 'pieza') b += renglones(d, true) + '<div class="prev" id="e-prev"></div>';
  if (k === 'material') b += campo('Multiplica lo bueno de la pieza por', `<input class="input num" id="e-fac" data-ed="factor" inputmode="decimal" aria-label="Multiplicador" value="${num(d.factor)}">`) + (d.cambios.length ? renglones(d, true) : `<button class="btn sm quiet izqd" data-a="edrenglon">${ic('plus')}Sumar algo propio del material</button>`) + campo('Regla especial', txt('e-reg', 'regla', d.regla || '', 'Regla especial', 'Una línea, si hace falta')) + '<div class="prev" id="e-prev"></div>';
  if (k === 'tipo') b += campo('Color de sus tarjetas', `<div class="chips">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button type="button" class="tono" style="--tono:var(--tono-${n})" data-a="edtono" data-v="${n}" aria-pressed="${(d.tono || F.tonos[E.id] || 1 + S.tipos.length % 8) === n}" aria-label="Color ${n}"></button>`).join('')}</div>`);
  if (k === 'hab') b += campo('Qué hace', `<textarea class="textarea" id="e-tex" data-ed="texto" aria-label="Qué hace" placeholder="Una o dos líneas. Se puede completar después.">${esc(d.texto)}</textarea>`);
  if (k === 'grupo') b += campo('Cuántos se eligen', `<div class="seg full"><button data-a="eduno" data-v="1" aria-pressed="${!!d.uno}">Uno solo</button><button data-a="eduno" data-v="" aria-pressed="${!d.uno}">Los que quieras</button></div>`);
  const u = E.id ? M.usos(S, k, E.id).length : 0;
  return `<div class="velo"></div><form class="modal editor panel solid" role="dialog" aria-modal="true" aria-labelledby="et" onsubmit="return false"><div class="panel-h"><h3 id="et">${nuevo ? 'Crear ' + QUE[k] : 'Editar ' + esc(de(S[LISTA[k]], E.id).nombre)}</h3><span class="end"><button type="button" class="ib" data-a="edcerrar" aria-label="Cerrar sin guardar">${ic('x')}</button></span></div>
  <div class="mb stack" data-scroll="ed">${b}</div><div class="mp">${nuevo ? '' : `<button type="button" class="btn danger" data-a="dlg" data-v="borrar" data-w="${k}|${E.id}">Borrar</button>`}<span class="grow muted xs">${u ? 'Cambia en ' + plural(u, 'lugar', 'lugares') + ' que la usan' : ''}</span><button type="button" class="btn pri" data-a="edguardar">${nuevo ? (E.poner && !['tipo', 'grupo'].includes(k) ? 'Crear y usar' : 'Crear') : 'Guardar'}</button></div></form>`;
}
/* cómo queda: se actualiza mientras se escribe, sin redibujar el formulario */
function previa() {
  const c = $('#e-prev'), E = ui.ed; if (!c || !E) return; const d = E.d;
  if (E.kind === 'mod') {
    const T = { ...S, mods: [...S.mods.filter(m => m.id !== '·'), { ...d, id: '·', nombre: d.nombre || 'Sin nombre', f: d.f || M.femenino(d.nombre || ''), hab: null }] };
    const r = { ...M.recetaVacia(), esp: E.prev }, a = M.calcular(T, r), z = M.calcular(T, { ...r, mods: ['·'] }); if (!a) { c.innerHTML = ''; return; }
    const dif = NUM.filter(n => a.n[n.k].valor !== z.n[n.k].valor);
    c.innerHTML = `<div class="row"><span class="flab">Cómo queda en</span>${sel('e-pv', '_prev', S.especies.map(e => [e.id, e.nombre]), E.prev).replace('<select', '<select aria-label="Especie de prueba"')}</div><b>${esc(z.nombre)}</b><p>${dif.length ? dif.map(n => `${n.n} ${num(a.n[n.k].valor)} → <b class="num">${num(z.n[n.k].valor)}</b>`).join('<br>') : 'No cambia ningún número.'}</p>`;
  } else if (E.kind === 'pieza') c.innerHTML = `<span class="flab">Cómo queda</span><p>${S.materiales.map(m => `De ${esc(minus(m.nombre))}: ${esc(M.cambiosEquipo(d, m).map(cambioTxt).join(', ') || 'sin cambios')}`).join('<br>')}</p>`;
  else c.innerHTML = `<span class="flab">Cómo queda</span><p>${S.piezas.slice(0, 6).map(p => `${esc(p.nombre)}: ${esc(M.cambiosEquipo(p, d).map(cambioTxt).join(', ') || 'sin cambios')}`).join('<br>')}</p>`;
}
const _pintar = pintar; pintar = function () { _pintar(); previa(); };

function edCampo(el, alSalir) {
  const E = ui.ed; if (!E) return; const d = E.d, [p, i] = el.dataset.ed.split('|'), v = el.type === 'checkbox' ? el.checked : el.value;
  if (p === 'n') { const n = leerNum(v); if (n != null) { d.n[i] = Math.max(i === 'vida' ? 1 : 0, Math.round(n)); d._punto = null; } }
  else if (p === 'cv') { const n = leerNum(v); if (n != null) d.cambios[i][2] = n; }
  else if (p === 'ck') d.cambios[i][0] = v;
  else if (p === 'co') { d.cambios[i][1] = v; }
  else if (p === 'factor') { const n = leerNum(v); if (n != null) d.factor = Math.max(0, n); }
  else if (p === '_prev') E.prev = v;
  else if (p === '_hab' && alSalir) { if (v && v !== '+') { d.habs.push(v); d._hab = ''; } else d._hab = v; pintar(); if (v === '+') $('#e-habn').focus(); return; }
  else if (p === '_copia' && alSalir) { const o = de(S.especies, v); if (o) { d._copia = v; d._punto = null; d.n = { ...o.n }; d.habs = [...o.habs]; d.tipo = o.tipo; pintar(); } return; }
  else { d[p] = v;
    if (alSalir && ['tipo', 'grupo', 'hab'].includes(p) && el.tagName === 'SELECT') { E.mas = p === 'hab' || E.mas; pintar(); if (v === '+') $({ tipo: '#e-tipon', grupo: '#e-grun', hab: '#e-mhn' }[p]).focus(); return; }
    if (p === 'nombre') { E.err = ''; const x = $('#e-err'); if (x) x.textContent = ''; if (d.f == null && $('#e-fem')) $('#e-fem').value = M.femenino(v); if (!d.g) $$('[data-a=edgen]').forEach(b => b.setAttribute('aria-pressed', M.generoProbable(v) === b.dataset.v)); } }
  previa(); if (p === '_prev' && $('#e-pv')) $('#e-pv').focus();
}
document.addEventListener('input', e => { if (e.target.dataset.ed && e.target.tagName !== 'SELECT') edCampo(e.target, false); });
document.addEventListener('change', e => { if (e.target.dataset.ed && e.target.tagName === 'SELECT') edCampo(e.target, true); });
/* la imagen se achica acá mismo y queda solo en este navegador */
document.addEventListener('change', async e => {
  if (e.target.id !== 'e-img' || !e.target.files[0] || !ui.ed) return; const E = ui.ed;
  try { const b = await createImageBitmap(e.target.files[0]), z = Math.min(1, 480 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * z); c.height = Math.round(b.height * z); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); E.d.img = c.toDataURL('image/webp', .75); if (ui.ed === E) pintar(); }
  catch (x) { avisar('No pude leer esa imagen. Probá con una JPG o PNG.'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && ui.ed && !ui.dlg && e.target.matches('.editor input')) { e.preventDefault(); e.target.id === 'e-habn' ? ACC.edhabn() : ACC.edguardar(); } });

Object.assign(ACC, {
  crear: (k, w) => { const a = vista().v === 'armar'; abrirEditor(k, null, k === 'mod' && w ? { grupo: w } : {}, a && (k === 'especie' || !!R().esp)); },
  editar: (k, id) => abrirEditor(k, id),
  edclase: v => { const E = ui.ed; E.kind = v; E.d = { ...VACIO[v](), nombre: E.d.nombre }; E.err = ''; pintar(); },
  edtono: v => { ui.ed.d.tono = +v; pintar(); },
  edsinimg: () => { delete ui.ed.d.img; ui.ed.sinimg = true; pintar(); },
  edpunto: v => { const d = ui.ed.d; d._punto = v; d._copia = ''; d.n = { ...de(F.puntos, v).n }; pintar(); },
  edgen: v => { ui.ed.d.g = v; ui.ed.mas = true; pintar(); },
  eduno: v => { ui.ed.d.uno = !!v; pintar(); },
  edhab: v => { ui.ed.d.habs = ui.ed.d.habs.filter(x => x !== v); pintar(); },
  edhabn: () => { const d = ui.ed.d, n = (d._habn || '').trim(); if (!n) return $('#e-habn').focus(); d.habs.push(habPorNombre(n)); d._hab = ''; d._habn = ''; pintar(); },
  edquitar: v => { ui.ed.d.cambios.splice(v, 1); pintar(); },
  edrenglon: () => { const c = ui.ed.d.cambios, u = new Set(c.map(x => x[0])); c.push([(NUM.find(n => !u.has(n.k)) || NUM[0]).k, '+', 2]); pintar(); const x = $('#rv' + (c.length - 1)); if (x) { x.focus(); x.select(); } },
  edcerrar: () => { const E = ui.ed; ui.ed = null; pintar(); if (E && JSON.stringify(E.d) !== E.ini) avisar('No se guardó.', ['Recuperar', () => { ui.ed = E; pintar(); }]); },
  edguardar: () => {
    const E = ui.ed, d = E.d, k = E.kind, l = S[LISTA[k]], n = d.nombre.trim();
    const mal = t => { E.err = t; $('#e-err').textContent = t; $('#e-nom').focus(); };
    if (!n) return mal('Falta el nombre.');
    const y = l.find(x => x.id !== E.id && M.sinTildes(x.nombre) === M.sinTildes(n)); if (y) return mal(`Ya hay ${k === 'especie' || k === 'pieza' || k === 'hab' ? 'una' : 'un'} ${QUE[k]} con ese nombre.`);
    if (k === 'especie' && d.tipo === '+' && !(d._tipo || '').trim()) return $('#e-tipon').focus();
    if (k === 'mod' && d.grupo === '+' && !(d._grupo || '').trim()) return $('#e-grun').focus();
    if (k === 'mod' && d.hab === '+' && !(d._habn || '').trim()) return $('#e-mhn').focus();
    d.nombre = n;
    if (k === 'especie') { d.g = d.g || M.generoProbable(n); if (d.tipo === '+') d.tipo = porNombre('tipos', d._tipo, { icono: 'tag' }); }
    if (k === 'mod') { d.f = (d.f || '').trim() || M.femenino(n); if (d.grupo === '+') d.grupo = porNombre('grupos', d._grupo, { uno: !!d._uno }); if (d.hab === '+') d.hab = habPorNombre(d._habn); }
    if (k === 'tipo') { d.icono = d.icono || 'tag'; if (!E.id) d.tono = d.tono || 1 + S.tipos.length % 8; }
    const pz = d._pieza; Object.keys(d).filter(x => x[0] === '_').forEach(x => delete d[x]);
    let id = E.id; if (id) { if (E.sinimg && !d.img) delete de(l, id).img; Object.assign(de(l, id), d); } else { id = nuevoId(l, n); l.push({ ...d, id, mia: true }); }
    ui.ed = null; let puesto = false;
    if (E.poner && !E.id) {
      if (k === 'especie') { ponerPieza(k, id); puesto = true; }
      else if (R().esp && (k === 'mod' || k === 'hab' || k === 'pieza')) { ponerPieza(k, id); puesto = true; }
      else if (R().esp && k === 'material' && pz) { M.ponerEquipo(R(), pz, id); puesto = true; }
      else if (k === 'material') ui.mas.equipo = true;
      if (k === 'tipo' || k === 'grupo') puesto = false;
    }
    guardar(); pintar();
    if (k === 'grupo' && !E.id && vista().v === 'armar') avisar(`Grupo «${n}» creado. Sumale modificadores con el + de su renglón.`);
    else if (k === 'especie' && !E.id && !puesto) avisar(`«${n}» creada.`, ['Armar con esta', () => ACC.esp(id)]);
    else avisar(E.id ? 'Cambios guardados.' : `«${n}» creada${puesto && k !== 'especie' ? ' y puesta' : ''}.`.replace(/creada( y puesta)?/, (t, p) => ['mod', 'material', 'tipo', 'grupo'].includes(k) ? 'creado' + (p ? ' y puesto' : '') : t));
  },
  convertir: v => { ui.menu = null; const r = v === 'r' ? R() : de(S.combos, v).receta, c = M.calcular(S, r); if (!c) return avisar('Le falta la criatura.'); ui.hoja = false; const n = {}; NUM.forEach(x => n[x.k] = c.n[x.k].valor);
    abrirEditor('especie', null, { img: c.especie.img, icono: iconoDe('especie', c.especie), nombre: c.nombre, g: c.especie.g, tipo: c.especie.tipo, n, habs: c.habs.map(h => h.id), pelea: [c.pelea, ...c.reglas.map(x => x.texto)].filter(Boolean).join(' '), botin: c.botin }); ui.ed.fija = true; pintar(); },
});
const porNombre = (lista, nombre, extra) => { const n = nombre.trim(), y = S[lista].find(x => M.sinTildes(x.nombre) === M.sinTildes(n)); if (y) return y.id; const id = nuevoId(S[lista], n); S[lista].push({ id, nombre: M.mayus(n), mia: true, ...(lista === 'tipos' ? { tono: 1 + S.tipos.length % 8 } : {}), ...extra }); return id; };
const habPorNombre = n => porNombre('habs', n, { texto: '' });
