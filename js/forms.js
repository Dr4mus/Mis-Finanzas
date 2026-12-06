'use strict';
(window.__V = window.__V || {})['forms.js'] = '11.1.0';
/* Mis finanzas — formularios y diálogos. */
const accOpt = (a, s, d) => `<option value="${a.id}"${a.id == s ? ' selected' : ''}>${esc(a.name)} (${a.currency}) · ${money(acctBalance(a, d), a.currency)}${earm(a) > 0 ? ' · libre ' + money(freeBal(a, d), a.currency) : ''}</option>`;
// Un solo control para el tipo: Egreso · Ingreso · Transferir · Meta
function mvTabs(c) {
  const go = k => k == 'e' || k == 'i' ? (c == 'e' || c == 'i' ? `sk('t','${k}')` : `openForm(null,'${k}')`) : k == 't' ? 'goTr()' : 'openContribForm()';
  return `<div class="segc" role="tablist">${[['e', 'Egreso'], ['i', 'Ingreso'], ['t', 'Transferir'], ['g', 'Meta']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${c == k}" class="${k}${c == k ? ' on' : ''}" onclick="${go(k)}">${l}</button>`).join('')}</div>`;
}
const footer = (id, delFn, extra = '') => `<div class="seg"><button type="button" onclick="dlg.close()">Cancelar</button><button class="p">Guardar</button></div>${id ? `<div class="seg sm">${extra}<button type="button" class="d" onclick="${delFn}"><i class="icon-trash-2"></i> Borrar</button></div>` : ''}`;
// Saldo insuficiente: avisa, pero deja guardar (por si olvidaste anotar un ingreso)
async function enoughOrAsk(acc, amount, date, exceptId) {
  if (acc && isCard(acc) && +acc.limit > 0) return creditOrAsk(acc, amount, date, exceptId);
  if (!acc || isDebtAcc(acc)) return true;
  const av = exceptId ? without(exceptId, () => freeBal(acc, date)) : freeBal(acc, date);
  if (amount <= av + 0.005) return true;
  return ask(`En “${acc.name}” quedan ${money(av, acc.currency)} libres${earm(acc) > 0 ? ' (el resto está reservado para metas)' : ''}. Si guardas, la cuenta quedará en negativo.\n\nSi el saldo real es mayor, corrígelo luego con “Ajustar saldo”.`, { title: 'Saldo insuficiente', ok: 'Guardar igual' });
}
// Tarjeta o línea con límite: avisa si el gasto pasa el límite o el sobregiro permitido (deja guardar igual)
async function creditOrAsk(acc, amount, date, exceptId) {
  const ci = exceptId ? without(exceptId, () => creditInfo(acc, date)) : creditInfo(acc, date);
  if (!ci || amount <= ci.avail + 0.005) return true;
  const cu = acc.currency, w = cardWord(acc);
  if (amount <= ci.room + 0.005) return ask(`Con este gasto la ${w} “${acc.name}” pasa su límite de ${money(ci.limit, cu)} por ${money(round2(amount - Math.max(ci.avail, 0)), cu)} y entra en sobregiro.\n\nTe ${ci.room - amount >= 0.005 ? 'quedarían ' + money(round2(ci.room - amount), cu) : 'quedaría 0'} de los ${money(ci.over, cu)} de sobregiro permitido.`, { title: 'Pasas el límite', ok: 'Guardar igual' });
  return ask(ci.over > 0 ? `Con este gasto la ${w} “${acc.name}” pasa también el sobregiro permitido: el máximo es ${money(ci.max, cu)} y quedarías debiendo ${money(round2(ci.debt + amount), cu)}. El banco podría rechazarlo o cobrarte cargos.\n\nSi el límite cambió, edítalo en la cuenta.`
    : `Con este gasto la ${w} “${acc.name}” pasa su límite de ${money(ci.limit, cu)}: quedarías debiendo ${money(round2(ci.debt + amount), cu)} y no tiene sobregiro permitido. El banco podría rechazarlo.\n\nSi el límite cambió, edítalo en la cuenta.`, { title: ci.over > 0 ? 'Pasas el sobregiro permitido' : 'Pasas el límite', ok: 'Guardar igual', danger: true });
}
const beforeOpen = (acc, d) => acc && acc.openDate && d < acc.openDate ? fail(`La cuenta “${acc.name}” empieza el ${fdate(acc.openDate, 1)}. Cambia la fecha o la fecha inicial de la cuenta.`) || true : false;

// ============ ingreso / egreso (formulario rápido) ============
let fm = {};
function openForm(id, t) {
  if (!accs.length) { dlg.innerHTML = `<h2>Primero crea una cuenta</h2><p class="mut">Todo movimiento pertenece a una cuenta (efectivo, banco, tarjeta…).</p><div class="seg"><button type="button" onclick="dlg.close()">Cerrar</button><button class="p" onclick="dlg.close();go('acc');openAccForm()">Crear cuenta</button></div>`; return dlgShow(); }
  const x = txs.find(t => t.id == id) || {}, L = lastUsed();
  let accId = x.accId || (!x.id && accs.some(a => a.id == L.accId) ? L.accId : '');
  if (accId && !accs.some(a => a.id == accId)) accId = '';
  if (!accId) accId = accs[0].id;
  fm = { id: x.id, t: x.t || (t == 'i' ? 'i' : 'e'), d: x.d || today(), a: x.a || '', cu: x.cu || (!x.id && L.cu) || 'DOP', r: x.r || '', aa: x.aa ?? '', c: x.c, sub: x.sub || '', w: x.w || defaultWho(), accId, n: x.n || '', split: x.split || '', cr: x.cr, rec: x.rec, byName: x.byName, accWasMissing: !!(x.accId && x.accId != accId), tags: x.tags || [], grp: x.grp, photos: Array.isArray(x.photos) ? [...x.photos] : (x.photo ? [x.photo] : []), cmt: Array.isArray(x.cmt) ? x.cmt.map(m => ({ ...m })) : [], cTouched: !!x.id, rev: x.rev, c0: x.c };
  if (fm.cu != 'DOP' && !fm.r) fm.r = rateOf(fm.cu, fm.d) || '';
  drawForm(); dlgShow();
  if (!fm.id) setTimeout(() => { const el = $('amt'); if (el) el.focus(); }, 60);
}
const needAA = f => { const ac = accs.find(a => a.id == f.accId); return ac && f.cu != ac.currency && ac.currency != 'DOP' ? ac : null; };
function drawForm() {
  const f = fm, cats = cfg.cats.filter(c => c.t == f.t), names = cats.map(c => c.n);
  if (!f.c || (!names.includes(f.c) && !f.id)) f.c = names[0];
  const extra = f.c && !names.includes(f.c) ? [{ n: f.c, icon: 'tag' }] : [];
  const ppl = [...new Set([...cfg.people, f.w].filter(Boolean))], cu = [...new Set(['DOP', f.cu, ...cfg.cur])], subs = (cfg.subs || {})[f.c] || [];
  const ac = needAA(f), ra = ac && rateOf(ac.currency, f.d), est = ac && f.a && ra && (f.cu == 'DOP' || f.r) ? round2(f.a * (f.cu == 'DOP' ? 1 : f.r) / ra) : '';
  dlg.innerHTML = `<form onsubmit="return sv(event)"><h2>${f.id ? 'Editar movimiento' : 'Nuevo movimiento'}${f.rev ? ' <span class="revtag">por revisar</span>' : ''}</h2>
${f.id ? '' : `<div class="qbar"><i class="icon-wand-sparkles"></i><input id="qtxt" placeholder="Rápido: uber 350 compartido" onkeydown="if(event.key=='Enter'){event.preventDefault();parseQuickTx(this.value)}"><button type="button" id="vbtn" onclick="voiceQuickTx()" aria-label="Dictar por voz" title="Dictar por voz" style="padding:6px 8px;display:inline-flex;align-items:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg></button><button type="button" onclick="parseQuickTx($('qtxt').value)">Aplicar</button></div>`}
${f.id ? `<div class="segc"><button type="button" class="e${f.t == 'e' ? ' on' : ''}" onclick="sk('t','e')">Egreso</button><button type="button" class="i${f.t == 'i' ? ' on' : ''}" onclick="sk('t','i')">Ingreso</button></div>` : mvTabs(f.t)}
${f.accWasMissing ? '<p class="note">La cuenta original ya no existe. Elige otra abajo.</p>' : ''}
<div class="amount"><input id="amt" type="number" inputmode="decimal" step="0.01" min="0.01" required placeholder="0.00" aria-label="Monto" value="${esc(f.a)}" oninput="fm.a=this.value" onchange="if(needAA(fm))drawForm()"><select aria-label="Moneda" onchange="sk('cu',this.value)">${opts(cu, f.cu)}</select></div>
${f.cu != 'DOP' ? `<label>Tasa: 1 ${esc(f.cu)} = ? DOP<input type="number" inputmode="decimal" step="0.0001" min="0.0001" required value="${esc(f.r)}" oninput="fm.r=this.value" onchange="if(needAA(fm))drawForm()"></label>` : ''}
<div class="catgrid" role="listbox" aria-label="Categoría">${[...extra, ...cats].map(c => `<button type="button" class="${c.n == f.c ? 'on' : ''}" data-n="${esc(c.n)}" onclick="sk('c',this.dataset.n)"><i class="icon-${esc(c.icon)}"></i>${esc(c.n)}</button>`).join('')}</div>
${subs.length ? `<div class="chips">${['', ...subs].map(s => `<button type="button" class="${(f.sub || '') == s ? 'on' : ''}" data-s="${esc(s)}" onclick="fm.sub=this.dataset.s;drawForm()">${s ? esc(s) : 'Sin detalle'}</button>`).join('')}</div>`
      : `<input value="${esc(f.sub)}" oninput="fm.sub=this.value;autoRule()" placeholder="Detalle (opcional): pizza, gasolina…" aria-label="Detalle">`}
