const API_BASE = '/api';

function fmt(n) { return '$ ' + Math.round(Number(n)).toLocaleString('es-CO').replace(/,/g, '.'); }
function getToken()   { return localStorage.getItem('z_token'); }
function getUsuario() { try { return JSON.parse(localStorage.getItem('z_usuario')); } catch { return null; } }
function setSession(t, u) { localStorage.setItem('z_token', t); localStorage.setItem('z_usuario', JSON.stringify(u)); }
function clearSession() { localStorage.removeItem('z_token'); localStorage.removeItem('z_usuario'); }

async function api(endpoint, opts = {}) {
  const token = getToken();
  const res = await fetch(API_BASE + endpoint, {
    ...opts,
    headers: {
      ...(opts.body && !(opts.body instanceof FormData) ? {'Content-Type':'application/json'} : {}),
      ...(token ? {'Authorization':'Bearer '+token} : {}),
      ...(opts.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error en la solicitud');
  return data;
}

// API con FormData (para subir fotos)
async function apiForm(endpoint, formData, method = 'POST') {
  const token = getToken();
  const res = await fetch(API_BASE + endpoint, {
    method,
    headers: token ? {'Authorization':'Bearer '+token} : {},
    body: formData
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error al subir archivo');
  return data;
}

function toast(msg, tipo = 'ok', dur = 3500) {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.id='toast-wrap'; wrap.className='toast-wrap'; document.body.appendChild(wrap); }
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = `<div class="toast-dot"></div><span>${msg}</span>`;
  wrap.appendChild(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transform='translateX(20px)'; el.style.transition='.2s'; setTimeout(()=>el.remove(),200); }, dur);
}

function modal(opts) {
  const { titulo='', cuerpo='', btnOk='Confirmar', btnCancel='Cancelar', onOk=()=>{}, claseOk='btn-primary' } = opts;
  document.getElementById('global-modal')?.remove();
  const ov = document.createElement('div');
  ov.id = 'global-modal'; ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal-box fadein"><div class="modal-title">${titulo}</div><div id="modal-body">${cuerpo}</div><div class="modal-footer"><button class="btn btn-ghost" id="m-cancel">${btnCancel}</button><button class="btn ${claseOk}" id="m-ok">${btnOk}</button></div></div>`;
  document.body.appendChild(ov);
  ov.querySelector('#m-cancel').onclick = () => ov.remove();
  ov.onclick = e => { if (e.target===ov) ov.remove(); };
  ov.querySelector('#m-ok').onclick = async () => {
    const btn = ov.querySelector('#m-ok'); btn.disabled=true; btn.textContent='Procesando...';
    try { await onOk(ov); ov.remove(); } catch(e) { btn.disabled=false; btn.textContent=btnOk; toast(e.message,'err'); }
  };
}

function loader(id, msg='Cargando...') {
  const el = document.getElementById(id);
  if (el) el.innerHTML = `<div class="loader-wrap"><div class="loader"></div><span>${msg}</span></div>`;
}

async function imprimirTicket(ventaId) {
  const v = await api(`/ventas/${ventaId}`);
  const fmtN = n => Math.round(n).toLocaleString('es-CO').replace(/,/g,'.');
  const win  = window.open('','_blank','width=440,height=700');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Ticket #${v.id}</title>
  <style>@page{margin:8mm;size:80mm auto}*{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Courier New',monospace;font-size:12px;padding:12px 8px;max-width:300px;margin:0 auto}
  .logo{text-align:center;margin-bottom:6px}.n{font-size:16px;font-weight:700;color:#3D2C8C;font-family:Georgia,serif}
  .sub{font-size:10px;color:#666;text-align:center}.hr{border:none;border-top:1px dashed #aaa;margin:7px 0}
  .row{display:flex;justify-content:space-between;margin:3px 0;font-size:11px}
  .tot{font-size:15px;font-weight:700}.pie{text-align:center;font-size:10px;color:#777;margin-top:14px}
  .btn-p{display:block;margin:16px auto 0;padding:10px 26px;background:#4F3BB5;color:white;border:none;border-radius:10px;font-size:13px;cursor:pointer}
  @media print{.btn-p{display:none}}</style></head><body>
  <div class="logo"><div class="n">✨ Almacén Zulema</div></div>
  <div class="sub">Ticket #${String(v.id).padStart(4,'0')} · ${v.fecha}</div>
  <div class="sub">Cajero: ${v.empleado}</div>
  <div class="hr"></div>
  ${v.items.map(it=>`<div class="row"><span>${it.producto}${it.talla?' T:'+it.talla:''} x${it.cantidad}</span><span>${fmtN(it.subtotal)}</span></div>`).join('')}
  <div class="hr"></div>
  <div class="row"><span>Subtotal</span><span>${fmtN(v.subtotal)}</span></div>
  ${v.recargo>0?`<div class="row"><span>Recargo ${v.metodo_pago}</span><span>${fmtN(v.recargo)}</span></div>`:''}
  <div class="hr"></div>
  <div class="row tot"><span>TOTAL</span><span>${fmtN(v.total)}</span></div>
  <div class="row" style="font-size:11px;margin-top:4px"><span>Pago</span><span>${v.metodo_pago.toUpperCase()}</span></div>
  <div class="hr"></div>
  <div class="pie">¡Gracias por tu compra!<br>Almacén Zulema</div>
  <button class="btn-p" onclick="window.print()">Imprimir</button>
  </body></html>`);
  win.document.close();
}

window.Z = { api, apiForm, fmt, toast, modal, loader, imprimirTicket, getToken, getUsuario, setSession, clearSession };
