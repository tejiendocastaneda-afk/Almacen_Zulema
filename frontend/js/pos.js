// ── POS CON FOTOS ─────────────────────────────────────────────────────────────
const RECARGOS = {efectivo:0,daviplata:0,nequi:0,bold:0,tarjeta:0.05,sistecredito:0.05,addi:0.10};
const METODOS_LABEL = {efectivo:'Efectivo',daviplata:'Daviplata',nequi:'Nequi',bold:'Bold',tarjeta:'Tarjeta +5%',sistecredito:'Sistecrédito +5%',addi:'Addi +10%'};

let carrito = {}, metodoPago = 'efectivo', productosCache = [], filtroCategoria = 'Todas', busquedaActual = '';

async function posInit() {
  await cargarProductos();
  renderMetodos();
  renderCarrito();
  await cargarClientesSelect();
}

async function cargarProductos() {
  Z.loader('pos-grilla','Cargando productos...');
  productosCache = await Z.api('/inventario');
  renderCategorias();
  renderGrilla();
}

function renderCategorias() {
  const cats = ['Todas', ...new Set(productosCache.map(p=>p.categoria).filter(Boolean))];
  const el = document.getElementById('pos-categorias');
  if (!el) return;
  el.innerHTML = cats.map(c =>
    `<span class="pill${c===filtroCategoria?' active':''}" onclick="posSetCat('${c}')">${c}</span>`
  ).join('');
}

function posSetCat(cat) { filtroCategoria=cat; renderCategorias(); renderGrilla(); }

function fotoTag(p, cls='') {
  if (p.foto_url) return `<img src="${p.foto_url}" alt="${p.nombre}" class="${cls}" loading="lazy" onerror="this.parentElement.innerHTML='<div class=\\'prod-foto-placeholder\\'><svg viewBox=\\'0 0 24 24\\'><path d=\\'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2V9z\\'/><polyline points=\\'9 22 9 12 15 12 15 22\\'/></svg></span></div>'">`;
  return `<div class="prod-foto-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><span>Sin foto</span></div>`;
}

function renderGrilla() {
  const el = document.getElementById('pos-grilla');
  if (!el) return;
  const prods = productosCache.filter(p => {
    const mC = filtroCategoria==='Todas'||p.categoria===filtroCategoria;
    const mB = !busquedaActual||p.nombre.toLowerCase().includes(busquedaActual.toLowerCase())||p.codigo?.toLowerCase().includes(busquedaActual.toLowerCase());
    return mC && mB;
  });
  if (!prods.length) { el.innerHTML='<div class="loader-wrap" style="grid-column:1/-1">Sin productos encontrados</div>'; return; }
  el.innerHTML = prods.map(p => `
    <div class="prod-card${p.stock===0?' agotado':''}" onclick="${p.stock>0?`posAgregar(${p.id})`:''}">
      ${p.codigo?`<div class="prod-codigo">${p.codigo}</div>`:''}
      ${p.stock===0?`<span class="prod-stock-badge badge-rojo">Agotado</span>`
        :p.stock<=3?`<span class="prod-stock-badge badge-amber">Poco stock</span>`:''}
      <div class="prod-foto-wrap">${fotoTag(p,'prod-foto-img')}</div>
      <div class="prod-info">
        <div class="prod-nombre">${p.nombre}</div>
        <div class="prod-det">${[p.talla,p.color].filter(Boolean).join(' · ')}</div>
        <div class="prod-precio">${Z.fmt(p.precio)}</div>
      </div>
    </div>
  `).join('');
}

function posAgregar(id) {
  const p = productosCache.find(x=>x.id===id);
  if (!p||p.stock===0) return;
  if (carrito[id]&&carrito[id].cant>=p.stock) { Z.toast('Stock máximo alcanzado','info'); return; }
  if (!carrito[id]) carrito[id]={...p,cant:0};
  carrito[id].cant++;
  renderCarrito();
  calcTotales();
  // Mini feedback visual
  const cards = document.querySelectorAll('.prod-card');
  cards.forEach(c => { if (c.querySelector('.prod-nombre')?.textContent===p.nombre) { c.style.transform='scale(0.96)'; setTimeout(()=>c.style.transform='',150); }});
}

function posChangeCant(id,delta) {
  if (!carrito[id]) return;
  carrito[id].cant+=delta;
  if (carrito[id].cant<=0) delete carrito[id];
  renderCarrito(); calcTotales();
}

function posLimpiar() { carrito={}; renderCarrito(); calcTotales(); }