${f.ruleHit ? `<small class="mini" style="margin-top:-4px"><i class="icon-wand-sparkles"></i> Categoría “${esc(f.c)}” por la regla “${esc(f.ruleHit)}”</small>` : ''}
<div class="two"><label>Fecha<input type="date" required value="${esc(f.d)}" onchange="sk('d',this.value)"></label>
<label>Cuenta<select onchange="sk('accId',this.value)">${accs.map(a => `<option value="${a.id}"${f.accId == a.id ? ' selected' : ''}>${esc(a.name)}${a.currency != 'DOP' ? ' (' + a.currency + ')' : ''}</option>`).join('')}</select></label></div>
${ac ? `<label>Monto que ${f.t == 'e' ? 'sale de' : 'entra a'} la cuenta (${ac.currency})<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.aa)}" placeholder="${est ? '≈ ' + est : ''}" oninput="fm.aa=this.value"></label>${est ? `<button type="button" class="link" style="justify-self:start" onclick="fm.aa='${est}';drawForm()">Usar estimado: ${est}</button>` : ''}` : ''}
<div><small class="mut">${f.t == 'e' ? 'Quién pagó' : 'Quién'}</small><div class="chips" style="margin-top:4px">${ppl.map(p => `<button type="button" class="${p == f.w ? 'on' : ''}" data-p="${esc(p)}" onclick="fm.w=this.dataset.p;if(fm.split=='for:'+fm.w)fm.split='';drawForm()">${esc(p)}</button>`).join('')}</div></div>
${f.t == 'e' && cfg.people.length > 1 ? `<div><small class="mut">¿Para quién?</small><div class="chips" style="margin-top:4px">${[['', 'Personal'], ['half', 'Compartido'], ...cfg.people.filter(p => p != f.w).map(p => ['for:' + p, 'Para ' + p])].map(([v, l]) => `<button type="button" class="${(f.split || '') == v ? 'on' : ''}" data-v="${esc(v)}" onclick="fm.split=this.dataset.v;fm.splitTouched=true;drawForm()">${esc(l)}</button>`).join('')}</div>${f.split ? `<small class="mini">${f.split == 'half' ? 'Se divide entre ' + cfg.people.length + ': cada quien pone ' + money((+f.a || 0) / cfg.people.length) + '.' : esc(f.split.slice(4)) + ' le deberá el total a ' + esc(f.w) + '.'} Lo ves en Más → Cuentas claras.</small>` : ''}</div>` : ''}
<details class="more"${f.n || (f.tags || []).length || (f.photos || []).length || (f.cmt || []).length ? ' open' : ''}><summary>Más opciones ›</summary>
<input value="${esc(f.n)}" oninput="fm.n=this.value;autoRule()" placeholder="Nota (opcional)" aria-label="Nota">
<label>Etiquetas (para un viaje, evento…)<input id="tg-in" value="${esc((f.tags || []).join(', '))}" oninput="fm.tags=this.value.split(',').map(tagClean).filter(Boolean)" placeholder="Ej: viaje-samana" list="dl-tags"><datalist id="dl-tags">${allTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
<div><small class="mut">Fotos del recibo (${(f.photos || []).length}/4)</small>
${(f.photos || []).length ? `<div class="add" style="margin-top:6px;flex-wrap:wrap;align-items:center">${f.photos.map((ph, i) => `<div style="position:relative"><img src="${ph}" alt="Recibo ${i + 1}" onclick="viewPhoto(${i})" style="width:56px;height:56px;object-fit:cover;border-radius:10px;border:1px solid var(--line);cursor:pointer"><button type="button" onclick="fm.photos.splice(${i},1);drawForm()" aria-label="Quitar" style="position:absolute;top:-6px;right:-6px;min-height:20px;width:20px;padding:0;border-radius:99px;background:var(--out);color:#fff;font-size:12px;line-height:1">×</button></div>`).join('')}</div>` : ''}
<div class="add" style="margin-top:6px;flex-wrap:wrap">${(f.photos || []).length < 4 ? `<label style="display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--soft);cursor:pointer;font-size:13px"><i class="icon-receipt"></i> ${(f.photos || []).length ? 'Agregar otra foto' : 'Adjuntar recibo'}<input type="file" accept="image/*" multiple style="display:none" onchange="fmPhoto(this)"></label>` : ''}${(f.photos || []).length ? `<button type="button" id="ocr-btn" onclick="ocrReceipts()"><i class="icon-wand-sparkles"></i> Leer recibo</button>` : ''}</div></div>
<div><small class="mut">Comentarios${(f.cmt || []).length ? ` (${f.cmt.length})` : ''}</small>
${(f.cmt || []).length ? `<div style="display:grid;gap:6px;margin:6px 0">${f.cmt.map((m, idx) => `<div style="background:var(--soft);padding:8px 10px;border-radius:10px;font-size:13px"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(m.w || 'Alguien')}</b><small class="mut">${m.d ? new Date(m.d).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' }) : ''}</small></div><div style="margin-top:2px">${esc(m.t)}</div></div>`).join('')}</div>` : ''}
<div class="add" style="margin-top:4px"><input id="fm-cmt" placeholder="Escribe un comentario…" maxlength="300" onkeydown="if(event.key=='Enter'){event.preventDefault();addFmCmt()}"><button type="button" onclick="addFmCmt()">Enviar</button></div></div>
${f.id ? '' : `<button type="button" class="link" style="justify-self:start" onclick="shortcutFromForm()"><i class="icon-zap"></i> Crear un atajo con esto</button>`}
</details>
${footer(f.id, `delTx('${f.id}')`, `<button type="button" onclick="dupTx()"><i class="icon-copy"></i> Duplicar</button>`)}</form>`;
  dlgShow();
}
function sk(k, v) {
  const old = fm[k]; fm[k] = v;
  if (k == 't') { fm.c = null; fm.sub = ''; fm.split = ''; fm.ruleHit = ''; }
  if (k == 'c') { if (((cfg.subs || {})[old] || []).includes(fm.sub)) fm.sub = ''; fm.cTouched = true; fm.ruleHit = ''; if (!fm.id && fm.t == 'e' && !fm.splitTouched && cfg.catSplits && cfg.catSplits[v]) fm.split = cfg.catSplits[v]; } // el comercio escrito a mano se queda; la subcategoría de la otra categoría no
  if (k == 'cu' || k == 'accId') fm.aa = '';
  if ((k == 'cu' || k == 'd') && fm.cu != 'DOP') fm.r = rateOf(fm.cu, fm.d) || fm.r;
  drawForm();
}
// Regla automática: si el detalle o la nota coincide, pone la categoría (mientras no la hayas elegido tú)
function autoRule() {
  if (fm.cTouched) return; const r = matchRule((fm.sub || '') + ' ' + (fm.n || ''), fm.t);
  if (r && (r.c != fm.c || fm.ruleHit != r.m)) { const keep = { sub: fm.sub, n: fm.n }, el = document.activeElement, id = el && el.getAttribute('aria-label'), pos = el && el.selectionStart; fm.c = r.c; fm.ruleHit = r.m; drawForm(); Object.assign(fm, keep); const back = id && dlg.querySelector(`[aria-label="${id}"]`); if (back) { back.focus(); try { back.setSelectionRange(pos, pos); } catch (e) { } } }
}
function dupTx() { Object.assign(fm, { id: undefined, d: today(), cr: undefined, rec: undefined, byName: undefined, rev: undefined, c0: undefined, photos: [], cmt: [] }); drawForm(); toast('Copia lista con fecha de hoy: revisa y guarda.'); }
function parseQuickTx(raw) {
  let s = String(raw || '').trim(); if (!s) return;
  const numM = s.match(/(\d+(?:[.,]\d{1,2})?)/);
  if (numM) { fm.a = numM[1].replace(',', '.'); s = (s.slice(0, numM.index) + ' ' + s.slice(numM.index + numM[0].length)).trim(); }
  if (/\b(compartid[oa]|50\/50|mitad)\b/i.test(s)) { fm.split = 'half'; s = s.replace(/\b(compartid[oa]|50\/50|mitad)\b/gi, '').trim(); }
  if (/\b(ingreso|salario|sueldo|cobro|quincena)\b/i.test(s)) fm.t = 'i';
  const clean = s.replace(/\s+/g, ' ').trim();
  if (clean) {
    const r = matchRule(clean, fm.t);
    if (r) { fm.c = r.c; fm.ruleHit = r.m; }
    else {
      const cat = cfg.cats.find(c => c.t == fm.t && norm(clean).includes(norm(c.n)));
      if (cat) fm.c = cat.n;
    }
    fm.sub = clean.slice(0, 50);
  }
  drawForm();
  if (numM) toast('Listo: revisa y toca Guardar', { kind: 'ok' });
}
function voiceQuickTx() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return fail('Tu navegador no soporta dictado por voz. Escríbelo en la barra.');
  const btn = $('vbtn'), inp = $('qtxt');
  const rec = new SR(); rec.lang = 'es-DO'; rec.interimResults = false; rec.maxAlternatives = 1;
  if (btn) { btn.style.background = 'var(--out)'; btn.style.color = '#fff'; }
  if (inp) inp.placeholder = 'Escuchando… di ej: "uber 350 compartido"';
  rec.onresult = e => { const txt = e.results[0][0].transcript; if ($('qtxt')) $('qtxt').value = txt; parseQuickTx(txt); };
  rec.onerror = e => { if (e.error != 'aborted') fail(e.error == 'not-allowed' ? 'Permite el micrófono para dictar.' : 'No se pudo escuchar. Intenta de nuevo.'); };
  rec.onend = () => { if ($('vbtn')) { $('vbtn').style.background = ''; $('vbtn').style.color = ''; } if ($('qtxt')) $('qtxt').placeholder = 'Rápido: uber 350 compartido'; };
  rec.start();
}
function addFmCmt() {
  const el = $('fm-cmt'), txt = (el && el.value || '').trim(); if (!txt) return;
  const who = myPerson() || (window.Cloud && window.Cloud.myName) || fm.w || 'Yo';
  fm.cmt = [...(fm.cmt || []), { w: who, t: txt.slice(0, 300), d: Date.now() }].slice(-30);
  drawForm();
}
function fmPhoto(inp) {
  const files = [...(inp && inp.files || [])].slice(0, 4 - (fm.photos || []).length); if (!files.length) return;
  files.forEach(file => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 800, sc = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        let d = cv.toDataURL('image/webp', 0.72);
        if (!d.startsWith('data:image/webp') || d.length > 260000) d = cv.toDataURL('image/jpeg', 0.72);
        if (d.length > 300000) return fail('Una foto quedó muy pesada incluso comprimida.');
        fm.photos = [...(fm.photos || []), d].slice(0, 4); drawForm(); toast('Recibo adjuntado', { kind: 'ok' });
      };
      img.onerror = () => fail('No se pudo leer esa foto.');
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
  inp.value = '';
}
function viewPhoto(idx) {
  const list = fm.photos || []; if (!list.length) return;
  let i = typeof idx == 'number' ? idx : 0;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px';
  const show = () => {
    ov.innerHTML = `<img src="${list[i]}" style="max-width:100%;max-height:78vh;border-radius:12px;object-fit:contain">
<div style="display:flex;gap:10px;margin-top:12px;align-items:center">${list.length > 1 ? `<button type="button" id="vp-p" style="padding:8px 16px;border-radius:99px;border:0;background:#fff;color:#111;font-weight:700">◀</button><span style="color:#fff;font-size:13px">${i + 1} / ${list.length}</span><button type="button" id="vp-n" style="padding:8px 16px;border-radius:99px;border:0;background:#fff;color:#111;font-weight:700">▶</button>` : ''}<button type="button" id="vp-c" style="padding:8px 20px;border-radius:99px;border:0;background:#fff;color:#111;font-weight:700">Cerrar</button></div>`;
    if (ov.querySelector('#vp-p')) ov.querySelector('#vp-p').onclick = e => { e.stopPropagation(); i = (i - 1 + list.length) % list.length; show(); };
    if (ov.querySelector('#vp-n')) ov.querySelector('#vp-n').onclick = e => { e.stopPropagation(); i = (i + 1) % list.length; show(); };
    ov.querySelector('#vp-c').onclick = () => ov.remove();
  };
  ov.onclick = e => { if (e.target === ov) ov.remove(); };
  show(); document.body.appendChild(ov);
}
async function ocrReceipts() {
  const list = fm.photos || []; if (!list.length) return;
  const btn = $('ocr-btn'); if (btn) { btn.disabled = true; btn.textContent = 'Leyendo…'; }
  try {
    if (!window.Tesseract) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('Se necesita internet para cargar el lector la primera vez.')); document.head.appendChild(s); });
    }
    let full = '';
    for (const img of list) { const out = await window.Tesseract.recognize(img, 'spa+eng'); full += '\n' + (out && out.data && out.data.text || ''); }
    const lines = full.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const totLine = lines.slice().reverse().find(l => /(total|neto|pagar|importe|monto)/i.test(l) && /\d+[.,]\d{2}/.test(l));
    const nums = (totLine || full).match(/\d{1,3}(?:[.,]\d{3})*[.,]\d{2}/g) || [];
    const vals = nums.map(n => parseFloat(n.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'))).filter(n => n > 0 && n < 1e7);
    if (vals.length) fm.a = String(totLine ? vals[vals.length - 1] : Math.max(...vals));
    const dm = full.match(/(\d{2})[\/\-](\d{2})[\/\-](20\d{2})/);
    if (dm) fm.d = `${dm[3]}-${dm[2]}-${dm[1]}`;
    const merch = lines.find(l => l.length >= 3 && /[a-zA-Z]{3}/.test(l) && !/rnc|ncf|fecha|caja|factura|recibo|total|itbis/i.test(l));
    if (merch && !fm.sub) fm.sub = merch.slice(0, 45);
    const r = matchRule((fm.sub || '') + ' ' + full, fm.t); if (r && !fm.cTouched) { fm.c = r.c; fm.ruleHit = r.m; }
    drawForm(); toast(vals.length ? 'Recibo leído: revisa monto y fecha' : 'No encontré un total claro, revisa los datos', { kind: vals.length ? 'ok' : '' });
  } catch (e) { fail(e.message || 'No se pudo leer el recibo.'); }
  finally { if ($('ocr-btn')) { $('ocr-btn').disabled = false; $('ocr-btn').innerHTML = '<i class="icon-wand-sparkles"></i> Leer recibo'; } }
}
async function sv(e) {
  e.preventDefault(); const f = fm, a = parseFloat(f.a), r = f.cu == 'DOP' ? 1 : parseFloat(f.r);
  if (!(a > 0)) return fail('Escribe un monto mayor que cero.');
  if (!(r > 0)) return fail('Escribe la tasa en DOP.');
  const ac = accs.find(x => x.id == f.accId); if (!ac) return fail('Elige una cuenta.');
  if (beforeOpen(ac, f.d)) return false;
  const v = round2(a * r);
  let aa;
  if (f.cu == ac.currency) aa = a;
  else if (ac.currency == 'DOP') aa = v;
  else { aa = parseFloat(f.aa); if (!(aa > 0)) return fail(`Escribe cuánto ${f.t == 'e' ? 'salió de' : 'entró a'} la cuenta en ${ac.currency}.`); }
  if (f.t == 'e' && !(await enoughOrAsk(ac, aa, f.d, f.id))) return false;
  const o = { id: f.id, t: f.t, d: f.d, c: f.c, sub: (f.sub || '').trim(), w: f.w, accId: f.accId, a, cu: f.cu, r, v, aa: round2(aa), n: f.n.trim(), cr: f.cr };
  if ((f.tags || []).length) o.tags = [...new Set(f.tags.map(tagClean).filter(Boolean))]; if (f.grp) o.grp = f.grp;
  if ((f.photos || []).length) o.photos = f.photos.slice(0, 4);
  if ((f.cmt || []).length) o.cmt = f.cmt;
  if (f.rec) o.rec = f.rec; if (f.byName) o.byName = f.byName;
  if (f.t == 'e' && f.split && f.split != 'for:' + f.w) o.split = f.split;
  rememberLast({ accId: f.accId, cu: f.cu, w: f.w });
  // guardar = revisado (si venía de una importación)
  const isNew = !f.id; saveTx(o); dlg.close();
  if (isNew && o.t == 'i' && activeGoals().length) toast('Ingreso guardado', { kind: 'ok', action: 'Repartir a metas', ms: 9000, onAction: () => openSalarySplit(o.v, o.accId, o.w) });
  else toast(isNew ? 'Movimiento guardado' : 'Cambios guardados', { kind: 'ok' });
  if (!isNew && f.c0 && f.c0 != o.c && o.sub) offerRecat(o, f.c0);
  return false;
}
function openSalarySplit(incAmt, accId, who) {
  const gs = activeGoals(); if (!gs.length) return;
  const rows = gs.map(g => {
    const sug = g.plan && +g.plan.amt > 0 ? +g.plan.amt : round2(Math.min(incAmt * 0.1, Math.max(0, g.target - goalProgress(g).saved)));
    return `<div class="row"><div><b>${esc(g.name)}</b><small>${money(goalProgress(g).saved)} de ${money(g.target)}</small></div><input type="number" inputmode="decimal" min="0" step="0.01" class="sp-in" data-id="${g.id}" value="${sug || ''}" placeholder="0.00" style="width:120px"></div>`;
  }).join('');
  dlg.innerHTML = `<form onsubmit="return svSalarySplit(event,'${accId}','${esc(who || '')}')"><h2><i class="icon-sparkles"></i> Repartir ingreso a metas</h2>
<p class="mini" style="margin:0 0 8px">Ingreso de <b>${money(incAmt)}</b>. Ajusta cuánto quieres apartar hoy a cada meta:</p>
${rows}
<div class="seg" style="margin-top:12px"><button type="button" onclick="dlg.close()">Ahora no</button><button class="p">Apartar</button></div></form>`;
  dlgShow();
}
function svSalarySplit(e, accId, who) {
  e.preventDefault();
  const ins = [...dlg.querySelectorAll('.sp-in')], items = [];
  ins.forEach(el => { const v = parseFloat(el.value); if (v > 0) items.push({ goalId: el.dataset.id, v }); });
  if (!items.length) return fail('Escribe al menos un monto.');
  const td = today();
  items.forEach(it => saveTx({ t: 'g', d: td, goalId: it.goalId, accId, w: who || defaultWho(), a: it.v, cu: 'DOP', r: 1, v: it.v, aa: it.v, n: 'Reparto de ingreso' }));
  dlg.close(); toast(`${items.length} aporte(s) guardado(s)`, { kind: 'ok' });
  return false;
}

// Cambiaste la categoría de algo con detalle (ej. “UBER”): ofrece cambiar también los demás iguales y crear la regla
function offerRecat(o, old) {
  const key = norm(o.sub), same = txs.filter(x => x.id != o.id && x.t == o.t && x.c == old && norm(x.sub) == key);
  const rule = () => { if (!matchRule(o.sub, o.t)) { const cf = deep(cfg); cf.rules = [...(cf.rules || []), { id: uid(), m: o.sub.trim().toLowerCase().slice(0, 40), t: o.t, c: o.c, sub: '' }]; saveCfg(cf); toast('Regla creada: “' + o.sub + '” → ' + o.c, { kind: 'ok' }); } };
  if (same.length) toast(`¿Cambiar también ${same.length} más de “${o.sub}” a ${o.c}?`, { action: 'Cambiar', ms: 9000, onAction: () => { bulkTxs(same.map(x => { const { rev, ...y } = x; return { ...y, c: o.c }; })); render(); toast(`${same.length} cambiados`, { kind: 'ok', action: matchRule(o.sub, o.t) ? '' : 'Crear regla', onAction: rule }); } });
  else if (!matchRule(o.sub, o.t)) toast(`¿Siempre “${o.sub}” → ${o.c}?`, { action: 'Crear regla', ms: 8000, onAction: rule });
}

// ============ cuentas ============
let am = {};
const LOAN_KINDS = ['Hipoteca', 'Vehículo', 'Personal', 'Estudios', 'Negocio', 'Otro'];
function openAccForm(id, preset) {
  const x = { ...(accs.find(a => a.id == id) || {}), ...(preset || {}) }, loan = x.type == 'Préstamo';
  am = { id: x.id, name: x.name || '', type: x.type || cfg.accTypes[0], currency: x.currency || 'DOP', note: x.note || '', openDate: x.openDate || today(), openBalance: x.openBalance ?? '', cutDay: x.cutDay || '', payDay: x.payDay || '', rate: x.rate ?? '', minPay: x.minPay ?? '', owner: x.owner || '', last4: x.last4 || '', limit: x.limit ?? '', over: x.over ?? '', overPct: !!x.overPct,
    lender: x.lender || '', loanKind: x.loanKind || 'Personal', principal: x.principal ?? '', term: x.term ?? '', payment: x.payment ?? '', firstPay: x.firstPay || '', owedNow: loan && x.openBalance != null ? Math.abs(x.openBalance) : '' };
  drawAccForm();
}
// Límite de crédito y sobregiro permitido (tarjetas y líneas de crédito)
function creditFields(f) {
  const lim = parseFloat(f.limit), ov = parseFloat(f.over), ovAmt = ov > 0 ? (f.overPct ? lim * ov / 100 : ov) : 0;
  const cur = f.currency || 'DOP', prev = f.id && accs.find(a => a.id == f.id), debt = prev ? Math.max(0, -acctBalance(prev)) : 0;
  return `<div class="credbox"><b class="credt"><i class="icon-gauge"></i> Límite y sobregiro <small class="mut">(opcional)</small></b>
<label>Límite de crédito<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.limit)}" oninput="am.limit=this.value" onchange="drawAccForm()" placeholder="Ej: 100000"></label>
<div class="two"><label>Sobregiro permitido<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.over)}" oninput="am.over=this.value" onchange="drawAccForm()" placeholder="${f.overPct ? 'Ej: 10' : 'Ej: 5000'}"></label>
<label>En<select onchange="am.overPct=this.value=='pct';drawAccForm()"><option value="amt"${f.overPct ? '' : ' selected'}>Monto (${cur})</option><option value="pct"${f.overPct ? ' selected' : ''}>% del límite</option></select></label></div>
${lim > 0 ? `<p class="mini" style="margin:0">Puedes usar hasta <b>${money(lim + ovAmt, cur)}</b>${ovAmt > 0 ? ` (límite ${money(lim, cur)} + sobregiro ${money(ovAmt, cur)})` : ''}.${prev ? ` Hoy debes ${money(debt, cur)}: te ${lim - debt >= 0 ? 'quedan ' + money(lim - debt, cur) + ' del límite' : 'pasaste del límite por ' + money(debt - lim, cur)}.` : ''}</p>`
    : '<p class="mini" style="margin:0">Con el límite la app te dice cuánto te queda y te avisa antes de pasarte. El sobregiro es lo que el banco te deja pasar por encima del límite.</p>'}</div>`;
}
function drawAccForm() {
  const f = am, cu = [...new Set(['DOP', f.currency, ...cfg.cur])], card = CREDIT_TYPES.includes(f.type), line = f.type == 'Línea de crédito', loan = f.type == 'Préstamo';
  const types = [...new Set([...cfg.accTypes, 'Préstamo'])];
  if (!types.includes('Línea de crédito')) types.splice(types.includes('Tarjeta de crédito') ? types.indexOf('Tarjeta de crédito') + 1 : types.length - 1, 0, 'Línea de crédito'); // tipo nuevo (10.3) también para quien ya tenía la lista guardada
  const days = (v, k) => `<select onchange="am.${k}=this.value"><option value="">—</option>${[...Array(31)].map((_, i) => `<option value="${i + 1}"${+v == i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select>`;
  const est = loan && +f.principal > 0 && +f.term > 0 ? pmt(+f.principal, +f.rate || 0, +f.term) : 0;
  dlg.innerHTML = `<form onsubmit="return svAcc(event)"><h2>${f.id ? (loan ? 'Editar préstamo' : 'Editar cuenta') : (loan ? 'Nuevo préstamo' : 'Nueva cuenta')}</h2>
<label>Nombre<input required value="${esc(f.name)}" oninput="am.name=this.value" placeholder="${loan ? 'Ej: Hipoteca casa, Préstamo carro' : 'Ej: Efectivo, BHD Ahorros…'}"></label>
<div class="two"><label>Tipo<select onchange="am.type=this.value;drawAccForm()">${opts(types, f.type)}</select></label>
<label>Moneda<select onchange="am.currency=this.value">${opts(cu, f.currency)}</select></label></div>
${loan ? `<div class="two"><label>¿Con quién? (banco, cooperativa…)<input value="${esc(f.lender)}" oninput="am.lender=this.value" placeholder="Ej: Banco Popular"></label><label>Para qué<select onchange="am.loanKind=this.value">${opts(LOAN_KINDS, f.loanKind)}</select></label></div>
<div class="two"><label>Monto prestado (original)<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.principal)}" oninput="am.principal=this.value" onchange="drawAccForm()"></label><label>Tasa anual (%)<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.rate)}" oninput="am.rate=this.value" onchange="drawAccForm()" placeholder="Ej: 12.5"></label></div>
<div class="two"><label>Plazo (meses)<input type="number" inputmode="numeric" step="1" min="1" value="${esc(f.term)}" oninput="am.term=this.value" onchange="drawAccForm()" placeholder="Ej: 60"></label><label>Cuota mensual<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.payment)}" oninput="am.payment=this.value" placeholder="${est ? '≈ ' + est : ''}"></label></div>
${est && !f.payment ? `<button type="button" class="link" style="justify-self:start" onclick="am.payment='${est}';drawAccForm()">Usar cuota calculada: ${money(est, f.currency)}</button>` : ''}
<div class="two"><label>Día de pago${days(f.payDay, 'payDay')}</label><label>Primera cuota (opcional)<input type="date" value="${esc(f.firstPay)}" onchange="am.firstPay=this.value"></label></div>
<div class="two"><label>¿Cuánto debes hoy?<input type="number" inputmode="decimal" step="0.01" min="0" required value="${esc(f.owedNow)}" oninput="am.owedNow=this.value" placeholder="Saldo pendiente"></label><label>Fecha de ese saldo<input type="date" required value="${esc(f.openDate)}" onchange="am.openDate=this.value"></label></div>
<p class="note">Escribe lo que debes <b>hoy</b> (lo dice el estado de cuenta del banco), no el monto original. Cada vez que pagues una cuota desde la app, la deuda baja sola y la app separa el interés.</p>`
    : `${card ? `<div class="two"><label>Día de corte${line ? ' (opcional)' : ''}${days(f.cutDay, 'cutDay')}</label><label>Día límite de pago${line ? ' (opcional)' : ''}${days(f.payDay, 'payDay')}</label></div><p class="mini" style="margin:0">Con estas fechas la app te avisa cuánto pagar y cuándo vence.</p>
${creditFields(f)}
<div class="two"><label>Tasa anual (%) (opcional)<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.rate)}" oninput="am.rate=this.value" placeholder="Ej: 60"></label><label>Pago mínimo (opcional)<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.minPay)}" oninput="am.minPay=this.value"></label></div><p class="mini" style="margin:0">La tasa y el pago mínimo se usan en el plan para salir de deudas.</p>` : ''}
<div class="two"><label>Saldo inicial<input type="number" inputmode="decimal" step="0.01" required value="${esc(f.openBalance)}" oninput="am.openBalance=this.value"></label>
<label>Fecha del saldo<input type="date" required value="${esc(f.openDate)}" onchange="am.openDate=this.value"></label></div>
<p class="note">${card ? `En ${line ? 'líneas de crédito' : 'tarjetas'}, si ya debes algo, escribe el saldo en negativo (ej: -15000). ` : ''}${f.id ? 'Para corregir el saldo de hoy sin tocar el historial, usa “Ajustar saldo”.' : ''}</p>`}
${!loan ? `<label>Últimos 4 dígitos (opcional, para leer alertas del banco)<input inputmode="numeric" maxlength="4" pattern="[0-9]{4}" value="${esc(f.last4)}" oninput="am.last4=this.value" placeholder="1234"></label>` : ''}
${cfg.people.length > 1 ? `<label>¿De quién es?<select onchange="am.owner=this.value"><option value="">Del hogar (de todos)</option>${opts(cfg.people, f.owner)}</select></label>` : ''}
<input value="${esc(f.note)}" oninput="am.note=this.value" placeholder="Nota (opcional)" aria-label="Nota">
${footer(f.id, `delAcc('${f.id}')`)}</form>`;
  dlgShow();
}
async function svAcc(e) {
  e.preventDefault(); const f = am; if (!f.name.trim()) return false;
  const prev = f.id && accs.find(a => a.id == f.id), loan = f.type == 'Préstamo', card = CREDIT_TYPES.includes(f.type);
  if (f.id && goals.some(g => g.accId == f.id) && (f.currency != 'DOP' || card || loan)) return fail('Esta cuenta tiene metas atadas: debe seguir siendo una cuenta en pesos y no una tarjeta ni un préstamo.');
  let b;
  if (loan) { const o = parseFloat(f.owedNow); if (!(o >= 0)) return fail('Escribe cuánto debes hoy (puede ser 0).'); b = -o; if (!(+f.payDay >= 1)) return fail('Elige el día de pago de la cuota.'); }
  else { b = parseFloat(f.openBalance); if (isNaN(b)) return fail('Escribe el saldo inicial (puede ser 0).'); }
  if (prev && prev.currency != f.currency && txs.some(x => x.accId == f.id || x.accIdTo == f.id) && !(await ask(`Esta cuenta ya tiene movimientos en ${prev.currency}. Si cambias a ${f.currency}, los montos viejos se leerán en ${f.currency}.`, { title: '¿Cambiar la moneda?', ok: 'Cambiar' }))) return false;
  const o = { id: f.id, name: f.name.trim(), type: f.type, currency: f.currency, note: f.note.trim(), openDate: f.openDate, openBalance: b, owner: f.owner || '', last4: /^\d{4}$/.test(f.last4 || '') ? f.last4 : '' };
  if (card) {
    o.cutDay = +f.cutDay || null; o.payDay = +f.payDay || null; o.rate = parseFloat(f.rate) >= 0 ? parseFloat(f.rate) : null; o.minPay = parseFloat(f.minPay) > 0 ? parseFloat(f.minPay) : null;
    const lim = parseFloat(f.limit), ov = parseFloat(f.over);
    if (String(f.limit).trim() !== '' && !(lim > 0)) return fail('El límite de crédito debe ser mayor que cero (o déjalo vacío).');
    if (ov > 0 && !(lim > 0)) return fail('Para poner el sobregiro, primero escribe el límite de crédito.');
    if (f.overPct && ov > 100) return fail('El sobregiro en porcentaje no puede pasar de 100%.');
    o.limit = lim > 0 ? round2(lim) : null; o.over = ov > 0 ? round2(ov) : null; o.overPct = !!(o.over && f.overPct);
  }
  if (loan) {
    const est = +f.principal > 0 && +f.term > 0 ? pmt(+f.principal, +f.rate || 0, +f.term) : 0;
    Object.assign(o, { lender: f.lender.trim(), loanKind: f.loanKind, principal: parseFloat(f.principal) > 0 ? parseFloat(f.principal) : Math.abs(b), rate: parseFloat(f.rate) >= 0 ? parseFloat(f.rate) : 0, term: parseInt(f.term) > 0 ? parseInt(f.term) : null, payment: parseFloat(f.payment) > 0 ? parseFloat(f.payment) : est || null, payDay: +f.payDay, firstPay: f.firstPay || '' });
    if (!o.payment) return fail('Escribe la cuota mensual (o el plazo y la tasa para calcularla).');
  }
  saveAcc(o); dlg.close(); toast(loan ? 'Préstamo guardado' : 'Cuenta guardada', { kind: 'ok' }); return false;
}
let gm = {};
function openAdj(accId) { const a = accs.find(x => x.id == accId); gm = { accId, date: today(), balance: acctBalance(a), note: '' }; drawAdj(a); }
function drawAdj(a) {
  const f = gm, cur = acctBalance(a), prev = adjs.filter(x => x.accId == a.id).sort((x, y) => y.date.localeCompare(x.date));
  dlg.innerHTML = `<form onsubmit="return svAdj(event)"><h2>Ajustar saldo — ${esc(a.name)}</h2>
<p class="note">Saldo calculado hoy: <b>${money(cur, a.currency)}</b>. Si el real es distinto, ajústalo; la diferencia no cuenta como gasto ni ingreso.</p>
<div class="two"><label>Fecha<input type="date" required value="${esc(f.date)}" onchange="gm.date=this.value"></label>
<label>Saldo real<input type="number" inputmode="decimal" step="0.01" required value="${esc(f.balance)}" oninput="gm.balance=this.value"></label></div>
<input value="${esc(f.note)}" oninput="gm.note=this.value" placeholder="¿Qué pasó? (opcional)" aria-label="Nota">
${prev.length ? `<small class="mut">Ajustes anteriores</small>${prev.map(x => `<div class="row" style="padding:6px 0"><div><b>${fdate(x.date, 1)}</b><small>${money(x.balance, a.currency)}${x.note ? ' · ' + esc(x.note) : ''}</small></div><button type="button" class="d" aria-label="Borrar ajuste" onclick="delAdj('${x.id}')"><i class="icon-trash-2"></i></button></div>`).join('')}` : ''}
<div class="seg"><button type="button" onclick="dlg.close()">Cancelar</button><button class="p">Guardar ajuste</button></div></form>`;
  dlgShow();
}
function svAdj(e) { e.preventDefault(); const f = gm, b = parseFloat(f.balance); if (isNaN(b)) return false; saveAdj({ accId: f.accId, date: f.date, balance: b, note: f.note.trim() }); dlg.close(); toast('Saldo ajustado', { kind: 'ok' }); return false; }
async function delAdj(id) {
  if (!(await ask('El saldo volverá a calcularse sin este ajuste.', { title: '¿Borrar el ajuste?', ok: 'Borrar', danger: true }))) return;
  removeItem('adj', id); const a = accs.find(x => x.id == gm.accId);
  if (a) { gm.balance = acctBalance(a); drawAdj(a); } render();
}

