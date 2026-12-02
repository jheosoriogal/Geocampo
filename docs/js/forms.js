'use strict';
/* =====================================================================
   Casillas de datos por capa (formulario): tipo de cultivo, propietario…
   Cada capa guarda su lista de casillas en l.fields = [{name, type, options, remember}]
   Los valores se guardan en f.props (se exportan, etiquetan y salen en reportes)
   ===================================================================== */
const FTYPES = {texto: 'Texto', numero: 'Número', lista: 'Lista de opciones', fecha: 'Fecha', sino: 'Sí / No'};
const PRESETS = [
  {name: 'Tipo de cultivo', type: 'lista', options: 'Aguacate Hass, Aguacate criollo, Café, Plátano, Cítricos, Mango, Otro', remember: true},
  {name: 'Nombre del propietario', type: 'texto', remember: true},
  {name: 'Nombre de la finca', type: 'texto', remember: true},
  {name: 'Vereda', type: 'texto', remember: true},
  {name: 'Municipio', type: 'texto', remember: true},
  {name: 'Teléfono', type: 'texto', remember: true},
  {name: 'Área sembrada (ha)', type: 'numero'},
  {name: 'Número de árboles', type: 'numero'},
  {name: 'Edad del cultivo (años)', type: 'numero'},
  {name: 'Estado fenológico', type: 'lista', options: 'Vegetativo, Floración, Cuajado, Fructificación, Cosecha'},
  {name: 'Fecha de visita', type: 'fecha'},
  {name: '¿Tiene registro ICA?', type: 'sino'}
];
const layerFieldDefs = lid => (S.layers.get(lid)?.fields) || [];
const optList = s => String(s || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
const fid = () => 'k' + Math.random().toString(36).slice(2, 8);

function fieldInput(fd, val) {
  const v = val == null ? '' : String(val), at = `data-k="${esc(fd.name)}" data-t="${fd.type}"`;
  switch (fd.type) {
    case 'numero': return `<input ${at} inputmode="decimal" value="${esc(v)}">`;
    case 'fecha': return `<input ${at} type="date" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')}">`;
    case 'sino': return `<select ${at}><option value=""></option>${['Sí', 'No'].map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    case 'lista': { const ops = optList(fd.options); if (v && !ops.includes(v)) ops.push(v); return `<select ${at}><option value=""></option>${ops.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; }
    default: return `<input ${at} value="${esc(v)}">`;
  }
}
/* Lee los valores escritos: {nombre: valor} (vacíos se omiten) */
function readFields(box) {
  const out = {};
  box.querySelectorAll('[data-k]').forEach(el => {
    let v = el.value.trim(); if (v === '') return;
    if (el.dataset.t === 'numero') { const n = parseNum(v); v = isFinite(n) ? n : v; }
    out[el.dataset.k] = v;
  });
  return out;
}
/* Dibuja las casillas de la capa en `box`.
   opts.isNew: al crear, rellena con el último valor usado (si la casilla lo pide)
   opts.extras: muestra también los atributos que no están en el formulario (editables) */
function renderFields(box, lid, values = {}, opts = {}) {
  const l = S.layers.get(lid), defs = layerFieldDefs(lid);
  const cur = box.isConnected && box.querySelector('[data-k]') ? readFields(box) : null;   // conserva lo ya escrito al redibujar
  const val = k => cur && k in cur ? cur[k] : (values[k] ?? (opts.isNew && l?.lastVals && defs.find(d => d.name === k)?.remember ? l.lastVals[k] : ''));
  const extras = opts.extras ? Object.keys(values).filter(k => !defs.some(d => d.name === k)) : [];
  box.innerHTML = `${defs.map(d => `<label>${esc(d.name)}${fieldInput(d, val(d.name))}</label>`).join('')}
    ${extras.length ? `<div class="mut" style="margin-top:8px">Otros atributos</div>${extras.map(k => `<label>${esc(k)}<input data-k="${esc(k)}" data-t="texto" value="${esc(values[k] ?? '')}"></label>`).join('')}` : ''}
    <div class="addf"><button type="button" class="btn" data-addf>+ Agregar casilla</button></div>
    <div class="addform hidden">
      <div class="mut" style="margin:8px 0 4px">Sugeridas (toca para agregar):</div>
      <div class="chips">${PRESETS.filter(p => !defs.some(d => d.name === p.name)).map((p, i) => `<button type="button" class="chip" data-pre="${PRESETS.indexOf(p)}">${esc(p.name)}</button>`).join('')}</div>
      <div class="mut" style="margin:8px 0 0">O crea una nueva:</div>
      <label>Nombre de la casilla<input data-nf="name" placeholder="Ej.: Variedad, Cédula catastral…"></label>
      <label>Tipo<select data-nf="type">${Object.entries(FTYPES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="nfo hidden">Opciones (separadas por coma)<input data-nf="options" placeholder="Opción 1, Opción 2, Opción 3"></label>
      <label style="display:flex;gap:8px;align-items:center;color:var(--tx)"><input type="checkbox" data-nf="remember" style="width:auto;margin:0">Repetir el último valor en el siguiente registro</label>
      <div class="row"><button type="button" class="btn" data-nfc>Cancelar</button><button type="button" class="btn pri" data-nfa>Agregar</button></div>
    </div>`;
  const form = box.querySelector('.addform');
  box.querySelector('[data-addf]').onclick = () => { form.classList.toggle('hidden'); box.querySelector('[data-addf]').classList.toggle('hidden'); };
  box.querySelector('[data-nf="type"]').onchange = e => box.querySelector('.nfo').classList.toggle('hidden', e.target.value !== 'lista');
  box.querySelector('[data-nfc]').onclick = () => { form.classList.add('hidden'); box.querySelector('[data-addf]').classList.remove('hidden'); };
  const add = async fd => {
    if (!fd.name) return toast('Escribe el nombre de la casilla');
    if (layerFieldDefs(lid).some(d => d.name.toLowerCase() === fd.name.toLowerCase())) return toast('Esa casilla ya existe');
    if (fd.type === 'lista' && !optList(fd.options).length) return toast('Escribe las opciones de la lista');
    const keep = readFields(box);
    l.fields = [...layerFieldDefs(lid), fd]; await saveLayer(l);
    renderFields(box, lid, {...values, ...keep}, opts);
    box.querySelector(`[data-k="${CSS.escape(fd.name)}"]`)?.focus();
    toast(`Casilla “${fd.name}” agregada a la capa ${l.name}`);
  };
  box.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => add({...PRESETS[+b.dataset.pre]}));
  box.querySelector('[data-nfa]').onclick = () => add({name: box.querySelector('[data-nf="name"]').value.trim(), type: box.querySelector('[data-nf="type"]').value, options: box.querySelector('[data-nf="options"]').value.trim(), remember: box.querySelector('[data-nf="remember"]').checked});
}
/* Recuerda los últimos valores para las casillas marcadas “repetir” */
function rememberVals(lid, props) {
  const l = S.layers.get(lid); if (!l) return;
  const rem = layerFieldDefs(lid).filter(d => d.remember); if (!rem.length) return;
  l.lastVals = l.lastVals || {}; rem.forEach(d => { if (props[d.name] != null) l.lastVals[d.name] = props[d.name]; }); saveLayer(l);
}

