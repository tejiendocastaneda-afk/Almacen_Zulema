// ═══════════════════════════════════════════════════════
//  ALMACÉN ZULEMA — Todas las rutas agrupadas
// ═══════════════════════════════════════════════════════
const express = require('express');
const bcrypt  = require('bcryptjs');
const ExcelJS = require('exceljs');
const { generarToken, verificarToken, requireRol } = require('../middleware/auth');

const RECARGOS = { efectivo:0, daviplata:0, nequi:0, bold:0, tarjeta:0.05, sistecredito:0.05, addi:0.10 };
function getDB() { return require('../config/database').getDB(); }

// ── AUTH ──────────────────────────────────────────────────────────────────────
const authRouter = express.Router();

authRouter.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email||!password) return res.status(400).json({ error: 'Datos requeridos' });
  const u = getDB().prepare('SELECT * FROM usuarios WHERE email=? AND activo=1').get(email.trim().toLowerCase());
  if (!u||!bcrypt.compareSync(password, u.password_hash)) return res.status(401).json({ error: 'Credenciales inválidas' });
  res.json({ token: generarToken(u), usuario: { id:u.id, nombre:u.nombre, email:u.email, rol:u.rol } });
});

authRouter.get('/me', verificarToken, (req, res) => {
  const u = getDB().prepare('SELECT id,nombre,email,rol FROM usuarios WHERE id=?').get(req.usuario.id);
  res.json(u);
});

authRouter.get('/usuarios', verificarToken, requireRol('admin'), (req, res) => {
  res.json(getDB().prepare('SELECT id,nombre,email,rol,activo,creado_en FROM usuarios ORDER BY nombre').all());
});

authRouter.post('/usuarios', verificarToken, requireRol('admin'), (req, res) => {
  const { nombre, email, password, rol } = req.body;
  if (!nombre||!email||!password||!rol) return res.status(400).json({ error: 'Todos los campos requeridos' });
  if (getDB().prepare('SELECT id FROM usuarios WHERE email=?').get(email)) return res.status(409).json({ error: 'Email ya registrado' });
  const r = getDB().prepare('INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES (?,?,?,?)').run(nombre, email.toLowerCase(), bcrypt.hashSync(password,10), rol);
  res.status(201).json({ id: r.lastInsertRowid, mensaje: 'Usuario creado' });
});

authRouter.put('/usuarios/:id', verificarToken, requireRol('admin'), (req, res) => {
  const { nombre, rol, activo, password } = req.body;
  if (password) getDB().prepare('UPDATE usuarios SET password_hash=? WHERE id=?').run(bcrypt.hashSync(password,10), req.params.id);
  getDB().prepare('UPDATE usuarios SET nombre=?,rol=?,activo=? WHERE id=?').run(nombre, rol, activo?1:0, req.params.id);
  res.json({ mensaje: 'Usuario actualizado' });
});

// ── VENTAS ────────────────────────────────────────────────────────────────────
const ventasRouter = express.Router();
ventasRouter.use(verificarToken);

ventasRouter.get('/', (req, res) => {
  const { desde, hasta, limit=50 } = req.query;
  let sql = `SELECT v.*,u.nombre AS empleado,COALESCE(c.nombre,'Consumidor final') AS cliente FROM ventas v JOIN usuarios u ON u.id=v.empleado_id LEFT JOIN clientes c ON c.id=v.cliente_id WHERE 1=1`;
  const p = [];
  if (desde) { sql+=' AND v.fecha>=?'; p.push(desde); }
  if (hasta) { sql+=' AND v.fecha<=?'; p.push(hasta+' 23:59:59'); }
  sql+=` ORDER BY v.fecha DESC LIMIT ${parseInt(limit)}`;
  res.json(getDB().prepare(sql).all(...p));
});

ventasRouter.get('/meta/metodos', (req, res) => {
  res.json(Object.entries(RECARGOS).map(([id,r])=>({ id, recargo:r, label:id.charAt(0).toUpperCase()+id.slice(1), tieneRecargo:r>0 })));
});