// ============ transferencias ============
let trform = {};
function goTr() { if (accs.length < 2) return fail('Necesitas al menos dos cuentas para transferir.'); openTransferForm(); }
// openTransferForm(id) edita; openTransferForm(null, destino, monto) prepara un pago de tarjeta
function openTransferForm(id, toId, amount) {
  if (accs.length < 2) return fail('Necesitas al menos dos cuentas para transferir.');
  const x = id && txs.find(t => t.id == id);
  if (x) trform = { id: x.id, date: x.d, from: x.accId, to: x.accIdTo, amount: x.a, amountTo: x.aTo, note: x.n || '', cr: x.cr, rec: x.rec };
  else {
    const to = toId || accs[1].id, from = (accs.find(a => a.id != to && !isDebtAcc(a)) || accs.find(a => a.id != to)).id;
    trform = { date: today(), from, to, amount: amount || '', amountTo: '', note: toId ? 'Pago de ' + cardWord(accs.find(x => x.id == toId)) : '' };
  }
  drawTransferForm();
}
function trSet(k, v) {
  trform[k] = v;
  if (k == 'from' && trform.to == trform.from) trform.to = (accs.find(a => a.id != trform.from) || {}).id;
  trform.amountTo = '';
  drawTransferForm();
}
function drawTransferForm() {
  const f = trform, from = accs.find(a => a.id == f.from), to = accs.find(a => a.id == f.to), same = from && to && from.currency == to.currency;
  dlg.innerHTML = `<form onsubmit="return svTransfer(event)"><h2>${f.id ? 'Editar transferencia' : 'Nuevo movimiento'}</h2>${f.id ? '' : mvTabs('t')}
<label>Desde<select onchange="trSet('from',this.value)">${accs.map(a => accOpt(a, f.from, f.date)).join('')}</select></label>
<label>Hacia<select onchange="trSet('to',this.value)">${accs.filter(a => a.id != f.from).map(a => accOpt(a, f.to, f.date)).join('')}</select></label>
<div class="amount"><input type="number" inputmode="decimal" step="0.01" min="0.01" required placeholder="0.00" aria-label="Monto que sale" value="${esc(f.amount)}" oninput="trform.amount=this.value"><select disabled aria-label="Moneda"><option>${from ? from.currency : ''}</option></select></div>
${!same ? `<label>Monto que entra a “${to ? esc(to.name) : ''}” (${to ? to.currency : ''})<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.amountTo)}" oninput="trform.amountTo=this.value"></label>
<p class="mini" style="margin:0">Monedas distintas: escribe cuánto recibiste realmente.</p>` : ''}
<label>Fecha<input type="date" required value="${esc(f.date)}" onchange="trform.date=this.value;drawTransferForm()"></label>
<input value="${esc(f.note)}" oninput="trform.note=this.value" placeholder="Nota (opcional)" aria-label="Nota">
${footer(f.id, `delTx('${f.id}',{msg:'Transferencia borrada'})`)}</form>`;
  dlgShow();
}
async function svTransfer(e) {
  e.preventDefault(); const f = trform; if (f.from == f.to) return fail('Elige dos cuentas distintas.');
  const fa = accs.find(x => x.id == f.from), ta = accs.find(x => x.id == f.to);
  const a = parseFloat(f.amount), same = fa && ta && fa.currency == ta.currency, aTo = same ? a : parseFloat(f.amountTo);
  if (!(a > 0)) return fail('Escribe un monto mayor que cero.');
  if (!(aTo > 0)) return fail('Escribe el monto que entra a la otra cuenta.');
  for (const x of [fa, ta]) if (beforeOpen(x, f.date)) return false;
  if (!(await enoughOrAsk(fa, a, f.date, f.id))) return false;
  const o = { id: f.id, t: 'tr', d: f.date, accId: f.from, accIdTo: f.to, a, aTo, n: f.note.trim(), cr: f.cr };
  if (f.rec) o.rec = f.rec;
  saveTx(o); dlg.close(); toast('Transferencia guardada', { kind: 'ok' }); return false;
}

