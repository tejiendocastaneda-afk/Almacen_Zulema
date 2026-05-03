// ── APP PRINCIPAL ALMACÉN ZULEMA ──────────────────────────────────────────────
let paginaActual = 'dashboard';

async function appInit() {
  const usuario = Z.getUsuario();
  if (!usuario) { window.location.href = '/login.html'; return; }

  document.getElementById('sidebar-nombre').textContent = usuario.nombre;
  document.getElementById('sidebar-rol').textContent    = {admin:'Administrador',propietario:'Propietaria',empleado:'Empleada'}[usuario.rol]||usuario.rol;
  document.getElementById('sidebar-avatar').textContent = usuario.nombre.slice(0,2).toUpperCase();
  document.getElementById('fecha-hoy').textContent      = new Date().toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});

  aplicarPermisos(usuario.rol);
  await APARTADOS.verificarAlertas();

  // Página inicial según URL o rol
  const params = new URLSearchParams(window.location.search);
  const inicio  = params.get('pagina') || (usuario.rol==='empleado'?'pos':'dashboard');
  await navegarA(inicio);
}

function aplicarPermisos(rol) {
  document.querySelectorAll('[data-rol]').forEach(el => {
    const roles = el.dataset.rol.split(',').map(r=>r.trim());
    el.style.display = roles.includes(rol) ? '' : 'none';
  });
}

async function navegarA(pag) {
  paginaActual = pag;
  document.querySelectorAll('.tc-nav-item').forEach(el => el.classList.toggle('active', el.dataset.pagina===pag));
  const titulos = {dashboard:'Dashboard',pos:'Punto de venta',apartados:'Apartados',inventario:'Inventario',clientes:'Clientes',proveedores:'Proveedores',contabilidad:'Contabilidad',usuarios:'Usuarios'};
  document.getElementById('topbar-title').textContent = titulos[pag]||pag;
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+pag)?.classList.add('active');
  // Botón acción
  const btnLabels = {dashboard:'Nueva venta',pos:'Cobrar',apartados:'Nuevo apartado',inventario:'Nuevo producto',clientes:'Nuevo cliente',proveedores:'Nuevo proveedor',contabilidad:'Registrar',usuarios:'Nuevo usuario'};
  const btn=document.getElementById('btn-accion'); if(btn) btn.textContent=btnLabels[pag]||'Nuevo';
  switch(pag) {
    case 'dashboard':    await cargarDashboard(); break;
    case 'pos':          await POS.init(); break;
    case 'apartados':    await APARTADOS.init(); break;
    case 'inventario':   await INVENTARIO.init(); break;
    case 'clientes':     await cargarClientes(); break;
    case 'proveedores':  await cargarProveedores(); break;
    case 'contabilidad': await cargarContabilidad(); break;
    case 'usuarios':     await cargarUsuarios(); break;
  }
}

// ── DASHBOARD ─────────────────────────────────────────────────────────────────
async function cargarDashboard() {
  try {
    const [resumen, alertasInv, ventas] = await Promise.all([
      Z.api('/contabilidad/resumen').catch(()=>({ingresos:{total:0},egresos:{total:0},utilidad:0})),
      Z.api('/inventario/alertas').catch(()=>({total:0,alertas:[]})),
      Z.api('/ventas?limit=6').catch(()=>[]),
    ]);
    const hoy=new Date().toISOString().slice(0,10);
    const ventasHoyTotal=ventas.filter(v=>v.fecha?.startsWith(hoy)).reduce((s,v)=>s+v.total,0);
    document.getElementById('kpi-hoy').textContent    = Z.fmt(ventasHoyTotal);
    document.getElementById('kpi-mes').textContent    = Z.fmt(resumen.ingresos?.total||0);
    document.getElementById('kpi-util').textContent   = Z.fmt(resumen.utilidad||0);
    document.getElementById('kpi-util').className     = `kpi-val ${(resumen.utilidad||0)>=0?'verde':'rojo'}`;
    if(alertasInv.total>0){const b=document.getElementById('badge-inv');if(b){b.textContent=alertasInv.total;b.style.display='inline';}}
    const [apVenc,apAct]=await Promise.all([Z.api('/apartados?estado=vencido').catch(()=>[]),Z.api('/apartados?estado=activo').catch(()=>[])]);
    document.getElementById('kpi-apSaldo').textContent=Z.fmt([...apVenc,...apAct].reduce((s,a)=>s+a.saldo_pendiente,0));
    renderDashVentas(ventas);
    renderDashApartados([...apVenc,...apAct].slice(0,4));
    renderDashStock(alertasInv.alertas||[]);
    renderDashMetodos(ventas);
  } catch(e) { console.error(e); }
}

