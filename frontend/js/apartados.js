// ── APARTADOS ZULEMA ─────────────────────────────────────────────────────────
let apartadosCache = [], filtroAp = 'todos';

async function apartadosInit() {
  await cargarApartados();
}

async function cargarApartados() {
  Z.loader('apartados-lista');
  const qs = filtroAp==='todos' ? '' : `?estado=${filtroAp}`;
  apartadosCache = await Z.api('/apartados' + qs);
  renderStatsAp(); renderFiltrosAp(); renderListaAp();
}

function renderStatsAp() {
  const activos    = apartadosCache.filter(a=>a.estado==='activo').length;
  const vencidos   = apartadosCache.filter(a=>a.estado==='vencido').length;
  const completados= apartadosCache.filter(a=>a.estado==='completado').length;
  const saldo      = apartadosCache.filter(a=>['activo','vencido'].includes(a.estado)).reduce((s,a)=>s+a.saldo_pendiente,0);
  const el=document.getElementById('ap-stats'); if(!el) return;
  el.innerHTML=`
    <div class="kpi"><div class="kpi-lbl">Activos</div><div class="kpi-val morado">${activos}</div></div>
    <div class="kpi"><div class="kpi-lbl">Vencidos</div><div class="kpi-val rojo">${vencidos}</div></div>
    <div class="kpi"><div class="kpi-lbl">Completados</div><div class="kpi-val verde">${completados}</div></div>
    <div class="kpi"><div class="kpi-lbl">Saldo total</div><div class="kpi-val amber" style="font-size:16px">${Z.fmt(saldo)}</div></div>
  `;
}

function renderFiltrosAp() {
  const el=document.getElementById('ap-filtros'); if(!el) return;
  const opts=[{id:'todos',l:'Todos'},{id:'activo',l:'Activos'},{id:'vencido',l:'Vencidos'},{id:'completado',l:'Completados'}];
  el.innerHTML=opts.map(o=>`<span class="pill${o.id==='vencido'?' vencido':''}${filtroAp===o.id?' active':''}" onclick="apFiltro('${o.id}')">${o.l}</span>`).join('');
}

function apFiltro(f) { filtroAp=f; cargarApartados(); }

function renderListaAp() {
  const el=document.getElementById('apartados-lista'); if(!el) return;
  if (!apartadosCache.length) { el.innerHTML='<div class="loader-wrap">Sin apartados registrados</div>'; return; }
  el.innerHTML = apartadosCache.map(a => {
    const pagado = a.total-a.saldo_pendiente;
    const pct    = a.porcentaje_pago||0;
    const dr     = a.dias_restantes;
    const prods  = a.items?.map(it=>`${it.producto}${it.talla?' T:'+it.talla:''} x${it.cantidad}`).join(' · ')||'';
    let diasInfo = '';
    if (a.estado==='activo')  diasInfo = dr>0?`${dr} días restantes`:'Vence hoy';
    if (a.estado==='vencido') diasInfo = `Venció hace ${Math.abs(dr)} días`;
    const badgeCl = {activo:'badge-morado',vencido:'badge-rojo',completado:'badge-verde',cancelado:'badge-gris'}[a.estado]||'badge-gris';

    // Miniaturas de fotos
    const fotos = a.items?.filter(it=>it.foto_url).slice(0,3).map(it=>
      `<img src="${it.foto_url}" style="width:32px;height:32px;border-radius:6px;object-fit:cover;border:2px solid white" alt="${it.producto}">`
    ).join('')||'';

    return `<div class="acard ${a.estado} fadein">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div>
          <div style="font-size:14px;font-weight:600">${a.cliente}</div>
          <div style="font-size:11px;color:var(--g500)">C.C. ${a.cedula||'—'} · Atendido por ${a.empleado}</div>
          ${fotos?`<div style="display:flex;gap:3px;margin-top:6px">${fotos}</div>`:''}
        </div>
        <span class="badge ${badgeCl}">${a.estado.charAt(0).toUpperCase()+a.estado.slice(1)}</span>
      </div>
      <div style="font-size:12px;color:var(--g500);margin-bottom:10px;line-height:1.5">${prods}</div>
      <div class="grid-2" style="gap:8px;margin-bottom:10px">
        <div style="background:var(--g50);border-radius:var(--rad);padding:8px 12px">
          <div style="font-size:10px;color:var(--g500);font-weight:600;text-transform:uppercase;letter-spacing:.4px;margin-bottom:2px">Total</div>
          <div style="font-size:14px;font-weight:700">${Z.fmt(a.total)}</div>
        </div>
        <div style="background:var(--g50);border-radius:var(--rad);padding:8px 12px">
          <div style="font-size:10px;color:var(--g500);font-weight:600;text-transform:uppercase;letter-spacing:.4px;margin-bottom:2px">Saldo</div>
          <div style="font-size:14px;font-weight:700;color:${a.saldo_pendiente>0?'var(--r500)':'var(--v500)'}">${Z.fmt(a.saldo_pendiente)}</div>
        </div>
      </div>
      <div style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--g500);margin-bottom:4px"><span>Progreso del pago</span><span style="font-weight:600">${pct}%</span></div>
        <div class="barra-bg"><div class="barra-fill ${a.estado==='vencido'?'rojo':''}" style="width:${pct}%"></div></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--g500);margin-bottom:10px">
        <span>Inicio: <b style="color:var(--g900)">${new Date(a.fecha_inicio).toLocaleDateString('es-CO')}</b></span>
        <span>Vence: <b style="color:var(--g900)">${new Date(a.fecha_vencimiento).toLocaleDateString('es-CO')}</b></span>
        ${diasInfo?`<span class="badge ${a.estado==='vencido'?'badge-rojo':'badge-amber'}">${diasInfo}</span>`:''}
      </div>
      ${['activo','vencido'].includes(a.estado)?`
        <div style="display:flex;gap:7px">
          <button class="btn btn-secondary btn-sm" onclick="apModalAbono(${a.id},${a.saldo_pendiente})">💳 Registrar abono</button>
          <button class="btn btn-danger btn-sm" onclick="apCancelar(${a.id})">Cancelar</button>
        </div>
      `:''}
    </div>`;
  }).join('');
}