function renderCarrito() {
  const el = document.getElementById('carrito-items');
  const ids = Object.keys(carrito);
  if (!el) return;
  if (!ids.length) {
    el.innerHTML='<div class="carrito-vacio">👜 Agrega productos al carrito</div>';
    const btn=document.getElementById('btn-cobrar'); if(btn) btn.disabled=true;
    return;
  }
  el.innerHTML = ids.map(id => {
    const it=carrito[id];
    const thumb = it.foto_url
      ? `<img src="${it.foto_url}" class="ci-thumb" alt="${it.nombre}">`
      : `<div class="ci-thumb-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg></div>`;
    return `<div class="carrito-item">
      ${thumb}
      <div class="ci-info">
        <div class="ci-nombre">${it.nombre}</div>
        <div class="ci-unit">${Z.fmt(it.precio)} c/u${it.codigo?` · ${it.codigo}`:''}</div>
      </div>
      <div class="cant-ctrl">
        <button class="cant-btn" onclick="posChangeCant(${id},-1)">−</button>
        <span class="cant-num">${it.cant}</span>
        <button class="cant-btn" onclick="posChangeCant(${id},1)">+</button>
      </div>
      <div class="ci-sub">${Z.fmt(it.precio*it.cant)}</div>
      <button class="btn-quitar" onclick="posChangeCant(${id},-${it.cant})">✕</button>
    </div>`;
  }).join('');
  const btn=document.getElementById('btn-cobrar'); if(btn) btn.disabled=false;
  calcTotales();
}

function calcTotales() {
  const sub = Object.values(carrito).reduce((s,it)=>s+it.precio*it.cant,0);
  const pct = RECARGOS[metodoPago]||0;
  const rec = Math.round(sub*pct);
  const tot = sub+rec;
  const elSub=document.getElementById('pos-subtotal');
  const elTot=document.getElementById('pos-total');
  const elRecRow=document.getElementById('pos-recargo-row');
  const elRecVal=document.getElementById('pos-recargo-val');
  const elRecLbl=document.getElementById('pos-recargo-label');
  if(elSub) elSub.textContent=Z.fmt(sub);
  if(elTot) elTot.textContent=Z.fmt(tot);
  if(elRecRow) { elRecRow.style.display=pct>0?'flex':'none'; if(elRecVal) elRecVal.textContent=Z.fmt(rec); if(elRecLbl) elRecLbl.textContent=`Recargo (${pct*100}%)`; }
  return {sub,rec,tot};
}

function renderMetodos() {
  const el=document.getElementById('pos-metodos'); if(!el) return;
  el.innerHTML=Object.entries(METODOS_LABEL).map(([id,label])=>
    `<button class="met-btn${id===metodoPago?' active':''}${RECARGOS[id]>0?' recargo':''}" onclick="posSelMetodo('${id}')">${label}</button>`
  ).join('');
}

function posSelMetodo(id) { metodoPago=id; renderMetodos(); calcTotales(); }

async function cargarClientesSelect() {
  try {
    const cl = await Z.api('/clientes');
    const el = document.getElementById('pos-cliente'); if(!el) return;
    el.innerHTML='<option value="">Consumidor final</option>'+cl.map(c=>`<option value="${c.id}">${c.nombre}${c.cedula?' · '+c.cedula:''}</option>`).join('');
  } catch {}
}

async function posCobrar() {
  const ids=Object.keys(carrito); if(!ids.length) return;
  const items=ids.map(id=>({producto_id:parseInt(id),cantidad:carrito[id].cant}));
  const cliente_id=document.getElementById('pos-cliente')?.value||null;
  const btn=document.getElementById('btn-cobrar');
  if(btn){btn.disabled=true;btn.textContent='Procesando...';}
  try {
    const r = await Z.api('/ventas',{method:'POST',body:JSON.stringify({cliente_id:cliente_id||null,metodo_pago:metodoPago,items})});
    Z.toast('✅ Venta registrada correctamente','ok');
    carrito={}; metodoPago='efectivo';
    renderCarrito(); renderMetodos(); calcTotales();
    await cargarProductos();
    await Z.imprimirTicket(r.id);
  } catch(e) {
    Z.toast(e.message,'err');
    if(btn){btn.disabled=false;btn.textContent='Cobrar';}
  }
}

function posSearch(q) { busquedaActual=q; renderGrilla(); }

window.POS={init:posInit,search:posSearch};
window.posAgregar=posAgregar;
window.posChangeCant=posChangeCant;
window.posSelMetodo=posSelMetodo;
window.posSetCat=posSetCat;
window.posCobrar=posCobrar;
window.posLimpiar=posLimpiar;