function renderDashVentas(ventas) {
  const el=document.getElementById('dash-ventas'); if(!el) return;
  if(!ventas.length){el.innerHTML='<div class="loader-wrap" style="padding:20px">Sin ventas recientes</div>';return;}
  el.innerHTML=ventas.slice(0,5).map(v=>`
    <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--g100)">
      <div style="width:32px;height:32px;border-radius:50%;background:var(--p100);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:var(--p700);flex-shrink:0">${(v.cliente||'C').slice(0,2).toUpperCase()}</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${v.cliente}</div>
        <div style="font-size:11px;color:var(--g500)">${v.metodo_pago} · ${(v.fecha||'').slice(11,16)}</div>
      </div>
      <div style="font-size:13px;font-weight:700;color:var(--p700)">${Z.fmt(v.total)}</div>
    </div>`).join('');
}

function renderDashApartados(lista) {
  const el=document.getElementById('dash-apartados'); if(!el) return;
  if(!lista.length){el.innerHTML='<div class="loader-wrap" style="padding:16px">Sin apartados</div>';return;}
  el.innerHTML=lista.map(a=>`
    <div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--g100)">
      <div style="flex:1;min-width:0">
        <div style="font-size:12px;font-weight:600">${a.cliente}</div>
        <div style="font-size:11px;color:var(--g500)">Saldo: ${Z.fmt(a.saldo_pendiente)}</div>
      </div>
      <span class="badge ${a.estado==='vencido'?'badge-rojo':'badge-morado'}">${a.estado}</span>
    </div>`).join('');
}

function renderDashStock(alertas) {
  const el=document.getElementById('dash-stock'); if(!el) return;
  if(!alertas.length){el.innerHTML='<div class="loader-wrap" style="padding:16px">Todo en orden ✅</div>';return;}
  el.innerHTML=alertas.slice(0,5).map(p=>`
    <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--g100)">
      ${p.foto_url?`<img src="${p.foto_url}" style="width:28px;height:28px;border-radius:6px;object-fit:cover;flex-shrink:0" alt="">`:''}
      <div style="flex:1;font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.nombre}</div>
      <span class="badge ${p.stock===0?'badge-rojo':'badge-amber'}" style="font-size:10px">${p.stock===0?'Agotado':p.stock+' uds'}</span>
    </div>`).join('');
}

function renderDashMetodos(ventas) {
  const el=document.getElementById('dash-metodos'); if(!el||!ventas.length) return;
  const mapa={};
  ventas.forEach(v=>{ mapa[v.metodo_pago]=(mapa[v.metodo_pago]||0)+v.total; });
  el.innerHTML=Object.entries(mapa).sort((a,b)=>b[1]-a[1]).map(([m,t])=>`
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--g100);font-size:13px">
      <span style="color:var(--g700);text-transform:capitalize">${m}</span>
      <span style="font-weight:700;color:var(--p700)">${Z.fmt(t)}</span>
    </div>`).join('');
}

// ── CLIENTES ──────────────────────────────────────────────────────────────────
async function cargarClientes(buscar='') {
  Z.loader('clientes-contenido');
  const qs=buscar?`?buscar=${encodeURIComponent(buscar)}`:'';
  const cl=await Z.api('/clientes'+qs);
  const el=document.getElementById('clientes-contenido'); if(!el) return;
  if(!cl.length){el.innerHTML='<div class="loader-wrap">Sin clientes registrados</div>';return;}
  el.innerHTML=`<div class="tabla-wrap"><table><thead><tr><th>Nombre</th><th>Cédula</th><th>Teléfono</th><th>Email</th><th>Registro</th></tr></thead><tbody>${cl.map(c=>`<tr><td style="font-weight:600">${c.nombre}</td><td>${c.cedula||'—'}</td><td>${c.telefono||'—'}</td><td>${c.email||'—'}</td><td style="font-size:12px;color:var(--g500)">${(c.creado_en||'').slice(0,10)}</td></tr>`).join('')}</tbody></table></div>`;
}

