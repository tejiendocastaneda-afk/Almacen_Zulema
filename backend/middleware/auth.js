const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'almacen_zulema_2024_secret';

function generarToken(u) {
  return jwt.sign({ id: u.id, rol: u.rol, nombre: u.nombre }, SECRET, { expiresIn: '8h' });
}

function verificarToken(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token requerido' });
  try { req.usuario = jwt.verify(token, SECRET); next(); }
  catch { return res.status(401).json({ error: 'Sesión expirada' }); }
}

function requireRol(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.usuario?.rol))
      return res.status(403).json({ error: 'Sin permiso' });
    next();
  };
}

module.exports = { generarToken, verificarToken, requireRol };