function apModalAbono(id, saldo) {
  Z.modal({
    titulo: 'Registrar abono',
    cuerpo: `
      <div style="background:var(--r50);border-radius:var(--rad);padding:12px 14px;margin-bottom:14px">
        <div style="font-size:11px;color:var(--g500);margin-bottom:2px">Saldo pendiente</div>
        <div style="font-size:20px;font-weight:700;color:var(--r500)">${Z.fmt(saldo)}</div>
      </div>
      <div class="field">
        <label class="label">Monto del abono</label>
        <input class="input" type="number" id="abono-monto" min="1000" max="${saldo}" step="1000" placeholder="Ej: 50000" style="font-size:16px;font-weight:600">
      </div>
      <div id="abono-preview" style="font-size:13px;color:var(--g500);margin-top:-8px;min-height:20px"></div>
    `,
    btnOk: 'Registrar abono',
    onOk: async (ov) => {
      const monto=parseInt(ov.querySelector('#abono-monto').value)||0;
      if (monto<1000) throw new Error('El monto mínimo es $ 1.000');
      if (monto>saldo) throw new Error('El abono supera el saldo pendiente');
      const r = await Z.api(`/apartados/${id}/abono`,{method:'POST',body:JSON.stringify({monto})});
      Z.toast(r.mensaje,'ok');
      await cargarApartados();
    }
  });
  setTimeout(()=>{
    document.getElementById('abono-monto')?.addEventListener('input',e=>{
      const v=parseInt(e.target.value)||0;
      const el=document.getElementById('abono-preview');
      if(!el) return;
      if (v>saldo) { el.textContent='⚠️ Supera el saldo'; el.style.color='var(--r500)'; }
      else if (v>0) { const ns=saldo-v; el.textContent=ns===0?'✅ ¡Apartado completado!': `Nuevo saldo: ${Z.fmt(ns)}`; el.style.color=ns===0?'var(--v500)':'var(--g500)'; }
      else el.textContent='';
    });
  },100);
}