ventasRouter.get('/:id', (req, res) => {
  const v = getDB().prepare(`SELECT v.*,u.nombre AS empleado,COALESCE(c.nombre,'Consumidor final') AS cliente FROM ventas v JOIN usuarios u ON u.id=v.empleado_id LEFT JOIN clientes c ON c.id=v.cliente_id WHERE v.id=?`).get(req.params.id);
  if (!v) return res.status(404).json({ error: 'No encontrada' });
  const items = getDB().prepare(`SELECT vi.*,p.nombre AS producto,p.talla,p.color,p.foto FROM venta_items vi JOIN productos p ON p.id=vi.producto_id WHERE vi.venta_id=?`).all(req.params.id).map(it=>({...it,foto_url:it.foto?`/uploads/${it.foto}`:null}));
  res.json({ ...v, items });
});

ventasRouter.post('/', (req, res) => {
  const { cliente_id, metodo_pago, items } = req.body;
  if (!RECARGOS.hasOwnProperty(metodo_pago)) return res.status(400).json({ error: 'Método de pago inválido' });
  if (!items?.length) return res.status(400).json({ error: 'Carrito vacío' });
  const reg = getDB().transaction(() => {
    let subtotal = 0;
    const validados = [];
    for (const item of items) {
      const p = getDB().prepare('SELECT * FROM productos WHERE id=? AND activo=1').get(item.producto_id);
      if (!p) throw new Error(`Producto no existe`);
      if (p.stock < item.cantidad) throw new Error(`Stock insuficiente: "${p.nombre}" (disponible: ${p.stock})`);
      const sub = p.precio * item.cantidad;
      subtotal += sub;
      validados.push({ ...p, cantidad: item.cantidad, sub });
    }
    const recargo = Math.round(subtotal * RECARGOS[metodo_pago]);
    const total   = subtotal + recargo;
    const { lastInsertRowid: vid } = getDB().prepare('INSERT INTO ventas (empleado_id,cliente_id,subtotal,recargo,total,metodo_pago) VALUES (?,?,?,?,?,?)').run(req.usuario.id, cliente_id||null, subtotal, recargo, total, metodo_pago);
    for (const it of validados) {
      getDB().prepare('INSERT INTO venta_items (venta_id,producto_id,cantidad,precio_unitario,subtotal) VALUES (?,?,?,?,?)').run(vid, it.id, it.cantidad, it.precio, it.sub);
      getDB().prepare('UPDATE productos SET stock=stock-? WHERE id=?').run(it.cantidad, it.id);
      getDB().prepare('INSERT INTO movimientos_inventario (tipo,producto_id,cantidad,motivo,usuario_id) VALUES (?,?,?,?,?)').run('salida', it.id, it.cantidad, `Venta #${vid}`, req.usuario.id);
    }
    getDB().prepare('INSERT INTO movimientos (tipo,categoria,descripcion,monto,referencia_id) VALUES (?,?,?,?,?)').run('ingreso','venta',`Venta #${vid}`,total,vid);
    return { vid, subtotal, recargo, total };
  });
  try {
    const r = reg();
    res.status(201).json({ id:r.vid, subtotal:r.subtotal, recargo:r.recargo, total:r.total, mensaje:'Venta registrada' });
  } catch(e) { res.status(400).json({ error: e.message }); }
});

// ── APARTADOS ─────────────────────────────────────────────────────────────────
const apartadosRouter = express.Router();
apartadosRouter.use(verificarToken);

function venc() { const d=new Date(); d.setDate(d.getDate()+30); return d.toISOString().slice(0,19).replace('T',' '); }
function diasR(fv) { return Math.round((new Date(fv)-new Date())/86400000); }
function actVenc() { getDB().prepare(`UPDATE apartados SET estado='vencido' WHERE estado='activo' AND datetime(fecha_vencimiento)<datetime('now','localtime')`).run(); }

