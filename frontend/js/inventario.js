// ── INVENTARIO CON FOTOS ──────────────────────────────────────────────────────
let invCache = [];

async function inventarioInit() { await cargarInventario(); cargarMovimientos(); }

async function cargarInventario(filtros={}) {
  Z.loader('inv-tabla-body','');
  const qs=new URLSearchParams(filtros).toString();
  invCache = await Z.api('/inventario'+(qs?'?'+qs:''));
  renderInvStats(); renderInvTabla();
}

function renderInvStats() {
  const total=invCache.length, agotados=invCache.filter(p=>p.stock===0).length;
  const bajos=invCache.filter(p=>p.stock>0&&p.stock<=3).length;
  const valor=invCache.reduce((s,p)=>s+p.precio*p.stock,0);
  const conFoto=invCache.filter(p=>p.foto_url).length;
  const el=document.getElementById('inv-stats'); if(!el) return;
  el.innerHTML=`
    <div class="kpi"><div class="kpi-lbl">Total productos</div><div class="kpi-val">${total}</div><div class="kpi-sub">${conFoto} con foto</div></div>
    <div class="kpi"><div class="kpi-lbl">Stock bajo</div><div class="kpi-val amber">${bajos}</div></div>
    <div class="kpi"><div class="kpi-lbl">Agotados</div><div class="kpi-val rojo">${agotados}</div></div>
    <div class="kpi"><div class="kpi-lbl">Valor inventario</div><div class="kpi-val morado" style="font-size:15px">${Z.fmt(valor)}</div></div>
  `;
}