async function apModalCrear() {
  const [productos, clientes] = await Promise.all([Z.api('/inventario'), Z.api('/clientes')]);
  let itemsAp = [];

  Z.modal({
    titulo: '➕ Nuevo apartado',
    cuerpo: `
      <div class="field">
        <label class="label">Cliente *</label>
        <select class="select" id="ap-cliente">
          <option value="">Selecciona cliente...</option>
          ${clientes.map(c=>`<option value="${c.id}">${c.nombre}${c.cedula?' · '+c.cedula:''}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="label">Agregar producto</label>
        <div style="display:flex;gap:7px;align-items:center">
          <select class="select" id="ap-prod-sel" style="flex:1">
            ${productos.filter(p=>p.stock>0).map(p=>`<option value="${p.id}" data-precio="${p.precio}" data-stock="${p.stock}" data-nombre="${p.nombre.replace(/"/g,'')}" data-codigo="${p.codigo||''}">${p.nombre}${p.codigo?' ['+p.codigo+']':''} — ${Z.fmt(p.precio)} (${p.stock} uds)</option>`).join('')}
          </select>
          <input class="input" type="number" id="ap-cant" min="1" value="1" style="width:65px">
          <button class="btn btn-secondary btn-sm" onclick="apAddItem()" style="white-space:nowrap">+ Agregar</button>
        </div>
      </div>
      <div id="ap-items" style="margin-bottom:12px;display:flex;flex-direction:column;gap:5px"></div>
      <div class="field">
        <label class="label">Abono inicial * (mínimo <b>$ 20.000</b>)</label>
        <input class="input" type="number" id="ap-abono" min="20000" step="1000" placeholder="20000" style="font-size:16px">
      </div>
      <div class="field">
        <label class="label">Notas (opcional)</label>
        <input class="input" type="text" id="ap-notas" placeholder="Observaciones del apartado...">
      </div>
      <div id="ap-total-info" style="display:none;background:var(--p50);border:1px solid var(--p200,#C4AEED);border-radius:var(--rad);padding:12px 14px;margin-top:4px">
        <div style="font-size:11px;color:var(--p700);font-weight:600;text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px">Total del apartado</div>
        <div id="ap-total-val" style="font-size:20px;font-weight:700;color:var(--p700)"></div>
      </div>
    `,
    btnOk: 'Crear apartado',
    onOk: async (ov) => {
      const cliente_id=ov.querySelector('#ap-cliente').value;
      const abono=parseInt(ov.querySelector('#ap-abono').value)||0;
      const notas=ov.querySelector('#ap-notas').value;
      if (!cliente_id) throw new Error('Selecciona un cliente');
      if (!itemsAp.length) throw new Error('Agrega al menos un producto');
      if (abono<20000) throw new Error('El abono mínimo es $ 20.000');
      await Z.api('/apartados',{method:'POST',body:JSON.stringify({cliente_id,items:itemsAp,abono_inicial:abono,notas})});
      Z.toast('✅ Apartado creado correctamente','ok');
      await cargarApartados();
    }
  });

  window.apAddItem = () => {
    const sel=document.getElementById('ap-prod-sel');
    const cant=parseInt(document.getElementById('ap-cant').value)||1;
    const opt=sel.options[sel.selectedIndex];
    const pid=parseInt(sel.value);
    const precio=parseFloat(opt.dataset.precio);
    const nombre=opt.dataset.nombre;
    const ex=itemsAp.find(x=>x.producto_id===pid);
    if(ex) ex.cantidad+=cant; else itemsAp.push({producto_id:pid,cantidad:cant,precio,nombre});
    apRenderItems();
  };

  window.apRemoveItem = (pid) => { itemsAp=itemsAp.filter(x=>x.producto_id!==pid); apRenderItems(); };

  window.apRenderItems = () => {
    const el=document.getElementById('ap-items'); if(!el) return;
    const total=itemsAp.reduce((s,it)=>s+it.precio*it.cantidad,0);
    el.innerHTML=itemsAp.map(it=>`
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:var(--g50);border-radius:var(--rad);font-size:13px">
        <span style="font-weight:500">${it.nombre} <span style="color:var(--g500)">x${it.cantidad}</span></span>
        <div style="display:flex;gap:8px;align-items:center">
          <span style="font-weight:700;color:var(--p700)">${Z.fmt(it.precio*it.cantidad)}</span>
          <button class="btn-quitar" onclick="apRemoveItem(${it.producto_id})">✕</button>
        </div>
      </div>`).join('');
    const ti=document.getElementById('ap-total-info');
    const tv=document.getElementById('ap-total-val');
    if(ti) ti.style.display=itemsAp.length?'block':'none';
    if(tv) tv.textContent=Z.fmt(total);
  };
}

async function apCancelar(id) {
  Z.modal({
    titulo: '¿Cancelar apartado?',
    cuerpo: '<p style="font-size:14px;color:var(--g700);line-height:1.6">Los productos del apartado volverán al inventario disponible.<br><b>Esta acción no se puede deshacer.</b></p>',
    btnOk: 'Sí, cancelar apartado', claseOk: 'btn-danger',
    onOk: async () => {
      await Z.api(`/apartados/${id}`,{method:'DELETE'});
      Z.toast('Apartado cancelado y stock restaurado','ok');
      await cargarApartados();
    }
  });
}

async function verificarAlertasApartados() {
  try {
    const { total_vencidos, alertas } = await Z.api('/apartados/alertas');
    if (!total_vencidos) return;
    const el=document.getElementById('alerta-apartados');
    if(el) {
      el.style.display='block';
      el.innerHTML=`<div class="alerta alerta-rojo"><div style="font-size:16px">⚠️</div><div style="flex:1"><b>${total_vencidos} apartado${total_vencidos>1?'s':''} vencido${total_vencidos>1?'s':''}:</b><br><span style="font-size:12px">${alertas.map(a=>`${a.cliente} — saldo ${Z.fmt(a.saldo_pendiente)}`).join(' · ')}</span></div><span style="cursor:pointer;font-weight:600;white-space:nowrap" onclick="navegarA('apartados')">Ver →</span></div>`;
    }
    // Badge en sidebar
    const badge=document.getElementById('badge-apartados');
    if(badge){badge.textContent=total_vencidos;badge.style.display='inline';}
  } catch {}
}

window.APARTADOS={init:apartadosInit,crear:apModalCrear,verificarAlertas:verificarAlertasApartados};
window.apFiltro=apFiltro;
window.apModalAbono=apModalAbono;
window.apCancelar=apCancelar;
