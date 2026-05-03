const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { verificarToken, requireRol } = require('../middleware/auth');

const router = express.Router();
router.use(verificarToken);

// ── Configuración de subida de fotos ─────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, '../../frontend/uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename:    (req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const name = `prod_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`;
    cb(null, name);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB máximo
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg','.jpeg','.png','.webp','.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Solo se permiten imágenes (jpg, png, webp)'));
  }
});

// ── LISTAR PRODUCTOS ──────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const db = require('../config/database').getDB();
  const { buscar, categoria, stock_bajo, agotado } = req.query;
  let sql = `SELECT p.*,pr.nombre AS proveedor FROM productos p LEFT JOIN proveedores pr ON pr.id=p.proveedor_id WHERE p.activo=1`;
  const params = [];
  if (buscar)    { sql += ' AND (p.nombre LIKE ? OR p.codigo LIKE ? OR p.color LIKE ?)'; params.push(`%${buscar}%`,`%${buscar}%`,`%${buscar}%`); }
  if (categoria) { sql += ' AND p.categoria=?'; params.push(categoria); }
  if (agotado === '1')    sql += ' AND p.stock=0';
  if (stock_bajo === '1') sql += ' AND p.stock>0 AND p.stock<=3';
  sql += ' ORDER BY p.categoria, p.nombre';
  const prods = db.prepare(sql).all(...params).map(p => ({
    ...p,
    foto_url:    p.foto ? `/uploads/${p.foto}` : null,
    estado_stock: p.stock===0 ? 'agotado' : p.stock<=3 ? 'bajo' : 'ok',
    valor_total:  p.precio * p.stock
  }));
  res.json(prods);
});

// ── RESUMEN ───────────────────────────────────────────────────────────────────
router.get('/resumen', (req, res) => {
  const db = require('../config/database').getDB();
  const stats = db.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN stock=0 THEN 1 ELSE 0 END) AS agotados, SUM(CASE WHEN stock>0 AND stock<=3 THEN 1 ELSE 0 END) AS stock_bajo, SUM(stock*precio) AS valor_inventario FROM productos WHERE activo=1`).get();
  const cats  = db.prepare(`SELECT categoria, COUNT(*) AS cantidad FROM productos WHERE activo=1 GROUP BY categoria`).all();
  res.json({ ...stats, categorias: cats });
});

// ── ALERTAS ───────────────────────────────────────────────────────────────────
router.get('/alertas', (req, res) => {
  const db = require('../config/database').getDB();
  const alertas = db.prepare(`SELECT id,nombre,categoria,talla,color,stock,foto,CASE WHEN stock=0 THEN 'agotado' ELSE 'bajo' END AS estado_stock FROM productos WHERE activo=1 AND stock<=3 ORDER BY stock`).all().map(p=>({...p, foto_url: p.foto?`/uploads/${p.foto}`:null}));
  res.json({ total: alertas.length, alertas });
});

// ── MOVIMIENTOS ───────────────────────────────────────────────────────────────
router.get('/movimientos', (req, res) => {
  const db = require('../config/database').getDB();
  const movs = db.prepare(`SELECT mi.*,p.nombre AS producto,u.nombre AS usuario FROM movimientos_inventario mi JOIN productos p ON p.id=mi.producto_id LEFT JOIN usuarios u ON u.id=mi.usuario_id ORDER BY mi.fecha DESC LIMIT 50`).all();
  res.json(movs);
});

// ── CREAR PRODUCTO (con o sin foto) ──────────────────────────────────────────
router.post('/', requireRol('admin','propietario'), upload.single('foto'), (req, res) => {
  const db = require('../config/database').getDB();
  const { nombre, descripcion, categoria, talla, color, precio, stock, codigo, proveedor_id } = req.body;
  if (!nombre || !precio) return res.status(400).json({ error: 'Nombre y precio requeridos' });
  const foto = req.file ? req.file.filename : null;
  const r = db.prepare('INSERT INTO productos (nombre,descripcion,categoria,talla,color,precio,stock,foto,codigo,proveedor_id) VALUES (?,?,?,?,?,?,?,?,?,?)').run(nombre.trim(), descripcion||null, categoria||null, talla||null, color||null, Number(precio), Number(stock||0), foto, codigo||null, proveedor_id||null);
  if (stock > 0) db.prepare('INSERT INTO movimientos_inventario (tipo,producto_id,cantidad,motivo,usuario_id) VALUES (?,?,?,?,?)').run('entrada', r.lastInsertRowid, Number(stock), 'Stock inicial', req.usuario.id);
  res.status(201).json({ id: r.lastInsertRowid, foto_url: foto ? `/uploads/${foto}` : null, mensaje: 'Producto creado' });
});

// ── ACTUALIZAR PRODUCTO (con opción de cambiar foto) ─────────────────────────
router.put('/:id', requireRol('admin','propietario'), upload.single('foto'), (req, res) => {
  const db = require('../config/database').getDB();
  const { nombre, descripcion, categoria, talla, color, precio, codigo, activo } = req.body;
  const prod = db.prepare('SELECT foto FROM productos WHERE id=?').get(req.params.id);
  if (!prod) return res.status(404).json({ error: 'Producto no encontrado' });

  // Si subieron nueva foto, borrar la vieja
  let foto = prod.foto;
  if (req.file) {
    if (foto) {
      const ruta = path.join(UPLOADS_DIR, foto);
      if (fs.existsSync(ruta)) fs.unlinkSync(ruta);
    }
    foto = req.file.filename;
  }

  db.prepare('UPDATE productos SET nombre=?,descripcion=?,categoria=?,talla=?,color=?,precio=?,foto=?,codigo=?,activo=? WHERE id=?').run(nombre, descripcion||null, categoria||null, talla||null, color||null, Number(precio), foto, codigo||null, activo==='false'||activo===false?0:1, req.params.id);
  res.json({ foto_url: foto?`/uploads/${foto}`:null, mensaje: 'Producto actualizado' });
});

// ── ELIMINAR FOTO ─────────────────────────────────────────────────────────────
router.delete('/:id/foto', requireRol('admin','propietario'), (req, res) => {
  const db = require('../config/database').getDB();
  const prod = db.prepare('SELECT foto FROM productos WHERE id=?').get(req.params.id);
  if (!prod) return res.status(404).json({ error: 'Producto no encontrado' });
  if (prod.foto) {
    const ruta = path.join(UPLOADS_DIR, prod.foto);
    if (fs.existsSync(ruta)) fs.unlinkSync(ruta);
    db.prepare('UPDATE productos SET foto=NULL WHERE id=?').run(req.params.id);
  }
  res.json({ mensaje: 'Foto eliminada' });
});

// ── ENTRADA DE STOCK ──────────────────────────────────────────────────────────
router.post('/entrada', (req, res) => {
  const db = require('../config/database').getDB();
  const { producto_id, cantidad, motivo } = req.body;
  if (!producto_id || !cantidad || cantidad<=0) return res.status(400).json({ error: 'Datos inválidos' });
  const act = db.transaction(() => {
    db.prepare('UPDATE productos SET stock=stock+? WHERE id=?').run(Number(cantidad), producto_id);
    db.prepare('INSERT INTO movimientos_inventario (tipo,producto_id,cantidad,motivo,usuario_id) VALUES (?,?,?,?,?)').run('entrada', producto_id, Number(cantidad), motivo||'Entrada manual', req.usuario.id);
    return db.prepare('SELECT stock FROM productos WHERE id=?').get(producto_id).stock;
  });
  res.json({ nuevo_stock: act(), mensaje: 'Entrada registrada' });
});

module.exports = router;