apartadosRouter.get('/', (req, res) => {
  actVenc();
  const { estado } = req.query;
  let sql=`SELECT a.*,c.nombre AS cliente,c.cedula,c.telefono,u.nombre AS empleado FROM apartados a JOIN clientes c ON c.id=a.cliente_id JOIN usuarios u ON u.id=a.empleado_id WHERE 1=1`;
  const p=[];
  if (estado) { sql+=' AND a.estado=?'; p.push(estado); }
  sql+=' ORDER BY CASE a.estado WHEN "vencido" THEN 1 WHEN "activo" THEN 2 ELSE 3 END';
  const lista = getDB().prepare(sql).all(...p).map(ap => {
    const items = getDB().prepare(`SELECT ai.*,p.nombre AS producto,p.talla,p.color,p.foto FROM apartado_items ai JOIN productos p ON p.id=ai.producto_id WHERE ai.apartado_id=?`).all(ap.id).map(it=>({...it,foto_url:it.foto?`/uploads/${it.foto}`:null}));
    return { ...ap, items, dias_restantes:diasR(ap.fecha_vencimiento), porcentaje_pago:Math.min(100,Math.round(((ap.total-ap.saldo_pendiente)/ap.total)*100)) };
  });
  res.json(lista);
});

apartadosRouter.get('/alertas', (req, res) => {
  actVenc();
  const vencidos = getDB().prepare(`SELECT a.id,a.saldo_pendiente,a.fecha_vencimiento,c.nombre AS cliente,c.telefono FROM apartados a JOIN clientes c ON c.id=a.cliente_id WHERE a.estado='vencido'`).all();
  res.json({ total_vencidos:vencidos.length, alertas:vencidos.map(v=>({...v,dias_vencido:Math.abs(diasR(v.fecha_vencimiento))})) });
});

apartadosRouter.post('/', (req, res) => {
  const { cliente_id, items, abono_inicial, notas } = req.body;
  if (!cliente_id) return res.status(400).json({ error: 'Cliente requerido' });
  if (!items?.length) return res.status(400).json({ error: 'Sin productos' });
  if (Number(abono_inicial) < 20000) return res.status(400).json({ error: 'Abono mínimo $ 20.000' });
  const crear = getDB().transaction(() => {
    let total=0; const val=[];
    for (const item of items) {
      const p = getDB().prepare('SELECT * FROM productos WHERE id=? AND activo=1').get(item.producto_id);
      if (!p) throw new Error('Producto no existe');
      if (p.stock < item.cantidad) throw new Error(`Stock insuficiente: "${p.nombre}"`);
      total += p.precio * item.cantidad;
      val.push({ ...p, cantidad: item.cantidad });
    }
    const abono=Math.round(Number(abono_inicial)), saldo=total-abono, vence=venc();
    const { lastInsertRowid:apId } = getDB().prepare('INSERT INTO apartados (cliente_id,empleado_id,fecha_vencimiento,total,abono_inicial,saldo_pendiente,notas) VALUES (?,?,?,?,?,?,?)').run(cliente_id, req.usuario.id, vence, total, abono, saldo, notas||null);
    for (const it of val) {
      getDB().prepare('INSERT INTO apartado_items (apartado_id,producto_id,cantidad,precio_unitario) VALUES (?,?,?,?)').run(apId, it.id, it.cantidad, it.precio);
      getDB().prepare('UPDATE productos SET stock=stock-? WHERE id=?').run(it.cantidad, it.id);
    }
    getDB().prepare('INSERT INTO movimientos (tipo,categoria,descripcion,monto,referencia_id) VALUES (?,?,?,?,?)').run('ingreso','apartado',`Abono inicial ap. #${apId}`,abono,apId);
    return { apId, total, saldo, vence };
  });
  try { const r=crear(); res.status(201).json({ id:r.apId, total:r.total, saldo_pendiente:r.saldo, vencimiento:r.vence, mensaje:'Apartado creado' }); }
  catch(e) { res.status(400).json({ error: e.message }); }
});

apartadosRouter.post('/:id/abono', (req, res) => {
  const ap = getDB().prepare(`SELECT * FROM apartados WHERE id=? AND estado IN ('activo','vencido')`).get(req.params.id);
  if (!ap) return res.status(404).json({ error: 'Apartado no encontrado' });
  const monto = Math.round(Number(req.body.monto));
  if (!monto||monto<=0||monto>ap.saldo_pendiente) return res.status(400).json({ error: 'Monto inválido' });
  const ns=ap.saldo_pendiente-monto, ne=ns===0?'completado':ap.estado;
  getDB().prepare('UPDATE apartados SET saldo_pendiente=?,estado=? WHERE id=?').run(ns,ne,req.params.id);
  getDB().prepare('INSERT INTO movimientos (tipo,categoria,descripcion,monto,referencia_id) VALUES (?,?,?,?,?)').run('ingreso','apartado',`Abono ap. #${req.params.id}`,monto,req.params.id);
  res.json({ nuevo_saldo:ns, estado:ne, completado:ne==='completado', mensaje:ne==='completado'?'¡Apartado completado!':'Abono registrado' });
});