function modalNuevoCliente() {
  Z.modal({ titulo:'👤 Nuevo cliente', cuerpo:`
    <div class="grid-2">
      <div class="field"><label class="label">Nombre *</label><input class="input" id="nc-n" placeholder="María García"></div>
      <div class="field"><label class="label">Cédula</label><input class="input" id="nc-c" placeholder="12345678"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label class="label">Teléfono</label><input class="input" id="nc-t" placeholder="310 000 0000"></div>
      <div class="field"><label class="label">Email</label><input class="input" type="email" id="nc-e" placeholder="maria@correo.com"></div>
    </div>
    <div class="field"><label class="label">Dirección</label><input class="input" id="nc-d" placeholder="Calle 10 #5-20"></div>
  `, btnOk:'Guardar cliente',
  onOk: async (ov)=>{
    const nombre=ov.querySelector('#nc-n').value.trim();
    if(!nombre) throw new Error('El nombre es requerido');
    await Z.api('/clientes',{method:'POST',body:JSON.stringify({nombre,cedula:ov.querySelector('#nc-c').value,telefono:ov.querySelector('#nc-t').value,email:ov.querySelector('#nc-e').value,direccion:ov.querySelector('#nc-d').value})});
    Z.toast('✅ Cliente registrado','ok'); await cargarClientes();
  }});
}

// ── PROVEEDORES ───────────────────────────────────────────────────────────────
async function cargarProveedores() {
  Z.loader('prov-contenido');
  const pr=await Z.api('/proveedores');
  const el=document.getElementById('prov-contenido'); if(!el) return;
  if(!pr.length){el.innerHTML='<div class="loader-wrap">Sin proveedores</div>';return;}
  el.innerHTML=`<div class="tabla-wrap"><table><thead><tr><th>Nombre</th><th>NIT</th><th>Contacto</th><th>Teléfono</th><th>Email</th></tr></thead><tbody>${pr.map(p=>`<tr><td style="font-weight:600">${p.nombre}</td><td>${p.nit||'—'}</td><td>${p.contacto||'—'}</td><td>${p.telefono||'—'}</td><td>${p.email||'—'}</td></tr>`).join('')}</tbody></table></div>`;
}

function modalNuevoProveedor() {
  Z.modal({ titulo:'🚚 Nuevo proveedor', cuerpo:`
    <div class="grid-2">
      <div class="field"><label class="label">Nombre *</label><input class="input" id="pv-n"></div>
      <div class="field"><label class="label">NIT</label><input class="input" id="pv-nit"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label class="label">Contacto</label><input class="input" id="pv-c"></div>
      <div class="field"><label class="label">Teléfono</label><input class="input" id="pv-t"></div>
    </div>
    <div class="field"><label class="label">Email</label><input class="input" type="email" id="pv-e"></div>
  `, btnOk:'Guardar proveedor',
  onOk: async (ov)=>{
    const nombre=ov.querySelector('#pv-n').value.trim();
    if(!nombre) throw new Error('El nombre es requerido');
    await Z.api('/proveedores',{method:'POST',body:JSON.stringify({nombre,nit:ov.querySelector('#pv-nit').value,contacto:ov.querySelector('#pv-c').value,telefono:ov.querySelector('#pv-t').value,email:ov.querySelector('#pv-e').value})});
    Z.toast('✅ Proveedor registrado','ok'); await cargarProveedores();
  }});
}

