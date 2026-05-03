const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend')));
app.use('/uploads', express.static(path.join(__dirname, '../frontend/uploads')));

const { inicializar } = require('./config/database');

inicializar().then(() => {
  const {
    authRouter, ventasRouter, apartadosRouter,
    clientesRouter, provRouter, contRouter, excelRouter
  } = require('./routes/all.routes');

  app.use('/api/auth',         authRouter);
  app.use('/api/inventario',   require('./routes/inventario.routes'));
  app.use('/api/ventas',       ventasRouter);
  app.use('/api/apartados',    apartadosRouter);
  app.use('/api/clientes',     clientesRouter);
  app.use('/api/proveedores',  provRouter);
  app.use('/api/contabilidad', contRouter);
  app.use('/api/excel',        excelRouter);

  app.get('*', (req, res) =>
    res.sendFile(path.join(__dirname, '../frontend/index.html'))
  );

  app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(500).json({ error: err.message || 'Error interno' });
  });

  app.listen(PORT, () => {
    console.log(`\n✨ Almacén Zulema → http://localhost:${PORT}`);
    console.log(`   Usuario: admin@zulema.com  |  Clave: admin1234\n`);
  });
}).catch(e => { console.error('Error BD:', e); process.exit(1); });