function renderInvTabla() {
  const el=document.getElementById('inv-tabla-body'); if(!el) return;
  if (!invCache.length) { el.innerHTML='<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--g500)">Sin productos</td></tr>'; return; }
  el.innerHTML=invCache.map(p=>{
    const badgeCl={ok:'badge-verde',bajo:'badge-amber',agotado:'badge-rojo'}[p.estado_stock];
    const badgeLbl={ok:`${p.stock} uds`,bajo:`Bajo (${p.stock})`,agotado:'Agotado'}[p.estado_stock];
    const thumb = p.foto_url
      ? `<img src="${p.foto_url}" style="width:38px;height:38px;border-radius:8px;object-fit:cover;border:1px solid var(--g100)" alt="${p.nombre}">`
      : `<div style="width:38px;height:38px;border-radius:8px;background:var(--p50);display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">👕</div>`;
    return `<tr>
      <td>${thumb}</td>
      <td><span style="font-size:11px;font-weight:600;color:var(--g500);background:var(--g100);padding:2px 7px;border-radius:5px">${p.codigo||'—'}</span></td>
      <td><div style="font-weight:600;font-size:13px">${p.nombre}</div>${p.descripcion?`<div style="font-size:11px;color:var(--g500);margin-top:1px">${p.descripcion.slice(0,50)}${p.descripcion.length>50?'...':''}</div>`:''}</td>
      <td><span class="badge badge-morado" style="font-size:10px">${p.categoria||'—'}</span></td>
      <td style="font-size:13px">${p.talla||'—'}</td>
      <td style="font-weight:700;color:var(--p700)">${Z.fmt(p.precio)}</td>
      <td><span class="badge ${badgeCl}">${badgeLbl}</span></td>
      <td>
        <div style="display:flex;gap:5px">
          <button class="btn btn-secondary btn-sm" onclick="invModalEntrada(${p.id},'${p.nombre.replace(/'/g,'')}')">+ Stock</button>
          <button class="btn btn-ghost btn-sm" onclick="invModalEditar(${p.id})">✏️ Editar</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

async function cargarMovimientos() {
  try {
    const movs=await Z.api('/inventario/movimientos');
    const el=document.getElementById('inv-movimientos'); if(!el) return;
    if(!movs.length){el.innerHTML='<div class="loader-wrap">Sin movimientos</div>';return;}
    el.innerHTML=movs.slice(0,10).map(m=>{
      const color={entrada:'var(--v500)',salida:'var(--r500)',ajuste:'var(--a500)'}[m.tipo]||'var(--g500)';
      return `<div style="display:flex;align-items:center;gap:9px;padding:8px 0;border-bottom:1px solid var(--g100)">
        <div style="width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0"></div>
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m.motivo||m.tipo}</div>
          <div style="font-size:11px;color:var(--g500)">${m.producto} · ${(m.fecha||'').slice(0,16)}</div>
        </div>
        <div style="font-size:13px;font-weight:700;color:${color}">${m.tipo==='entrada'?'+':'−'}${m.cantidad}</div>
      </div>`;
    }).join('');
  } catch {}
}

function invModalEntrada(prodId, nombre) {
  Z.modal({
    titulo: `📦 Entrada de stock — ${nombre}`,
    cuerpo: `
      <div class="field">
        <label class="label">Cantidad a ingresar</label>
        <input class="input" type="number" id="ent-cant" min="1" value="1" placeholder="Ej: 10" style="font-size:20px;font-weight:700;text-align:center">
      </div>
      <div class="field">
        <label class="label">Motivo / Proveedor</label>
        <input class="input" type="text" id="ent-motivo" placeholder="Ej: Compra Textiles Colombia">
      </div>
    `,
    btnOk: 'Registrar entrada',
    onOk: async (ov) => {
      const cant=parseInt(ov.querySelector('#ent-cant').value)||0;
      const motivo=ov.querySelector('#ent-motivo').value||'Entrada manual';
      if(cant<=0) throw new Error('La cantidad debe ser mayor a 0');
      const r=await Z.api('/inventario/entrada',{method:'POST',body:JSON.stringify({producto_id:prodId,cantidad:cant,motivo})});
      Z.toast(`✅ Entrada registrada. Stock actual: ${r.nuevo_stock} uds`,'ok');
      await inventarioInit();
    }
  });
}

async function invModalNuevo() {
  const provs=await Z.api('/proveedores').catch(()=>[]);
  let fotoPreview=null;

  Z.modal({
    titulo: '✨ Nuevo producto',
    cuerpo: `
      <!-- FOTO -->
      <div class="field">
        <label class="label">Foto del producto</label>
        <div class="foto-upload-area" id="foto-drop-area">
          <input type="file" id="foto-file" accept="image/*" onchange="invPrevFoto(this)">
          <svg viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
          <p>Haz clic aquí o arrastra una foto</p>
          <p style="font-size:11px;margin-top:3px">JPG, PNG, WEBP — máx. 5 MB</p>
        </div>
        <div id="foto-preview-container"></div>
      </div>
      <!-- DATOS -->
      <div class="grid-2">
        <div class="field"><label class="label">Código / Referencia</label><input class="input" id="np-codigo" placeholder="BL-001"></div>
        <div class="field"><label class="label">Nombre del producto *</label><input class="input" id="np-nombre" placeholder="Blusa floral M"></div>
      </div>
      <div class="field"><label class="label">Descripción (para diferenciar productos similares)</label><input class="input" id="np-desc" placeholder="Ej: Con bordado dorado en el cuello — VERSIÓN PREMIUM"></div>
      <div class="grid-2">
        <div class="field"><label class="label">Categoría</label><input class="input" id="np-cat" placeholder="Blusas"></div>
        <div class="field"><label class="label">Talla</label><input class="input" id="np-talla" placeholder="M"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label class="label">Color</label><input class="input" id="np-color" placeholder="Rosa"></div>
        <div class="field"><label class="label">Precio *</label><input class="input" type="number" id="np-precio" min="0" placeholder="45000"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label class="label">Stock inicial</label><input class="input" type="number" id="np-stock" min="0" value="0"></div>
        ${provs.length?`<div class="field"><label class="label">Proveedor</label><select class="select" id="np-prov"><option value="">Sin proveedor</option>${provs.map(p=>`<option value="${p.id}">${p.nombre}</option>`).join('')}</select></div>`:'<div></div>'}
      </div>
    `,
    btnOk: 'Crear producto',
    onOk: async (ov) => {
      const nombre=ov.querySelector('#np-nombre').value.trim();
      const precio=parseFloat(ov.querySelector('#np-precio').value)||0;
      if (!nombre) throw new Error('El nombre es obligatorio');
      if (!precio) throw new Error('El precio es obligatorio');

      const fd=new FormData();
      fd.append('nombre',nombre);
      fd.append('descripcion',ov.querySelector('#np-desc').value);
      fd.append('categoria',ov.querySelector('#np-cat').value);
      fd.append('talla',ov.querySelector('#np-talla').value);
      fd.append('color',ov.querySelector('#np-color').value);
      fd.append('precio',precio);
      fd.append('stock',parseInt(ov.querySelector('#np-stock').value)||0);
      fd.append('codigo',ov.querySelector('#np-codigo').value);
      if(ov.querySelector('#np-prov')) fd.append('proveedor_id',ov.querySelector('#np-prov').value);

      const fotoFile=ov.querySelector('#foto-file');
      if(fotoFile?.files[0]) fd.append('foto',fotoFile.files[0]);

      await Z.apiForm('/inventario',fd,'POST');
      Z.toast('✅ Producto creado correctamente','ok');
      await inventarioInit();
      // Recargar también el POS si está activo
      if(typeof productosCache!=='undefined') await cargarProductos();
    }
  });

  // Preview de foto
  window.invPrevFoto = (input) => {
    const file=input.files[0]; if(!file) return;
    const reader=new FileReader();
    reader.onload=e=>{
      const prev=document.getElementById('foto-preview-container');
      if(prev) prev.innerHTML=`<div class="foto-preview-wrap" style="width:100%;margin-top:8px"><img src="${e.target.result}" style="width:100%;max-height:200px;object-fit:cover;border-radius:var(--rad);border:2px solid var(--p200)"></div>`;
    };
    reader.readAsDataURL(file);
  };
}

async function invModalEditar(prodId) {
  const p = invCache.find(x=>x.id===prodId);
  if(!p) return;

  Z.modal({
    titulo: `✏️ Editar — ${p.nombre}`,
    cuerpo: `
      <!-- FOTO ACTUAL -->
      ${p.foto_url?`
        <div class="field">
          <label class="label">Foto actual</label>
          <div style="position:relative;display:inline-block">
            <img src="${p.foto_url}" style="width:120px;height:120px;object-fit:cover;border-radius:var(--rad);border:2px solid var(--p300)">
            <button class="btn btn-danger btn-sm" onclick="invQuitarFoto(${p.id})" style="position:absolute;top:-8px;right:-8px;border-radius:50%;width:24px;height:24px;padding:0;font-size:12px">✕</button>
          </div>
        </div>
      `:''}
      <div class="field">
        <label class="label">Cambiar foto</label>
        <div class="foto-upload-area">
          <input type="file" id="edit-foto-file" accept="image/*" onchange="invPrevFotoEdit(this)">
          <svg viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
          <p style="font-size:12px">Haz clic para cambiar la foto</p>
        </div>
        <div id="edit-foto-preview"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label class="label">Código</label><input class="input" id="ep-codigo" value="${p.codigo||''}"></div>
        <div class="field"><label class="label">Nombre *</label><input class="input" id="ep-nombre" value="${p.nombre}"></div>
      </div>
      <div class="field"><label class="label">Descripción</label><input class="input" id="ep-desc" value="${p.descripcion||''}" placeholder="Describe qué hace especial este producto..."></div>
      <div class="grid-2">
        <div class="field"><label class="label">Categoría</label><input class="input" id="ep-cat" value="${p.categoria||''}"></div>
        <div class="field"><label class="label">Talla</label><input class="input" id="ep-talla" value="${p.talla||''}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label class="label">Color</label><input class="input" id="ep-color" value="${p.color||''}"></div>
        <div class="field"><label class="label">Precio *</label><input class="input" type="number" id="ep-precio" value="${p.precio}"></div>
      </div>
      <div class="field">
        <label class="label">Estado</label>
        <select class="select" id="ep-activo">
          <option value="true" ${p.activo?'selected':''}>Activo (visible en el POS)</option>
          <option value="false" ${!p.activo?'selected':''}>Inactivo (oculto)</option>
        </select>
      </div>
    `,
    btnOk: 'Guardar cambios',
    onOk: async (ov) => {
      const nombre=ov.querySelector('#ep-nombre').value.trim();
      const precio=parseFloat(ov.querySelector('#ep-precio').value)||0;
      if(!nombre) throw new Error('El nombre es obligatorio');
      if(!precio) throw new Error('El precio es obligatorio');

      const fd=new FormData();
      fd.append('nombre',nombre);
      fd.append('descripcion',ov.querySelector('#ep-desc').value);
      fd.append('categoria',ov.querySelector('#ep-cat').value);
      fd.append('talla',ov.querySelector('#ep-talla').value);
      fd.append('color',ov.querySelector('#ep-color').value);
      fd.append('precio',precio);
      fd.append('codigo',ov.querySelector('#ep-codigo').value);
      fd.append('activo',ov.querySelector('#ep-activo').value);

      const fotoFile=ov.querySelector('#edit-foto-file');
      if(fotoFile?.files[0]) fd.append('foto',fotoFile.files[0]);

      await Z.apiForm(`/inventario/${prodId}`,fd,'PUT');
      Z.toast('✅ Producto actualizado','ok');
      await inventarioInit();
    }
  });

  window.invPrevFotoEdit = (input) => {
    const file=input.files[0]; if(!file) return;
    const r=new FileReader(); r.onload=e=>{
      const prev=document.getElementById('edit-foto-preview');
      if(prev) prev.innerHTML=`<img src="${e.target.result}" style="width:100%;max-height:160px;object-fit:cover;border-radius:var(--rad);margin-top:8px;border:2px solid var(--p300)">`;
    }; r.readAsDataURL(file);
  };

  window.invQuitarFoto = async (id) => {
    await Z.api(`/inventario/${id}/foto`,{method:'DELETE'});
    Z.toast('Foto eliminada','ok');
    await inventarioInit();
    document.getElementById('global-modal')?.remove();
  };
}

function invBuscar(q) { cargarInventario(q?{buscar:q}:{}); }
function invFiltrarStock(tipo) {
  if(tipo==='agotado') cargarInventario({agotado:'1'});
  else if(tipo==='bajo') cargarInventario({stock_bajo:'1'});
  else cargarInventario();
}

window.INVENTARIO={init:inventarioInit,nuevo:invModalNuevo,buscar:invBuscar,filtrar:invFiltrarStock};
window.invModalEntrada=invModalEntrada;
window.invModalEditar=invModalEditar;