// ── CONTABILIDAD ──────────────────────────────────────────────────────────────
async function cargarContabilidad() {
  Z.loader('cont-movimientos');
  const hoy=new Date(), desde=`${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-01`, hasta=hoy.toISOString().slice(0,10);
  const [res,movs]=await Promise.all([Z.api(`/contabilidad/resumen?desde=${desde}&hasta=${hasta}`), Z.api(`/contabilidad/movimientos?desde=${desde}&hasta=${hasta}`)]);
  document.getElementById('cont-ing').textContent =Z.fmt(res.ingresos?.total||0);
  document.getElementById('cont-eg').textContent  =Z.fmt(res.egresos?.total||0);
  const u=res.utilidad||0;
  document.getElementById('cont-util').textContent=Z.fmt(Math.abs(u));
  document.getElementById('cont-util').className  =`kpi-val ${u>=0?'verde':'rojo'}`;
  const el=document.getElementById('cont-movimientos'); if(!el) return;
  if(!movs.length){el.innerHTML='<div class="loader-wrap">Sin movimientos este mes</div>';return;}
  el.innerHTML=`<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Descripción</th><th style="text-align:right">Monto</th></tr></thead><tbody>${movs.map(m=>`<tr><td style="font-size:12px;color:var(--g500)">${(m.fecha||'').slice(0,16)}</td><td><span class="badge ${m.tipo==='ingreso'?'badge-verde':'badge-rojo'}">${m.tipo}</span></td><td style="font-size:12px">${m.categoria}</td><td style="font-size:12px">${m.descripcion||'—'}</td><td style="text-align:right;font-weight:700;color:${m.tipo==='ingreso'?'var(--p700)':'var(--r500)'}">  ${m.tipo==='ingreso'?'+':'−'}${Z.fmt(m.monto)}</td></tr>`).join('')}</tbody></table></div>`;
}

function modalNuevoMovimiento(tipo) {
  const cats=tipo==='ingreso'?['otro_ingreso','devolucion_proveedor']:['compra_mercancia','arriendo','servicios','nomina','transporte','mantenimiento','publicidad','impuestos','otros'];
  Z.modal({ titulo:tipo==='ingreso'?'💰 Registrar ingreso':'💸 Registrar gasto', cuerpo:`
    <div class="field"><label class="label">Categoría</label><select class="select" id="mv-cat">${cats.map(c=>`<option value="${c}">${c.replace(/_/g,' ')}</option>`).join('')}</select></div>
    <div class="field"><label class="label">Descripción</label><input class="input" id="mv-desc" placeholder="Descripción del movimiento"></div>
    <div class="field"><label class="label">Monto *</label><input class="input" type="number" id="mv-monto" min="1000" step="1000" placeholder="50000" style="font-size:18px;font-weight:700"></div>
  `, btnOk:tipo==='ingreso'?'Registrar ingreso':'Registrar gasto',
  onOk: async (ov)=>{
    const monto=parseFloat(ov.querySelector('#mv-monto').value)||0;
    if(monto<1000) throw new Error('El monto mínimo es $ 1.000');
    await Z.api('/contabilidad/movimientos',{method:'POST',body:JSON.stringify({tipo,categoria:ov.querySelector('#mv-cat').value,descripcion:ov.querySelector('#mv-desc').value,monto})});
    Z.toast('✅ Movimiento registrado','ok'); await cargarContabilidad();
  }});
}

// ── USUARIOS ──────────────────────────────────────────────────────────────────
async function cargarUsuarios() {
  Z.loader('usuarios-contenido');
  const us=await Z.api('/auth/usuarios');
  const el=document.getElementById('usuarios-contenido'); if(!el) return;
  el.innerHTML=`<div class="tabla-wrap"><table><thead><tr><th>Usuario</th><th>Email</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${us.map(u=>`<tr><td><div style="display:flex;align-items:center;gap:8px"><div class="tc-avatar">${u.nombre.slice(0,2).toUpperCase()}</div><span style="font-weight:600">${u.nombre}</span></div></td><td style="font-size:12px;color:var(--g500)">${u.email}</td><td><span class="badge ${{admin:'badge-rojo',propietario:'badge-amber',empleado:'badge-verde'}[u.rol]}">${u.rol}</span></td><td><span class="badge ${u.activo?'badge-verde':'badge-gris'}">${u.activo?'Activo':'Inactivo'}</span></td><td><button class="btn btn-ghost btn-sm" onclick="modalEditarUsuario(${u.id},'${u.nombre}','${u.rol}',${u.activo})">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
}