// ============ presupuesto ============
function tidyOverrides(c) { for (const [k, o] of Object.entries(c.budgetOverrides || {})) { if (o.cats && !Object.keys(o.cats).length) delete o.cats; if (o.total == null) delete o.total; if (!Object.keys(o).length) delete c.budgetOverrides[k]; } }
function setBudgetBase(v) { const n = parseFloat(v), c = deep(cfg); c.budgetTotal = isNaN(n) || n < 0 ? 0 : n; saveCfg(c); toast('Tope base guardado', { kind: 'ok' }); }
function setBudgetMonth(ym, v) {
  const n = parseFloat(v), c = deep(cfg); c.budgetOverrides = c.budgetOverrides || {};
  const o = c.budgetOverrides[ym] = c.budgetOverrides[ym] || {};
  if (isNaN(n) || n < 0) delete o.total; else o.total = n;
  tidyOverrides(c); saveCfg(c); toast(isNaN(n) ? 'Excepción quitada' : 'Tope del mes guardado', { kind: 'ok' });
}
function setBudgetCat(ym, cat, v) {
  const n = parseFloat(v), c = deep(cfg); c.budgetCats = c.budgetCats || {}; c.budgetOverrides = c.budgetOverrides || {};
  if (budMode == 'base') { if (isNaN(n) || n <= 0) delete c.budgetCats[cat]; else c.budgetCats[cat] = n; }
  else { const o = c.budgetOverrides[ym] = c.budgetOverrides[ym] || {}; o.cats = o.cats || {}; if (isNaN(n) || n < 0) delete o.cats[cat]; else o.cats[cat] = n; }
  tidyOverrides(c); saveCfg(c);
}

