const initSqlJs = require('sql.js');
const fs        = require('fs');
const path      = require('path');
const bcrypt    = require('bcryptjs');

const DB_PATH = path.join(__dirname, '../../data/zulema.db');
let db, dbAPI;

function esc(p) {
  if (p === null || p === undefined) return 'NULL';
  if (typeof p === 'string') return `'${p.replace(/'/g, "''")}'`;
  return p;
}

function execParams(sql, params = []) {
  let i = 0;
  const q = sql.replace(/\?/g, () => esc(params[i++]));
  return db.exec(q);
}

function guardar() {
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function createAPI() {
  return {
    prepare(sql) {
      return {
        run(...p) {
          execParams(sql, p);
          const r = db.exec("SELECT last_insert_rowid() as lid");
          guardar();
          return { lastInsertRowid: r[0]?.values[0][0] || 0 };
        },
        get(...p) {
          const r = execParams(sql, p);
          if (!r[0]) return undefined;
          return Object.fromEntries(r[0].columns.map((c,i) => [c, r[0].values[0][i]]));
        },
        all(...p) {
          const r = execParams(sql, p);
          if (!r[0]) return [];
          return r[0].values.map(row => Object.fromEntries(r[0].columns.map((c,i) => [c, row[i]])));
        }
      };
    },
    exec(sql) { db.run(sql); guardar(); },
    pragma(s) { try { db.run(`PRAGMA ${s}`); } catch {} },
    transaction(fn) {
      return (...args) => {
        db.run('BEGIN');
        try {
          const r = fn(...args);
          db.run('COMMIT');
          guardar();
          return r;
        } catch(e) {
          db.run('ROLLBACK');
          throw e;
        }
      };
    }
  };
}

async function inicializar() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();

  dbAPI = createAPI();

  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, rol TEXT NOT NULL,
      activo INTEGER NOT NULL DEFAULT 1,
      creado_en TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL, cedula TEXT, telefono TEXT,
      email TEXT, direccion TEXT,
      creado_en TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS proveedores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL, contacto TEXT, telefono TEXT,
      email TEXT, nit TEXT,
      creado_en TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL, descripcion TEXT,
      categoria TEXT, talla TEXT, color TEXT,
      precio REAL NOT NULL, stock INTEGER NOT NULL DEFAULT 0,
      foto TEXT,
      codigo TEXT,
      proveedor_id INTEGER, activo INTEGER NOT NULL DEFAULT 1,
      creado_en TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT DEFAULT (datetime('now','localtime')),
      empleado_id INTEGER NOT NULL, cliente_id INTEGER,
      subtotal REAL NOT NULL, recargo REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL, metodo_pago TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'completada'
    );
    CREATE TABLE IF NOT EXISTS venta_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL, producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL, precio_unitario REAL NOT NULL,
      subtotal REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS apartados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL, empleado_id INTEGER NOT NULL,
      fecha_inicio TEXT DEFAULT (datetime('now','localtime')),
      fecha_vencimiento TEXT NOT NULL, total REAL NOT NULL,
      abono_inicial REAL NOT NULL, saldo_pendiente REAL NOT NULL,
      estado TEXT NOT NULL DEFAULT 'activo', notas TEXT
    );
    CREATE TABLE IF NOT EXISTS apartado_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      apartado_id INTEGER NOT NULL, producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL, precio_unitario REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT DEFAULT (datetime('now','localtime')),
      tipo TEXT NOT NULL, categoria TEXT NOT NULL,
      descripcion TEXT, monto REAL NOT NULL, referencia_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS movimientos_inventario (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha TEXT DEFAULT (datetime('now','localtime')),
      tipo TEXT NOT NULL, producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL, motivo TEXT, usuario_id INTEGER
    );
  `);
  guardar();

  const hay = dbAPI.prepare('SELECT COUNT(*) as c FROM usuarios').get();
  if (!hay || hay.c === 0) {
    const hash = bcrypt.hashSync('admin1234', 10);
    dbAPI.prepare('INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES (?,?,?,?)').run('Administrador','admin@zulema.com',hash,'admin');

    // Productos demo con fotos placeholder
    const prods = [
      ['Blusa con bordado floral','Blusas floreadas con detalles en hilo dorado','Blusas','S','Blanco',48000,6,'','BL-001'],
      ['Blusa con bordado geométrico','Misma blusa con diseño geométrico moderno','Blusas','S','Blanco',35000,8,'','BL-002'],
      ['Jean skinny push up','Jean con efecto push up y pretina ancha','Pantalones','28','Azul oscuro',89000,5,'','JN-001'],
      ['Jean skinny básico','Jean clásico sin detalles adicionales','Pantalones','28','Azul oscuro',65000,7,'','JN-002'],
      ['Vestido lencero seda','Vestido tipo lencero con tirantes finos','Vestidos','M','Negro',95000,4,'','VS-001'],
      ['Vestido casual algodón','Vestido ligero para el día a día','Vestidos','M','Rosa',58000,6,'','VS-002'],
      ['Conjunto deportivo premium','Conjunto con tela compresora y costuras reforzadas','Deportivo','S','Morado',125000,3,'','DP-001'],
      ['Conjunto deportivo básico','Conjunto ligero para actividad moderada','Deportivo','S','Negro',78000,5,'','DP-002'],
      ['Falda plisada satín','Falda midi con tela satinada de alta calidad','Faldas','M','Dorado',72000,4,'','FK-001'],
      ['Falda plisada tela corriente','Falda midi con tela plisada estándar','Faldas','M','Dorado',45000,6,'','FK-002'],
    ];
    prods.forEach(p => dbAPI.prepare('INSERT INTO productos (nombre,descripcion,categoria,talla,color,precio,stock,foto,codigo) VALUES (?,?,?,?,?,?,?,?,?)').run(...p));
    dbAPI.prepare('INSERT INTO clientes (nombre,cedula,telefono) VALUES (?,?,?)').run('Consumidor Final','','');
    guardar();
    console.log('✅ BD Almacén Zulema inicializada — admin@zulema.com / admin1234');
  }

  setInterval(guardar, 15000);
  process.on('SIGINT', () => { guardar(); process.exit(0); });
  process.on('SIGTERM', () => { guardar(); process.exit(0); });
  return dbAPI;
}

module.exports = { inicializar, getDB: () => dbAPI };