function modalNuevoUsuario() {
  Z.modal({ titulo:'👤 Nuevo usuario', cuerpo:`
    <div class="grid-2">
      <div class="field"><label class="label">Nombre *</label><input class="input" id="nu-n"></div>
      <div class="field"><label class="label">Email *</label><input class="input" type="email" id="nu-e"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label class="label">Contraseña *</label><input class="input" type="password" id="nu-p" placeholder="Mínimo 6 caracteres"></div>
      <div class="field"><label class="label">Rol</label><select class="select" id="nu-r"><option value="empleado">Empleado</option><option value="propietario">Propietario</option><option value="admin">Administrador</option></select></div>
    </div>
  `, btnOk:'Crear usuario',
  onOk: async (ov)=>{
    const nombre=ov.querySelector('#nu-n').value.trim(), email=ov.querySelector('#nu-e').value.trim(), pass=ov.querySelector('#nu-p').value;
    if(!nombre||!email||!pass) throw new Error('Todos los campos son requeridos');
    if(pass.length<6) throw new Error('La contraseña debe tener al menos 6 caracteres');
    await Z.api('/auth/usuarios',{method:'POST',body:JSON.stringify({nombre,email,password:pass,rol:ov.querySelector('#nu-r').value})});
    Z.toast('✅ Usuario creado','ok'); await cargarUsuarios();
  }});
}

function modalEditarUsuario(id, nombre, rol, activo) {
  Z.modal({ titulo:`✏️ Editar — ${nombre}`, cuerpo:`
    <div class="field"><label class="label">Nombre</label><input class="input" id="eu-n" value="${nombre}"></div>
    <div class="field"><label class="label">Rol</label><select class="select" id="eu-r"><option value="empleado" ${rol==='empleado'?'selected':''}>Empleado</option><option value="propietario" ${rol==='propietario'?'selected':''}>Propietario</option><option value="admin" ${rol==='admin'?'selected':''}>Administrador</option></select></div>
    <div class="field"><label class="label">Estado</label><select class="select" id="eu-a"><option value="1" ${activo?'selected':''}>Activo</option><option value="0" ${!activo?'selected':''}>Inactivo</option></select></div>
    <div class="field"><label class="label">Nueva contraseña (dejar vacío para no cambiar)</label><input class="input" type="password" id="eu-p"></div>
  `, btnOk:'Guardar cambios',
  onOk: async (ov)=>{
    await Z.api(`/auth/usuarios/${id}`,{method:'PUT',body:JSON.stringify({nombre:ov.querySelector('#eu-n').value.trim(),rol:ov.querySelector('#eu-r').value,activo:ov.querySelector('#eu-a').value==='1',password:ov.querySelector('#eu-p').value||undefined})});
    Z.toast('✅ Usuario actualizado','ok'); await cargarUsuarios();
  }});
}

function logout() { Z.clearSession(); window.location.href='/login.html'; }

function accionPrincipal() {
  const acc={dashboard:()=>navegarA('pos'),pos:()=>posCobrar(),apartados:()=>APARTADOS.crear(),inventario:()=>INVENTARIO.nuevo(),clientes:()=>modalNuevoCliente(),proveedores:()=>modalNuevoProveedor(),contabilidad:()=>modalNuevoMovimiento('ingreso'),usuarios:()=>modalNuevoUsuario()};
  (acc[paginaActual]||(() =>{}))();
}

window.navegarA=navegarA; window.logout=logout; window.accionPrincipal=accionPrincipal;
window.modalNuevoCliente=modalNuevoCliente; window.modalNuevoProveedor=modalNuevoProveedor;
window.modalNuevoMovimiento=modalNuevoMovimiento; window.modalNuevoUsuario=modalNuevoUsuario;
window.modalEditarUsuario=modalEditarUsuario; window.cargarClientes=cargarClientes;