// ============ recurrentes ============
let rm2 = {};
function openRecForm(id, preset) {
  if (!accs.length) return fail('Primero crea una cuenta.');
  const x = { ...(recs.find(r => r.id == id) || {}), ...(preset || {}) };
  if (preset && preset.goalId && !x.name) { const g = goals.find(q => q.id == preset.goalId); x.name = g ? 'Aporte a ' + g.name : ''; }
  const fromDefault = (accs.find(a => !isDebtAcc(a) && a.currency == 'DOP') || accs[0]).id;
  rm2 = { id: x.id, name: x.name || '', t: x.t || 'e', c: x.c, sub: x.sub || '', w: x.w || defaultWho(), accId: x.accId || fromDefault, accIdTo: x.accIdTo || (accs.find(a => a.id != (x.accId || fromDefault)) || {}).id, goalId: x.goalId || (goals[0] && goals[0].id) || '', amount: x.amount || '', currency: x.currency || 'DOP', freq: x.freq || 'mensual', day: x.day ?? (x.freq == 'semanal' ? 1 : Math.min(28, +today().slice(8, 10))), month: x.month || recMonth(x.startDate ? x : { startDate: today() }), cutDay: x.cutDay || '', startDate: x.startDate || today(), active: x.active !== false };
  drawRecForm();
}
function recFreq(v) {
  const f = rm2, sd = new Date(f.startDate + 'T00:00:00Z'); f.freq = v;
  if (v == 'semanal') f.day = sd.getUTCDay();
  else if (v == 'mensual' || v == 'anual') { if (f.day != 'ultimo' && !(Number(f.day) >= 1 && Number(f.day) <= 28)) f.day = Math.min(28, sd.getUTCDate()); if (v == 'anual' && !f.month) f.month = sd.getUTCMonth() + 1; }
  drawRecForm();
}
function drawRecForm() {
  const f = rm2, money_t = f.t == 'i' || f.t == 'e';
  if (money_t) { const names = cfg.cats.filter(c => c.t == f.t).map(c => c.n); if (!f.c || !names.includes(f.c)) f.c = f.c && names.includes(f.c) ? f.c : names[0]; }
  const cu = [...new Set(['DOP', f.currency, ...cfg.cur])], from = accs.find(a => a.id == f.accId);
  const dayOpts = `<option value="ultimo"${f.day == 'ultimo' ? ' selected' : ''}>Último día</option>` + [...Array(28)].map((_, i) => `<option value="${i + 1}"${f.day == i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('');
  dlg.innerHTML = `<form onsubmit="return svRec(event)"><h2>${f.id ? 'Editar' : 'Nuevo'} recurrente</h2>
<div class="seg sm">${Object.entries(REC_T).map(([k, l]) => `<button type="button" class="${f.t == k ? 'on' : ''}" onclick="rm2.t='${k}';rm2.c=null;drawRecForm()">${l.replace('Aporte a meta', 'A meta')}</button>`).join('')}</div>
<label>Nombre<input required value="${esc(f.name)}" oninput="rm2.name=this.value" placeholder="${f.t == 'g' ? 'Ej: Ahorro quincenal' : f.t == 'tr' ? 'Ej: Pago de tarjeta' : 'Ej: Luz, Internet, Salario…'}"></label>
${money_t ? `<label>Categoría<select onchange="rm2.c=this.value">${opts(cfg.cats.filter(c => c.t == f.t).map(c => c.n), f.c)}</select></label>` : ''}
${f.t == 'g' ? (goals.some(g => !g.done || g.id == f.goalId) ? `<label>Meta<select onchange="rm2.goalId=this.value">${goals.filter(g => !g.done || g.id == f.goalId).map(g => `<option value="${g.id}"${g.id == f.goalId ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>` : '<p class="note">Primero crea una meta en Más → Metas.</p>') : ''}
<label>${f.t == 'g' || f.t == 'tr' ? 'Desde la cuenta' : 'Cuenta'}<select onchange="rm2.accId=this.value;drawRecForm()">${accs.map(a => `<option value="${a.id}"${f.accId == a.id ? ' selected' : ''}>${esc(a.name)} (${a.currency})</option>`).join('')}</select></label>
${f.t == 'tr' ? `<label>Hacia la cuenta<select onchange="rm2.accIdTo=this.value">${accs.filter(a => a.id != f.accId).map(a => `<option value="${a.id}"${f.accIdTo == a.id ? ' selected' : ''}>${esc(a.name)} (${a.currency})</option>`).join('')}</select></label>` : ''}
<div class="two"><label>Monto<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.amount)}" oninput="rm2.amount=this.value"></label>
${money_t ? `<label>Moneda<select onchange="rm2.currency=this.value">${opts(cu, f.currency)}</select></label>` : `<label>Moneda<select disabled><option>${from ? from.currency : 'DOP'}</option></select></label>`}</div>
${money_t ? `<label>Quién<select onchange="rm2.w=this.value">${opts(cfg.people, f.w)}</select></label>` : ''}
<div class="two"><label>Frecuencia<select onchange="recFreq(this.value)">${Object.entries(freqLabel).map(([k, l]) => `<option value="${k}"${f.freq == k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
${f.freq == 'semanal' ? `<label>Día<select onchange="rm2.day=parseInt(this.value)">${WEEKDAYS.map((n, i) => `<option value="${i}"${Number(f.day) == i ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`
      : f.freq == 'quincenal' ? '<label>Días<select disabled><option>1 y 15</option></select></label>'
        : `<label>${f.t == 'e' ? 'Día de pago' : 'Día'}<select onchange="rm2.day=this.value=='ultimo'?'ultimo':parseInt(this.value)">${dayOpts}</select></label>`}</div>
${f.freq == 'anual' ? `<label>Mes<select onchange="rm2.month=parseInt(this.value)">${MONTHS.map((n, i) => `<option value="${i + 1}"${Number(f.month) == i + 1 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
${f.t == 'e' && f.freq != 'semanal' ? `<label>Día de corte (opcional, para facturas como luz o internet)<select onchange="rm2.cutDay=this.value"><option value="">—</option>${[...Array(31)].map((_, i) => `<option value="${i + 1}"${+f.cutDay == i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : ''}
<div class="two"><label>Desde<input type="date" required value="${esc(f.startDate)}" onchange="rm2.startDate=this.value"></label><label class="toggle" style="align-self:end;padding-bottom:10px"><input type="checkbox" ${f.active ? 'checked' : ''} onchange="rm2.active=this.checked"> Activo</label></div>
<p class="mini" style="margin:0">Cuando llegue la fecha aparecerá en Inicio para que lo confirmes con un toque.</p>
${footer(f.id, `delRec('${f.id}')`)}</form>`;
  dlgShow();
}
function svRec(e) {
  e.preventDefault(); const f = rm2, a = parseFloat(f.amount);
  if (!f.name.trim()) return fail('Ponle un nombre.');
  if (!(a > 0)) return fail('Escribe un monto mayor que cero.');
  const from = accs.find(x => x.id == f.accId); if (!from) return fail('Elige una cuenta.');
  if (f.t == 'g' && !goals.some(g => g.id == f.goalId)) return fail('Elige una meta.');
  if (f.t == 'tr' && (!f.accIdTo || f.accIdTo == f.accId)) return fail('Elige la cuenta destino.');
  const o = { id: f.id, name: f.name.trim(), t: f.t, accId: f.accId, amount: a, freq: f.freq, day: f.day, startDate: f.startDate, active: f.active };
  if (f.t == 'i' || f.t == 'e') Object.assign(o, { c: f.c, sub: f.sub, w: f.w, currency: f.currency }); else o.currency = from.currency;
  if (f.t == 'g') o.goalId = f.goalId;
  if (f.t == 'tr') o.accIdTo = f.accIdTo;
  if (f.freq == 'anual') o.month = Number(f.month) || 1;
  o.cutDay = f.t == 'e' && f.cutDay ? +f.cutDay : null;
  saveRec(o); dlg.close(); toast('Recurrente guardado', { kind: 'ok' }); return false;
}
async function delRec(id) { if (!(await ask('Los movimientos ya confirmados no se borran.', { title: '¿Borrar este recurrente?', ok: 'Borrar', danger: true }))) return; removeItem('rec', id); dlg.close(); render(); toast('Recurrente borrado'); }
let crf = {};
function confirmRec(id, date) {
  const r = recs.find(x => x.id == id); if (!r) return;
  const acc = accs.find(a => a.id == r.accId);
  if (!acc) { toast(`La cuenta de “${r.name}” ya no existe. Elige otra.`, { kind: 'err' }); return openRecForm(id); }
  const t = r.t || 'e';
  if (t == 'g') {
    const g = goals.find(q => q.id == r.goalId); if (!g) { toast('La meta de este recurrente ya no existe. Edítalo.', { kind: 'err' }); return openRecForm(id); }
    const rt = rateOf(acc.currency, date);
    crf = { id, t, date, d: date, amt: r.amount, vdop: acc.currency == 'DOP' ? '' : (rt ? round2(r.amount * rt) : ''), pc: acc.currency };
  } else if (t == 'tr') {
    const to = accs.find(a => a.id == r.accIdTo); if (!to) { toast('La cuenta destino ya no existe. Edítalo.', { kind: 'err' }); return openRecForm(id); }
    const rf = rateOf(acc.currency, date), rp = rateOf(to.currency, date);
    crf = { id, t, date, d: date, amt: r.amount, amtTo: acc.currency == to.currency ? '' : (rf && rp ? round2(r.amount * rf / rp) : ''), pc: acc.currency, tc: to.currency };
  } else {
    const pc = acc.currency, fx = r.currency || 'DOP';
    let amt = '';
    if (fx == pc) amt = r.amount;
    else { const rf = rateOf(fx, date), rp = rateOf(pc, date); if (rf && rp) amt = round2(r.amount * rf / rp); }
    crf = { id, t, date, d: date, amt, rate: pc == 'DOP' ? 1 : (rateOf(pc, date) || ''), pc, fx, base: r.amount };
  }
  drawConfirmRec();
}
function drawConfirmRec() {
  const f = crf, r = recs.find(x => x.id == f.id); if (!r) return;
  const acc = accs.find(a => a.id == r.accId), to = accs.find(a => a.id == r.accIdTo), g = goals.find(q => q.id == r.goalId);
  const what = f.t == 'g' ? `De “${esc(acc.name)}” a la meta “${esc(g.name)}”.` : f.t == 'tr' ? `De “${esc(acc.name)}” a “${esc(to.name)}”.` : `Base: ${money(f.base, f.fx)}. Escribe lo que realmente se ${f.t == 'i' ? 'recibió' : 'pagó'}.`;
  dlg.innerHTML = `<form onsubmit="return svConfirmRec(event)"><h2>Confirmar “${esc(r.name)}”</h2>
<p class="note">Corresponde al ${fdate(f.date, 1)}. ${what}</p>
<label>Monto (${f.pc}${f.t == 'e' || f.t == 'i' ? ', moneda de la cuenta' : ''})<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.amt)}" oninput="crf.amt=this.value"></label>
${(f.t == 'e' || f.t == 'i') && f.pc != 'DOP' ? `<label>Tasa: 1 ${f.pc} = ? DOP<input type="number" inputmode="decimal" step="0.0001" min="0.0001" required value="${esc(f.rate)}" oninput="crf.rate=this.value"></label>` : ''}
${f.t == 'g' && f.pc != 'DOP' ? `<label>Equivale en DOP<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.vdop)}" oninput="crf.vdop=this.value"></label>` : ''}
${f.t == 'tr' && f.pc != f.tc ? `<label>Monto que entra (${f.tc})<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.amtTo)}" oninput="crf.amtTo=this.value"></label>` : ''}
<label>Fecha<input type="date" required value="${esc(f.d)}" onchange="crf.d=this.value"></label>
<div class="seg"><button type="button" onclick="dlg.close()">Cancelar</button><button class="p">Confirmar</button></div></form>`;
  dlgShow();
}
async function svConfirmRec(e) {
  e.preventDefault(); const f = crf, r = recs.find(x => x.id == f.id); if (!r) return false;
  const a = parseFloat(f.amt); if (!(a > 0)) return fail('Revisa el monto.');
  const ac = accs.find(x => x.id == r.accId); if (beforeOpen(ac, f.d)) return false;
  let o;
  if (f.t == 'g') {
    const vd = f.pc == 'DOP' ? a : parseFloat(f.vdop); if (!(vd > 0)) return fail('Escribe el equivalente en DOP.');
    if (!(await enoughOrAsk(ac, a, f.d))) return false;
    const home = tiedAcc(r.goalId);
    o = { t: 'g', goalId: r.goalId, home: home && home.id, accId: r.accId, d: f.d, w: myPerson() || defaultWho(), a, cu: f.pc, r: f.pc == 'DOP' ? 1 : vd / a, v: vd, n: 'Recurrente: ' + r.name, c: 'Aporte a meta', rec: r.id };
  } else if (f.t == 'tr') {
    const aTo = f.pc == f.tc ? a : parseFloat(f.amtTo); if (!(aTo > 0)) return fail('Escribe el monto que entra.');
    if (beforeOpen(accs.find(x => x.id == r.accIdTo), f.d)) return false;
    if (!(await enoughOrAsk(ac, a, f.d))) return false;
    o = { t: 'tr', d: f.d, accId: r.accId, accIdTo: r.accIdTo, a, aTo, n: 'Recurrente: ' + r.name, rec: r.id };
  } else {
    const rt = f.pc == 'DOP' ? 1 : parseFloat(f.rate); if (!(rt > 0)) return fail('Revisa la tasa.');
    if (r.t == 'e' && !(await enoughOrAsk(ac, a, f.d))) return false;
    o = { t: r.t, d: f.d, c: r.c, sub: r.sub, w: r.w, accId: r.accId, a, aa: a, cu: f.pc, r: rt, v: round2(a * rt), n: 'Recurrente: ' + r.name + (f.fx != f.pc ? ` (base ${money(f.base, f.fx)})` : ''), rec: r.id };
  }
  dlg.close(); saveTx(o, { noRender: true }); saveRec(recMarkDone(recs.find(x => x.id == f.id), f.date)); toast('Confirmado', { kind: 'ok' });
  return false;
}
async function skipRec(id, date) { const r = recs.find(x => x.id == id); if (!r || !(await ask('No se registrará nada para esta fecha.', { title: '¿Omitir este pago?', ok: 'Omitir' }))) return; saveRec(recMarkDone(r, date)); toast('Omitido'); }

// ============ metas ============
function reassignContrib(id, goalId) {
  if (!goalId) return; const x = txs.find(t => t.id == id), g = goals.find(q => q.id == goalId); if (!x || !g) return;
  saveTx({ ...x, goalId, home: g.accId }); toast('Aporte reasignado', { kind: 'ok' });
}
let gform = {};
function openGoalForm(id, focus) {
  const x = goals.find(g => g.id == id) || {}, pl = x.id ? goalPlan(x) : null, td = today();
  gform = { id: x.id, name: x.name || '', target: x.target || '', accId: x.accId || '', note: x.note || '', due: x.due || '', done: x.done || '',
    freq: pl ? pl.freq : '', amount: pl ? pl.amount : '', day: pl && pl.day != null ? pl.day : '', remind: !!(pl && pl.rec), recId: pl && pl.rec ? pl.rec.id : null, focus };
  drawGoalForm();
}
// Fechas de ejemplo y cálculo del plan mientras lo escribes
function goalPlanPreview(f) {
  if (!PLAN_FREQ[f.freq]) return '';
  const fc = goalForecast({ id: f.id || '_nueva', target: +f.target || 0, due: f.due }, { freq: f.freq, amount: +f.amount > 0 ? +f.amount : 1, day: planDay(f) }); // sin monto, igual calcula lo necesario para la fecha
  if (fc.reached) return '<p class="mini" style="margin:0">Esta meta ya está completa.</p>';
  const u = PLAN_FREQ[f.freq].u;
  let h = '';
  if (+f.amount > 0 && fc.date) h += `<p class="note" style="margin:0">Con <b>${money(+f.amount)}</b> ${PLAN_FREQ[f.freq].l} llegas alrededor del <b>${fdate(fc.date, 1)}</b> (${fc.n} aporte${fc.n == 1 ? '' : 's'}).</p>`;
  if (f.due && fc.need) h += `<p class="mini" style="margin:0">Para llegar el ${fdate(f.due, 1)} necesitas <b>${money(fc.need)}</b> cada ${u}. <button type="button" class="link" style="display:inline;padding:0 4px;min-height:0" onclick="gform.amount='${Math.ceil(fc.need)}';drawGoalForm()">Usar ${money(Math.ceil(fc.need))}</button></p>`;
  return h;
}
const planDay = f => f.freq == 'semanal' ? (f.day !== '' && f.day != null ? +f.day : new Date(today() + 'T12:00:00').getDay()) : f.freq == 'mensual' ? (f.day || +today().slice(8, 10) > 28 ? (f.day || 'ultimo') : +today().slice(8, 10)) : 1;
function drawGoalForm() {
  const f = gform, ok = accs.filter(a => !isDebtAcc(a) && a.currency == 'DOP'), dy = planDay(f);
  const dayField = f.freq == 'semanal' ? `<label>Día<select onchange="gform.day=this.value;drawGoalForm()">${WEEKDAYS.map((w, i) => `<option value="${i}"${dy == i ? ' selected' : ''}>${w}</option>`).join('')}</select></label>`
    : f.freq == 'mensual' ? `<label>Día del mes<select onchange="gform.day=this.value;drawGoalForm()"><option value="ultimo"${dy == 'ultimo' ? ' selected' : ''}>Último día</option>${[...Array(28)].map((_, i) => `<option value="${i + 1}"${dy == i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : '';
  dlg.innerHTML = `<form onsubmit="return svGoal(event)"><h2>${f.id ? 'Editar meta' : 'Nueva meta'}${f.done ? ' ' + pill('Cumplida', 'in') : ''}</h2>
<label>Nombre<input required value="${esc(f.name)}" oninput="gform.name=this.value" placeholder="Ej: Fondo de emergencia, Viaje…"></label>
<div class="two"><label>Monto objetivo (DOP)<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.target)}" oninput="gform.target=this.value" onchange="drawGoalForm()"></label>
<label>Para cuándo (opcional)<input type="date" value="${esc(f.due)}" onchange="gform.due=this.value;drawGoalForm()"></label></div>
${ok.length ? `<label>Cuenta donde está este ahorro<select required onchange="gform.accId=this.value"><option value="" disabled${ok.some(a => a.id == f.accId) ? '' : ' selected'}>Elige una cuenta…</option>${ok.map(a => `<option value="${a.id}"${f.accId == a.id ? ' selected' : ''}>${esc(a.name)} · ${money(acctBalance(a), a.currency)}</option>`).join('')}</select></label>`
      : `<p class="note">Toda meta va atada a una cuenta en pesos (no tarjetas). Primero agrégala en Cuentas.</p>`}
<div class="card" id="gf-plan" style="margin:0;padding:12px;box-shadow:none;background:var(--soft);border:0"><h2 style="font-size:14px;margin-bottom:8px"><i class="icon-calendar-days"></i> Plan de aportes</h2>
<div class="two"><label>¿Cada cuánto?<select onchange="gform.freq=this.value;gform.day='';drawGoalForm()"><option value=""${!f.freq ? ' selected' : ''}>Sin plan</option>${Object.entries(PLAN_FREQ).map(([k, v]) => `<option value="${k}"${f.freq == k ? ' selected' : ''}>${v.l[0].toUpperCase() + v.l.slice(1)}</option>`).join('')}</select></label>
<label>¿Cuánto cada vez?<input type="number" inputmode="decimal" step="0.01" min="0" value="${esc(f.amount)}" oninput="gform.amount=this.value" onchange="drawGoalForm()" ${f.freq ? '' : 'disabled'} placeholder="${f.freq ? 'Ej: 2000' : '—'}"></label></div>
${dayField ? `<div style="margin-top:8px">${dayField}</div>` : ''}
<div style="display:grid;gap:6px;margin-top:8px">${goalPlanPreview(f)}</div>
${f.freq ? `<label class="toggle" style="margin-top:8px"><input type="checkbox" ${f.remind ? 'checked' : ''} onchange="gform.remind=this.checked"> Recordarme cada aporte (sale en Pendientes para confirmarlo)</label>` : '<p class="mini" style="margin:6px 0 0">Con un plan, la app te dice cuándo la cumples y si vas a tiempo.</p>'}</div>
<input value="${esc(f.note)}" oninput="gform.note=this.value" placeholder="Nota (opcional)" aria-label="Nota">
${f.id ? `<div class="seg sm">${f.done ? `<button type="button" onclick="reopenGoal('${f.id}')"><i class="icon-rotate-ccw"></i> Reactivar</button>` : `<button type="button" onclick="completeGoal('${f.id}','reached')"><i class="icon-party-popper"></i> Cumplida</button><button type="button" onclick="completeGoal('${f.id}','closed')"><i class="icon-archive"></i> Ya no la necesito</button>`}</div>` : ''}
${footer(f.id, `delGoal('${f.id}')`)}</form>`;
  dlgShow();
  if (f.focus == 'plan') { f.focus = ''; setTimeout(() => { const el = $('gf-plan'); if (el) el.scrollIntoView({ block: 'center' }); }, 80); }
}
async function svGoal(e) {
  e.preventDefault(); const f = gform, t = parseFloat(f.target), amt = parseFloat(f.amount);
  if (!(t > 0)) return fail('Escribe un monto objetivo mayor que cero.');
  const na = accs.find(a => a.id == f.accId && !isDebtAcc(a) && a.currency == 'DOP');
  if (!na) return fail('Elige la cuenta donde está este ahorro.');
  if (f.freq && !(amt > 0)) return fail('Escribe cuánto vas a aportar cada vez (o elige “Sin plan”).');
  const prev = f.id && goals.find(g => g.id == f.id);
  if (prev && (prev.accId || '') != (f.accId || '')) {
    const sv = goalProgress(prev).saved;
    if (sv > 0 && !prev.done) {
      if (freeBal(na) < sv - 0.005) return fail(`“${na.name}” no tiene saldo libre para los ${money(sv)} de esta meta.`);
      if (!(await ask(`Los ${money(sv)} ahorrados pasarán a contarse dentro de “${na.name}” y saldrán de la cuenta anterior.`, { title: '¿Cambiar de cuenta?', ok: 'Cambiar' }))) return false;
    }
  }
  const id = f.id || uid(), plan = f.freq ? { freq: f.freq, amount: round2(amt), day: planDay(f) } : null;
  saveGoal({ id, name: f.name.trim(), target: t, accId: f.accId, note: f.note.trim(), due: f.due || '', plan });
  // aporte automático (Recurrentes) al día con el plan
  const r = f.recId && recs.find(x => x.id == f.recId);
  if (plan && f.remind) saveRec({ ...(r || {}), id: r ? r.id : undefined, name: r ? r.name : 'Aporte a ' + f.name.trim(), t: 'g', goalId: id, accId: (r && accs.some(a => a.id == r.accId)) ? r.accId : f.accId, amount: plan.amount, currency: 'DOP', freq: plan.freq, day: plan.day, startDate: r ? r.startDate : today(), active: true, w: (r && r.w) || defaultWho() }, { noRender: true });
  else if (r && (!plan || !f.remind)) saveRec({ ...r, active: false }, { noRender: true });
  dlg.close(); render(); toast(f.id ? 'Meta guardada' : 'Meta creada', { kind: 'ok' }); return false;
}
// Cumplida (la lograste) o cerrada (ya no la necesitas): deja de contar como activa y libera lo apartado
async function completeGoal(id, how) {
  const g = goals.find(x => x.id == id); if (!g) return;
  const p = goalProgress(g), acc = accs.find(a => a.id == g.accId), rr = recs.filter(r => r.t == 'g' && r.goalId == id && r.active !== false);
  const ok = await ask((how == 'reached' ? `“${g.name}” pasa a tus metas cumplidas y deja de contar como activa.` : `“${g.name}” se cierra y deja de contar como activa.`)
    + (p.saved > 0 ? `\n\nLos ${money(p.saved)} apartados quedan libres en “${acc ? acc.name : 'su cuenta'}”. Si ya los gastaste, anota el gasto.` : '')
    + (rr.length ? `\nSu aporte automático se pausa.` : '') + '\n\nPuedes reactivarla cuando quieras.', { title: how == 'reached' ? '¿Marcar como cumplida?' : '¿Cerrar esta meta?', ok: how == 'reached' ? 'Sí, la cumplí' : 'Cerrar meta' });
  if (!ok) return;
  rr.forEach(r => saveRec({ ...r, active: false }, { noRender: true }));
  saveGoal({ ...g, done: today(), doneHow: how }); if (dlg.open) dlg.close();
  if (how == 'reached') confetti();
  toast(how == 'reached' ? '¡Meta cumplida! 🎉' : 'Meta cerrada', { kind: 'ok', ...(p.saved > 0 && acc ? { action: 'Anotar el gasto', ms: 9000, onAction: () => { openForm(); Object.assign(fm, { a: String(p.saved), accId: acc.id, sub: g.name.slice(0, 40) }); drawForm(); } } : {}) });
}
async function reopenGoal(id) {
  const g = goals.find(x => x.id == id); if (!g) return; const p = goalProgress(g), acc = accs.find(a => a.id == g.accId);
  if (acc && p.saved > 0 && freeBal(acc) < p.saved - 0.005 && !(await ask(`En “${acc.name}” ya no hay ${money(p.saved)} libres para apartar. Si la reactivas, el saldo libre quedará en negativo hasta que corrijas los aportes.`, { title: '¿Reactivar igual?', ok: 'Reactivar' }))) return;
  saveGoal({ ...g, done: '', doneHow: '' }); if (dlg.open) dlg.close(); toast('Meta reactivada', { kind: 'ok' });
}
async function delGoal(id) { if (!(await ask('El dinero ahorrado se queda en la cuenta; solo deja de estar apartado.', { title: '¿Borrar esta meta?', ok: 'Borrar', danger: true }))) return; removeItem('goal', id); dlg.close(); render(); toast('Meta borrada'); }
let cform = {};
const tiedAcc = gid => { const g = goals.find(x => x.id == gid); return g && accs.find(a => a.id == g.accId && !isDebtAcc(a)); };
function syncGoalAcc() { const t = tiedAcc(cform.goalId); if (t && !cform.id) cform.accId = t.id; else if (!accs.some(a => a.id == cform.accId)) cform.accId = accs[0].id; }
function needTie(gid) { if (tiedAcc(gid)) return false; toast('Esta meta no está atada a una cuenta. Elige la cuenta donde está el ahorro.', { kind: 'err' }); openGoalForm(gid); return true; }
function pickGoal(gid) { cform.goalId = gid; if (needTie(gid)) return; syncGoalAcc(); drawContribForm(); }
// openContribForm(meta) nuevo; openContribForm(meta, id) edita un aporte o retiro
function openContribForm(goalId, id) {
  const x = id && txs.find(t => t.id == id);
  if (!x && !activeGoals().length) return fail(goals.length ? 'Todas tus metas están cumplidas o cerradas. Crea una nueva en Más → Metas.' : 'Primero crea una meta en Más → Metas.');
  if (!accs.length) return fail('Primero crea una cuenta.');
  const g0 = goals.find(q => q.id == (x ? x.goalId : goalId) && (x || !q.done)) || activeGoals()[0];
  if (x) cform = { id: x.id, goalId: g0.id, date: x.d, dir: x.v < 0 ? 'out' : 'in', accId: x.accId, amount: Math.abs(x.a), vdop: Math.abs(x.v), w: x.w || defaultWho(), note: x.n || '', cr: x.cr, rec: x.rec };
  else cform = { goalId: g0.id, date: today(), dir: 'in', accId: accs[0].id, amount: '', vdop: '', w: defaultWho(), note: '' };
  if (needTie(g0.id)) return; syncGoalAcc(); drawContribForm();
}
function drawContribForm() {
  const f = cform, acc = accs.find(a => a.id == f.accId), fx = acc && acc.currency != 'DOP', h = tiedAcc(f.goalId), other = h && f.accId != h.id;
  dlg.innerHTML = `<form onsubmit="return svContrib(event)"><h2>${f.id ? 'Editar aporte' : 'Nuevo movimiento'}</h2>${f.id ? '' : mvTabs('g')}
<div class="seg"><button type="button" class="${f.dir == 'in' ? 'on' : ''}" onclick="cform.dir='in';drawContribForm()">Cuenta → Meta</button><button type="button" class="${f.dir == 'out' ? 'on' : ''}" onclick="cform.dir='out';drawContribForm()">Meta → Cuenta</button></div>
<label>Meta<select onchange="pickGoal(this.value)">${goals.filter(g => !g.done || g.id == f.goalId).map(g => `<option value="${g.id}"${g.id == f.goalId ? ' selected' : ''}>${esc(g.name)} · ${money(goalProgress(g).saved)}</option>`).join('')}</select></label>
<label>${f.dir == 'in' ? 'Cuenta de origen' : 'Cuenta destino'}<select onchange="cform.accId=this.value;drawContribForm()">${accs.map(a => accOpt(a, f.accId, f.date)).join('')}</select></label>
<p class="mini" style="margin:0">${h ? (other ? 'La meta está en “' + esc(h.name) + '”: el dinero se mueve entre las dos cuentas.' : 'El dinero ya está en “' + esc(h.name) + '”; solo se aparta para la meta.') : ''}</p>
<div class="amount"><input type="number" inputmode="decimal" step="0.01" min="0.01" required placeholder="0.00" aria-label="Monto" value="${esc(f.amount)}" oninput="cform.amount=this.value"><select disabled aria-label="Moneda"><option>${acc ? acc.currency : 'DOP'}</option></select></div>
${fx ? `<label>Equivale en DOP<input type="number" inputmode="decimal" step="0.01" min="0.01" required value="${esc(f.vdop)}" oninput="cform.vdop=this.value"></label>` : ''}
<div class="two"><label>Fecha<input type="date" required value="${esc(f.date)}" onchange="cform.date=this.value;drawContribForm()"></label><label>Quién<select onchange="cform.w=this.value">${opts(cfg.people, f.w)}</select></label></div>
<input value="${esc(f.note)}" oninput="cform.note=this.value" placeholder="Nota (opcional)" aria-label="Nota">
${footer(f.id, `delTx('${f.id}',{msg:'Aporte borrado'})`)}</form>`;
  dlgShow();
}
async function svContrib(e) {
  e.preventDefault(); if (needTie(cform.goalId)) return false;
  const f = cform, acc = accs.find(a => a.id == f.accId), a = parseFloat(f.amount);
  if (!acc || !(a > 0)) return fail('Escribe un monto mayor que cero.');
  const fx = acc.currency != 'DOP', vd = fx ? parseFloat(f.vdop) : a;
  if (!(vd > 0)) return fail('Escribe el equivalente en DOP.');
  const hm = tiedAcc(f.goalId);
  for (const x of [acc, hm]) if (beforeOpen(x, f.date)) return false;
  if (f.dir == 'out') {
    const g = goals.find(x => x.id == f.goalId), saved = without(f.id, () => goalProgress(g).saved);
    if (vd > saved + 0.005) return fail(`No hay suficiente en la meta “${g.name}”. Ahorrado: ${money(saved)}.`);
    if (hm && hm.id != acc.id && vd > acctBalance(hm, f.date) + 0.005) return fail(`La cuenta “${hm.name}” no tiene ${money(vd)} para entregar.`);
  } else if (!(await enoughOrAsk(acc, a, f.date, f.id))) return false;
  const sg = f.dir == 'out' ? -1 : 1; dlg.close();
  const o = { id: f.id, t: 'g', goalId: f.goalId, home: (hm || {}).id, accId: f.accId, d: f.date, w: f.w, a: sg * a, cu: acc.currency, r: fx ? vd / a : 1, v: sg * vd, n: f.note.trim(), c: sg > 0 ? 'Aporte a meta' : 'Retiro de meta', cr: f.cr };
  if (f.rec) o.rec = f.rec;
  saveTx(o); toast(f.id ? 'Cambios guardados' : 'Guardado', { kind: 'ok' });
  return false;
}

// ============ saldar cuentas entre ustedes ============
let sf2 = {};
function openSettle(from, to, amount, id) {
  if (cfg.people.length < 2) return fail('Agrega al menos dos personas en Ajustes.');
  const x = id && txs.find(t => t.id == id);
  sf2 = x ? { id: x.id, from: x.w, to: x.to, amount: x.v, date: x.d, note: x.n || '', cr: x.cr }
    : { from: from || cfg.people[1], to: to || cfg.people[0], amount: amount || '', date: today(), note: '' };
  if (sf2.from == sf2.to) sf2.to = cfg.people.find(p => p != sf2.from);
  drawSettle();
}
function drawSettle() {
  const f = sf2;
  dlg.innerHTML = `<form onsubmit="return svSettle(event)"><h2>${f.id ? 'Editar pago entre ustedes' : 'Saldar cuentas'}</h2>
<p class="note">Registra cuando uno le paga al otro lo que le debía de los gastos compartidos. No mueve dinero de tus cuentas en la app; si fue una transferencia entre cuentas, anótala también en Transferir.</p>
<div class="two"><label>Pagó<select onchange="sf2.from=this.value">${opts(cfg.people, f.from)}</select></label><label>A<select onchange="sf2.to=this.value">${opts(cfg.people, f.to)}</select></label></div>
<div class="amount"><input type="number" inputmode="decimal" step="0.01" min="0.01" required placeholder="0.00" aria-label="Monto" value="${esc(f.amount)}" oninput="sf2.amount=this.value"><select disabled><option>DOP</option></select></div>
<label>Fecha<input type="date" required value="${esc(f.date)}" onchange="sf2.date=this.value"></label>
<input value="${esc(f.note)}" oninput="sf2.note=this.value" placeholder="Nota (opcional)" aria-label="Nota">
${footer(f.id, `delTx('${f.id}',{msg:'Pago borrado'})`)}</form>`;
  dlgShow();
}
function svSettle(e) {
  e.preventDefault(); const f = sf2, a = parseFloat(f.amount);
  if (f.from == f.to) return fail('Elige dos personas distintas.');
  if (!(a > 0)) return fail('Escribe un monto mayor que cero.');
  saveTx({ id: f.id, t: 'st', d: f.date, w: f.from, to: f.to, a, v: a, cu: 'DOP', r: 1, n: f.note.trim(), cr: f.cr });
  dlg.close(); toast('Pago registrado', { kind: 'ok' }); return false;
}

// ============ categorías y personas ============
let ce = {};
function openCatEdit(t, n) {
  const c = cfg.cats.find(x => x.t == t && x.n == n);
  ce = { t, old: c ? c.n : null, n: c ? c.n : '', icon: c ? c.icon : 'tag', subs: [...((cfg.subs || {})[n] || [])], split: ((cfg.catSplits || {})[n] || '') };
  drawCatEdit();
}
function drawCatEdit() {
  const f = ce, used = f.old ? txs.filter(x => x.c == f.old && x.t == f.t).length : 0;
  dlg.innerHTML = `<form onsubmit="return svCat(event)"><h2>${f.old ? 'Editar' : 'Nueva'} categoría de ${f.t == 'e' ? 'egreso' : 'ingreso'}</h2>
<label>Nombre<input required value="${esc(f.n)}" oninput="ce.n=this.value"></label>
${f.old && used ? `<p class="mini" style="margin:0">Si cambias el nombre, se actualizan sus ${used} movimientos.</p>` : ''}
<small class="mut">Ícono</small><div class="icogrid">${ICONS.map(i => `<button type="button" aria-label="${i}" class="${i == f.icon ? 'on' : ''}" onclick="ce.icon='${i}';drawCatEdit()"><i class="icon-${i}"></i></button>`).join('')}</div>
<small class="mut">Subcategorías (opcional): aparecen como botones al anotar</small>
<div class="tags" style="margin:0">${f.subs.map((s, i) => `<button type="button" onclick="ce.subs.splice(${i},1);drawCatEdit()">${esc(s)} <i class="icon-x"></i></button>`).join('') || '<small class="mut">Ninguna</small>'}</div>
<div class="add"><input id="subin" placeholder="Ej: Supermercado, Restaurantes…" onkeydown="if(event.key=='Enter'){event.preventDefault();addSub()}"><button type="button" onclick="addSub()">Agregar</button></div>
${f.t == 'e' && cfg.people.length > 1 ? `<div><small class="mut">División por defecto en pareja</small><div class="chips" style="margin-top:4px">${[['', 'Personal'], ['half', 'Siempre compartido']].map(([v, l]) => `<button type="button" class="${f.split == v ? 'on' : ''}" onclick="ce.split='${v}';drawCatEdit()">${l}</button>`).join('')}</div></div>` : ''}
${footer(f.old, `delCat()`)}</form>`;
  dlgShow();
}
function addSub() { const el = $('subin'), v = el.value.trim(); if (!v) return; if (ce.subs.some(s => s.toLowerCase() == v.toLowerCase())) return fail('Ya existe.'); ce.n = ce.n || ''; ce.subs.push(v); drawCatEdit(); setTimeout(() => $('subin') && $('subin').focus(), 30); }
function svCat(e) {
  e.preventDefault(); const f = ce, n = f.n.trim(); if (!n) return fail('Escribe un nombre.');
  if (cfg.cats.some(x => x.t == f.t && x.n.toLowerCase() == n.toLowerCase() && x.n != f.old)) return fail('Ya existe una categoría con ese nombre.');
  const c = deep(cfg); c.subs = c.subs || {};
  if (f.old) {
    c.cats = c.cats.map(x => x.t == f.t && x.n == f.old ? { ...x, n, icon: f.icon } : x);
    if (n != f.old) {
      delete c.subs[f.old];
      if (f.t == 'e') {
        if (c.budgetCats && c.budgetCats[f.old] != null) { c.budgetCats[n] = c.budgetCats[f.old]; delete c.budgetCats[f.old]; }
        for (const o of Object.values(c.budgetOverrides || {})) if (o.cats && o.cats[f.old] != null) { o.cats[n] = o.cats[f.old]; delete o.cats[f.old]; }
      }
      bulkTxs(txs.filter(x => x.c == f.old && x.t == f.t).map(x => ({ ...x, c: n })));
      recs.filter(r => r.c == f.old && r.t == f.t).forEach(r => saveRec({ ...r, c: n }, { noRender: true }));
    }
  } else c.cats.push({ n, t: f.t, icon: f.icon });
  if (f.subs.length) c.subs[n] = f.subs; else delete c.subs[n];
  c.catSplits = c.catSplits || {};
  if (f.old && n != f.old) delete c.catSplits[f.old];
  if (f.t == 'e' && f.split) c.catSplits[n] = f.split; else delete c.catSplits[n];
  saveCfg(c); dlg.close(); toast('Categoría guardada', { kind: 'ok' }); return false;
}
async function delCat() { dlg.close(); await rm(ce.t == 'i' ? 'ci' : 'ce', ce.old); }
let pe = {};
function openPersonEdit(n) {
  pe = { old: n, n };
  dlg.innerHTML = `<form onsubmit="return svPerson(event)"><h2>Editar persona</h2>
<label>Nombre<input required value="${esc(n)}" oninput="pe.n=this.value"></label>
<p class="mini" style="margin:0">Al cambiar el nombre se actualizan todos sus movimientos y recurrentes.</p>
${footer(true, `dlg.close();rm('people',pe.old)`)}</form>`;
  dlgShow();
}
function svPerson(e) {
  e.preventDefault(); const n = pe.n.trim(), old = pe.old; if (!n) return fail('Escribe un nombre.');
  if (n != old && cfg.people.some(p => p.toLowerCase() == n.toLowerCase())) return fail('Ya existe esa persona.');
  if (n != old) renamePerson(old, n);
  dlg.close(); return false;
}
function renamePerson(old, n) {
  const c = deep(cfg); c.people = c.people.map(p => p == old ? n : p); if (!c.people.includes(n)) c.people.push(n);
  if (c.alertsOff && c.alertsOff[old] && !c.alertsOff[n]) { c.alertsOff[n] = c.alertsOff[old]; delete c.alertsOff[old]; } // sus avisos silenciados se van con el nombre
  bulkTxs(txs.filter(x => x.w == old || x.byName == old || x.to == old || x.split == 'for:' + old).map(x => ({ ...x, w: x.w == old ? n : x.w, byName: x.byName == old ? n : x.byName, ...(x.to == old ? { to: n } : {}), ...(x.split == 'for:' + old ? { split: 'for:' + n } : {}) })));
  recs.filter(r => r.w == old).forEach(r => saveRec({ ...r, w: n }, { noRender: true }));
  if (myPerson() == old) { setMyPerson(n); if (cloudOn() && window.Cloud.setMyName) window.Cloud.setMyName(n); }
  saveCfg(c); toast('Nombre actualizado', { kind: 'ok' });
}
function ad(k) {
  const el = $('a-' + k), v = el.value.trim(); if (!v) return;
  const c = deep(cfg), u = k == 'cur' ? v.toUpperCase() : v;
  if (k == 'cur' && !CUR_RE.test(u)) return fail('Usa el código de 3 letras de la moneda (ej: USD, EUR, CAD).');
  if (c[k].some(x => x.toLowerCase() == u.toLowerCase()) || u == 'DOP') return fail('Ya existe.');
  c[k] = [...c[k], u]; saveCfg(c); toast('Agregado', { kind: 'ok' });
}
async function rm(k, n) {
  const used = k == 'people' ? txs.filter(x => x.w == n).length : k == 'cur' ? txs.filter(x => x.cu == n).length + accs.filter(a => a.currency == n).length : txs.filter(x => x.c == n && x.t == (k == 'ci' ? 'i' : 'e')).length;
  if (!(await ask(used ? `“${n}” tiene ${used} movimientos o cuentas. Se conservan, pero ya no podrás elegirla.` : `Se quitará “${n}”.`, { title: '¿Borrar?', ok: 'Borrar', danger: true }))) return;
  const c = deep(cfg);
  if (k == 'ci' || k == 'ce') {
    const t = k == 'ci' ? 'i' : 'e'; c.cats = c.cats.filter(x => !(x.t == t && x.n == n));
    if (t == 'e') { delete (c.budgetCats || {})[n]; for (const o of Object.values(c.budgetOverrides || {})) if (o.cats) delete o.cats[n]; tidyOverrides(c); }
  } else c[k] = c[k].filter(x => x != n);
  saveCfg(c); toast('Borrado');
}
function setRefRate(cu, v) { const n = parseFloat(v), c = deep(cfg); c.rates = c.rates || {}; if (n > 0) c.rates[cu] = n; else delete c.rates[cu]; saveCfg(c); toast('Tasa de ' + cu + ' guardada', { kind: 'ok' }); }

// ============ respaldo ============
const pack = () => JSON.stringify({ app: 'mis-finanzas', v: 6, ...snapshot() });
function mergeCfg(mine, theirs, theirsNewer) {
  const base = theirsNewer ? deep(theirs) : deep(mine), other = theirsNewer ? mine : theirs;
  for (const c of other.cats || []) if (!base.cats.some(x => x.n == c.n && x.t == c.t)) base.cats.push(c);
  for (const k of ['people', 'cur', 'accTypes']) base[k] = [...new Set([...(base[k] || []), ...(other[k] || [])])];
  base.shortcuts = [...(base.shortcuts || []), ...(other.shortcuts || []).filter(x => !(base.shortcuts || []).some(y => y.id == x.id))];
  base.subs = { ...(other.subs || {}), ...(base.subs || {}) };
  base.rates = { ...(other.rates || {}), ...(base.rates || {}) };
  return base;
}
async function merge(s, rep) {
  let o; try { o = JSON.parse(s); } catch (e) { return fail('El texto no es un respaldo válido.'); }
  if (!o || o.app != 'mis-finanzas') return fail('Eso no es un respaldo de Mis finanzas.');
  const inc = cleanState(o), wasEmpty = !hasLocalData(), before = new Map(getAllItems().map(x => [x.id, x.u + ':' + (x.del || 0)]));
  if (rep) {
    if (!(await ask(cloudOn() ? 'Se reemplaza lo de este teléfono y se envía a la nube del hogar.' : 'Se reemplaza todo lo de este teléfono.', { title: '¿Reemplazar todo?', ok: 'Reemplazar', danger: true }))) return;
    if (cloudOn()) window.Cloud.wipeAll(getAllItems().filter(x => !inc.txs.concat(inc.accs, inc.adjs, inc.recs, inc.goals, inc.trash, inc.debts, inc.assets).some(y => y.id == x.id)));
    setState({ ...inc, cfgT: now() }); toast('Respaldo cargado', { kind: 'ok' });
  } else {
    const lu = x => x.u || x.createdAt || 0;
    const mrg = (mine, theirs) => { const m = new Map(mine.map(x => [x.id, x])); theirs.forEach(x => { const y = m.get(x.id); if (!y || lu(x) > lu(y)) m.set(x.id, x); }); return [...m.values()]; };
    const d = { ...dels }; Object.entries(inc.dels).forEach(([k, v]) => d[k] = Math.max(v, d[k] || 0));
    let a = 0, u = 0; const m = new Map(txs.map(x => [x.id, x]));
    inc.txs.forEach(x => { const y = m.get(x.id); if (!y) { m.set(x.id, x); a++; } else if ((x.u || 0) > (y.u || 0)) { m.set(x.id, x); u++; } });
    const tm = new Map(trash.map(x => [x.id, x])); inc.trash.forEach(x => { const y = tm.get(x.id); if (!y || (x.del || 0) > (y.del || 0)) tm.set(x.id, x); });
    const bm = new Map(bin.map(x => [x.id, x])); inc.bin.forEach(x => { const y = bm.get(x.id); if (!y || (x.del || 0) > (y.del || 0)) bm.set(x.id, x); }); bin = [...bm.values()];
    Object.entries(d).forEach(([k, v]) => { const y = m.get(k); if (y && v >= (y.u || 0)) { tm.set(k, { ...y, del: v }); m.delete(k); } });
    dels = d; txs = [...m.values()]; trash = [...tm.values()].filter(x => !(m.has(x.id) && (m.get(x.id).u || 0) > (x.del || 0)));
    const alive = x => !(d[x.id] && d[x.id] >= lu(x));
    accs = mrg(accs, inc.accs).filter(alive); adjs = mrg(adjs, inc.adjs).filter(alive); recs = mrg(recs, inc.recs).filter(alive); goals = mrg(goals, inc.goals).filter(alive);
    debts = mrg(debts, inc.debts).filter(alive); assets = mrg(assets, inc.assets).filter(alive);
    const live = new Set([...accs, ...adjs, ...recs, ...goals, ...debts, ...assets].map(x => x.id)); bin = bin.filter(x => !live.has(x.id)); purgeOld();
    cfg = wasEmpty ? inc.cfg : mergeCfg(cfg, inc.cfg, inc.cfgT > cfgT); cfgT = now();
    toast(`Listo: ${a} movimientos nuevos y ${u} actualizados.`, { kind: 'ok', ms: 5000 });
  }
  local();
  if (cloudOn()) { window.Cloud.pushItems(getAllItems().filter(x => before.get(x.id) != x.u + ':' + (x.del || 0))); cloudCfg(); }
  render();
}
function download(filename, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  try {
    const file = new File([blob], filename, { type: mime });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: filename }).catch(() => { });
  } catch (e) { }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// Recordatorio de respaldo: se guarda cuándo fue el último
const markBackup = () => { try { localStorage.setItem('fin_lastbk', String(Date.now())); localStorage.removeItem('fin_bk_snooze'); } catch (e) { } };
function bk() { download('finanzas-respaldo-' + today() + '.json', pack(), 'application/json'); markBackup(); }
function cp() {
  const t = pack(), ok1 = () => { markBackup(); toast('Respaldo copiado. Pégalo en WhatsApp, un correo o la otra app.', { kind: 'ok' }); };
  const fb = () => { const ta = $('paste'); if (!ta) return fail('No se pudo copiar.'); ta.closest('details') && (ta.closest('details').open = true); ta.value = t; ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ok ? ok1() : toast('Copia el texto de la caja (mantén presionado → Copiar).'); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok1, fb); else fb(); } catch (e) { fb(); }
}
function fi(el) { const f = el.files[0]; if (f) f.text().then(t => merge(t, $('rp').checked)); el.value = ''; }

// ============ Excel (la librería se carga solo al usarla) ============
function loadScript(src) { return new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ko(); }; document.head.appendChild(s); }); }
async function xl() {
  const a = fl(); if (!a.length) return fail('No hay ingresos ni egresos para exportar con los filtros de Movimientos.');
  try { if (typeof XLSX == 'undefined') await loadScript('vendor/xlsx.mini.min.js'); } catch (e) { return fail('No se pudo cargar el exportador de Excel. Revisa tu conexión.'); }
  const rows = a.map(x => ({ Fecha: x.d, Tipo: x.t == 'i' ? 'Ingreso' : 'Egreso', Categoría: x.c, Detalle: x.sub || '', Persona: x.w, 'Para quién': splitLabel(x), 'Anotado por': x.byName || '', Cuenta: (accs.find(c => c.id == x.accId) || {}).name || '', Monto: x.a, Moneda: x.cu || 'DOP', Tasa: x.r, 'Monto en DOP': x.v, Nota: x.n || '' }));
  const cat = {}; a.forEach(x => { const k = x.t + '|' + x.c; cat[k] = (cat[k] || 0) + x.v; });
  const res = Object.entries(cat).map(([k, v]) => ({ Tipo: k[0] == 'i' ? 'Ingreso' : 'Egreso', Categoría: k.slice(2), 'Total DOP': round2(v) })).sort((p, q) => p.Tipo.localeCompare(q.Tipo) || q['Total DOP'] - p['Total DOP']);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Movimientos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(res), 'Resumen');
  download('finanzas-' + today() + '.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