apartadosRouter.delete('/:id', (req, res) => {
  const ap = getDB().prepare(`SELECT * FROM apartados WHERE id=? AND estado IN ('activo','vencido')`).get(req.params.id);
  if (!ap) return res.status(404).json({ error: 'No se puede cancelar' });
  const cancel = getDB().transaction(() => {
    const its = getDB().prepare('SELECT * FROM apartado_items WHERE apartado_id=?').all(req.params.id);
    for (const it of its) getDB().prepare('UPDATE productos SET stock=stock+? WHERE id=?').run(it.cantidad, it.producto_id);
    getDB().prepare(`UPDATE apartados SET estado='cancelado' WHERE id=?`).run(req.params.id);
  });
  cancel();
  res.json({ mensaje: 'Cancelado y stock restaurado' });
});

// ── CLIENTES ──────────────────────────────────────────────────────────────────
const clientesRouter = express.Router();
clientesRouter.use(verificarToken);

clientesRouter.get('/', (req, res) => {
  const { buscar }=req.query;
  let sql='SELECT * FROM clientes WHERE 1=1'; const p=[];
  if (buscar) { sql+=' AND (nombre LIKE ? OR cedula LIKE ? OR telefono LIKE ?)'; p.push(`%${buscar}%`,`%${buscar}%`,`%${buscar}%`); }
  res.json(getDB().prepare(sql+' ORDER BY nombre').all(...p));
});

clientesRouter.post('/', (req, res) => {
  const { nombre, cedula, telefono, email, direccion } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
  const r = getDB().prepare('INSERT INTO clientes (nombre,cedula,telefono,email,direccion) VALUES (?,?,?,?,?)').run(nombre.trim(), cedula||'', telefono||'', email||'', direccion||'');
  res.status(201).json({ id:r.lastInsertRowid, mensaje:'Cliente creado' });
});

// ── PROVEEDORES ───────────────────────────────────────────────────────────────
const provRouter = express.Router();
provRouter.use(verificarToken);

provRouter.get('/', (req, res) => res.json(getDB().prepare('SELECT * FROM proveedores ORDER BY nombre').all()));
provRouter.post('/', requireRol('admin','propietario'), (req, res) => {
  const { nombre, contacto, telefono, email, nit } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
  const r = getDB().prepare('INSERT INTO proveedores (nombre,contacto,telefono,email,nit) VALUES (?,?,?,?,?)').run(nombre, contacto||'', telefono||'', email||'', nit||'');
  res.status(201).json({ id:r.lastInsertRowid, mensaje:'Proveedor creado' });
});

// ── CONTABILIDAD ──────────────────────────────────────────────────────────────
const contRouter = express.Router();
contRouter.use(verificarToken, requireRol('admin','propietario'));

contRouter.get('/movimientos', (req, res) => {
  const { tipo, desde, hasta } = req.query;
  let sql='SELECT * FROM movimientos WHERE 1=1'; const p=[];
  if (tipo)  { sql+=' AND tipo=?';   p.push(tipo); }
  if (desde) { sql+=' AND fecha>=?'; p.push(desde); }
  if (hasta) { sql+=' AND fecha<=?'; p.push(hasta+' 23:59:59'); }
  res.json(getDB().prepare(sql+' ORDER BY fecha DESC LIMIT 200').all(...p));
});