/* ---- Administrar las casillas de una capa ---- */
async function manageFields(l) {
  let defs = JSON.parse(JSON.stringify(layerFieldDefs(l.id)));
  const draw = d => {
    const box = d.querySelector('#mfL');
    box.innerHTML = defs.length ? defs.map((f, i) => `<div class="lyr" data-i="${i}"><div class="lyr-h"><div class="grow"><input class="mfN" value="${esc(f.name)}" style="margin:0"></div><button class="ib mfU" ${i ? '' : 'disabled'}>↑</button><button class="ib mfD">✕</button></div>
      <div class="row" style="margin-top:6px"><select class="mfT grow" style="margin:0;flex:1">${Object.entries(FTYPES).map(([k, t]) => `<option value="${k}" ${k === f.type ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label style="display:flex;gap:6px;align-items:center;margin:0;color:var(--tx);font-size:13px"><input type="checkbox" class="mfR" ${f.remember ? 'checked' : ''} style="width:auto;margin:0">Repetir último valor</label></div>
      ${f.type === 'lista' ? `<input class="mfO" value="${esc(f.options || '')}" placeholder="Opciones separadas por coma">` : ''}</div>`).join('') : '<p class="mut">Esta capa aún no tiene casillas.</p>';
    box.querySelectorAll('[data-i]').forEach(el => {
      const i = +el.dataset.i, f = defs[i];
      el.querySelector('.mfN').oninput = e => { f.name = e.target.value; };
      el.querySelector('.mfT').onchange = e => { f.type = e.target.value; draw(d); };
      el.querySelector('.mfR').onchange = e => { f.remember = e.target.checked; };
      const o = el.querySelector('.mfO'); if (o) o.oninput = e => { f.options = e.target.value; };
      el.querySelector('.mfU').onclick = () => { [defs[i - 1], defs[i]] = [defs[i], defs[i - 1]]; draw(d); };
      el.querySelector('.mfD').onclick = () => { defs.splice(i, 1); draw(d); };
    });
    d.querySelector('#mfP').innerHTML = PRESETS.filter(p => !defs.some(x => x.name === p.name)).map(p => `<button type="button" class="chip" data-pre="${PRESETS.indexOf(p)}">+ ${esc(p.name)}</button>`).join('');
    d.querySelectorAll('#mfP [data-pre]').forEach(b => b.onclick = () => { defs.push({...PRESETS[+b.dataset.pre]}); draw(d); });
  };
  const r = await dialog({title: 'Casillas de la capa: ' + l.name, body: `<p class="mut">Aparecen para llenar cada vez que guardas un punto, foto, track o polígono en esta capa. Los datos se exportan como columnas y puedes usarlos en etiquetas, colores y reportes.</p>
    <div id="mfL"></div><button type="button" class="btn" id="mfA" style="width:100%;margin-top:6px">+ Casilla nueva (texto)</button>
    <div class="mut" style="margin:10px 0 4px">Sugeridas:</div><div class="chips" id="mfP"></div>`,
    buttons: [{label: 'Cancelar', value: null}, {label: 'Guardar', cls: 'pri', value: () => {
      const clean = defs.map(f => ({...f, name: f.name.trim()})).filter(f => f.name);
      const names = clean.map(f => f.name.toLowerCase()); if (new Set(names).size !== names.length) { toast('Hay casillas con el mismo nombre'); return; }
      if (clean.some(f => f.type === 'lista' && !optList(f.options).length)) { toast('Las casillas de lista necesitan opciones'); return; }
      return clean;
    }}],
    onOpen: d => { draw(d); d.querySelector('#mfA').onclick = () => { defs.push({name: '', type: 'texto'}); draw(d); d.querySelector(`[data-i="${defs.length - 1}"] .mfN`)?.focus(); }; }
  });
  if (!r) return openLayers();
  l.fields = r; await saveLayer(l); styleCache.delete(l.id); toast(`${r.length} casilla(s) en ${l.name}`); openLayers();
}