contRouter.get('/resumen', (req, res) => {
  const hoy=new Date();
  const desde=req.query.desde||`${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-01`;
  const hasta=req.query.hasta||hoy.toISOString().slice(0,10);
  const tot=getDB().prepare(`SELECT tipo,SUM(monto) AS total,COUNT(*) AS cantidad FROM movimientos WHERE fecha BETWEEN ? AND ? GROUP BY tipo`).all(desde, hasta+' 23:59:59');
  const ing=tot.find(t=>t.tipo==='ingreso')||{total:0,cantidad:0};
  const eg=tot.find(t=>t.tipo==='egreso')||{total:0,cantidad:0};
  const porCat=getDB().prepare(`SELECT tipo,categoria,SUM(monto) AS total FROM movimientos WHERE fecha BETWEEN ? AND ? GROUP BY tipo,categoria ORDER BY total DESC`).all(desde, hasta+' 23:59:59');
  res.json({ periodo:{desde,hasta}, ingresos:{total:ing.total,cantidad:ing.cantidad}, egresos:{total:eg.total,cantidad:eg.cantidad}, utilidad:ing.total-eg.total, por_categoria:porCat });
});

contRouter.post('/movimientos', (req, res) => {
  const { tipo, categoria, descripcion, monto } = req.body;
  if (!tipo||!categoria||!monto||monto<=0) return res.status(400).json({ error: 'Datos inválidos' });
  const r = getDB().prepare('INSERT INTO movimientos (tipo,categoria,descripcion,monto) VALUES (?,?,?,?)').run(tipo, categoria, descripcion||categoria, Math.round(Number(monto)));
  res.status(201).json({ id:r.lastInsertRowid, mensaje:'Registrado' });
});

// ── EXCEL ─────────────────────────────────────────────────────────────────────
const excelRouter = express.Router();
excelRouter.use(verificarToken, requireRol('admin','propietario'));

const MORA='8B5CF6', MORA_CL='F5F3FF';
function fmtCol(n){ return '$ '+Math.round(n).toLocaleString('es-CO').replace(/,/g,'.'); }
function hdr(row,cols){ cols.forEach((c,i)=>{ const cell=row.getCell(i+1); cell.value=c; cell.font={bold:true,color:{argb:'FFFFFFFF'},size:11}; cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+MORA}}; cell.alignment={horizontal:'center',vertical:'middle'}; }); row.height=20; }

excelRouter.get('/ventas', async (req, res) => {
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Ventas');
  ws.columns=[{width:6},{width:20},{width:22},{width:22},{width:16},{width:14},{width:16},{width:18}];
  ws.mergeCells('A1:H1'); const t=ws.getCell('A1'); t.value='ALMACÉN ZULEMA — Reporte de Ventas'; t.font={bold:true,size:13,color:{argb:'FF'+MORA}}; t.alignment={horizontal:'center'}; ws.getRow(1).height=24;
  hdr(ws.getRow(2),['ID','Fecha','Empleado','Cliente','Subtotal','Recargo','Total','Método']);
  getDB().prepare(`SELECT v.*,u.nombre AS empleado,COALESCE(c.nombre,'Consumidor final') AS cliente FROM ventas v JOIN usuarios u ON u.id=v.empleado_id LEFT JOIN clientes c ON c.id=v.cliente_id ORDER BY v.fecha DESC`).all().forEach((v,i)=>{
    const row=ws.addRow([v.id,v.fecha,v.empleado,v.cliente,fmtCol(v.subtotal),fmtCol(v.recargo),fmtCol(v.total),v.metodo_pago.toUpperCase()]);
    if(i%2===0) row.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+MORA_CL}};});
  });
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition','attachment; filename="ventas-zulema.xlsx"');
  await wb.xlsx.write(res);
});

excelRouter.get('/productos', async (req, res) => {
  const wb=new ExcelJS.Workbook(); const ws=wb.addWorksheet('Productos');
  ws.columns=[{width:6},{width:8},{width:30},{width:14},{width:10},{width:14},{width:14},{width:10}];
  hdr(ws.getRow(1),['ID','Código','Nombre','Categoría','Talla','Color','Precio','Stock']);
  getDB().prepare('SELECT * FROM productos WHERE activo=1 ORDER BY categoria,nombre').all().forEach((p,i)=>{
    const row=ws.addRow([p.id,p.codigo||'',p.nombre,p.categoria||'',p.talla||'',p.color||'',fmtCol(p.precio),p.stock]);
    if(i%2===0) row.eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+MORA_CL}};});
  });
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition','attachment; filename="productos-zulema.xlsx"');
  await wb.xlsx.write(res);
});

module.exports = { authRouter, ventasRouter, apartadosRouter, clientesRouter, provRouter, contRouter, excelRouter };
